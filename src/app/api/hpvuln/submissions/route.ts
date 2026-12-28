import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { buildProtectionSnapshot } from "@/lib/hpvuln/protection";
import { getHpVulnById, getOfficialVulnGuidance } from "@/lib/hpvuln/registry";
import { getUserPlanAccess } from "@/lib/services/planAccess";

export async function GET(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/hplabs_session_id=([^;]+)/);
  const authSessionId = match ? match[1].trim() : null;
  const sessionUser = authSessionId ? getSession(authSessionId) : null;

  if (!sessionUser?.id) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, vuln_id, vuln_name, title, endpoint, http_method, http_status, severity, category,
              verdict, verdict_reason, is_duplicate, duplicate_of_id, triage_upgrade_note,
              upgraded_from_severity, steps_to_reproduce, impact, remediation_text, output_observed,
              review_ticket_id, reviewed_at, is_locked, video_filename, created_at
       FROM hpvuln_submissions
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(sessionUser.id) as Array<{
      id: string;
      vuln_id: string | null;
      vuln_name: string | null;
      title: string;
      endpoint: string;
      http_method: string;
      http_status: number;
      severity: string | null;
      category: string | null;
      verdict: string;
      verdict_reason: string;
      is_duplicate: number;
      duplicate_of_id: string | null;
      triage_upgrade_note: string | null;
      upgraded_from_severity: string | null;
      steps_to_reproduce: string;
      impact: string | null;
      remediation_text: string | null;
      output_observed: string;
      review_ticket_id: string | null;
      reviewed_at: number | null;
      is_locked: number | null;
      video_filename: string | null;
      created_at: number;
    }>;

  const mediaCountRows = db
    .prepare(
      `SELECT submission_id, COUNT(*) AS cnt
       FROM hpvuln_media_hashes
       WHERE user_id = ? AND media_type IN ('image', 'video')
       GROUP BY submission_id`
    )
    .all(sessionUser.id) as Array<{ submission_id: string; cnt: number }>;
  const mediaCountBySub = new Map<string, number>(
    mediaCountRows.map((m) => [m.submission_id, Number(m.cnt) || 0])
  );
  const pocsUploaded = rows.reduce((sum, r) => {
    const tracked = mediaCountBySub.get(r.id) ?? 0;
    return sum + (tracked > 0 ? tracked : 1 + (r.video_filename ? 1 : 0));
  }, 0);

  const confirmedRows = rows.filter((r) => r.verdict === "confirmed");
  const hardeningRows = db
    .prepare("SELECT vuln_id, status, submission_id, hardened_at FROM hpvuln_hardening WHERE user_id = ?")
    .all(sessionUser.id) as Array<{ vuln_id: string; status: string; submission_id: string; hardened_at: number }>;

  const snapshot = buildProtectionSnapshot(confirmedRows, hardeningRows);

  const planAccess = getUserPlanAccess(sessionUser.id);

  return NextResponse.json({
    success: true,
    isPro: planAccess.isPro,
    displayPlan: planAccess.displayPlan,
    submissions: rows.map((r) => {
      const entry = r.verdict === "confirmed" ? getHpVulnById(r.vuln_id) : undefined;
      return {
        ...r,
        statusLabel:
          r.verdict === "confirmed"
            ? "Success"
            : r.verdict === "not_vulnerable"
              ? "Failed"
              : "Under Review",
        canResubmit: r.verdict === "not_vulnerable",
        isLocked: r.verdict !== "not_vulnerable",
        isDuplicate: r.is_duplicate === 1,
        // Official vulnerability details unlocked ONLY for PRO after Success!
        officialAdvisory: entry && planAccess.officialAdvisory ? getOfficialVulnGuidance(entry) : null,
        advisoryLocked: Boolean(entry && !planAccess.officialAdvisory),
        createdAt: new Date(r.created_at).toISOString(),
        reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null,
      };
    }),
    counts: {
      pocsUploaded,
      total: rows.length,
      confirmed: snapshot.uniqueFoundCount,
      duplicates: snapshot.duplicateCount,
      needsReview: rows.filter((r) => r.verdict === "needs_review").length,
      notVulnerable: rows.filter((r) => r.verdict === "not_vulnerable").length,
    },
    protectionPct: snapshot.protectionPct,
    severityBuckets: snapshot.severityBuckets.map((bucket) => ({
      ...bucket,
      items: planAccess.officialAdvisory
        ? bucket.items
        : bucket.items.map((item) => ({
            ...item,
            about: "PRO plan required to view official vulnerability background.",
            impact: "PRO plan required to view official impact analysis.",
            remediation: "PRO plan required to view official remediation steps.",
            triageUpgradeNote: null,
            advisoryLocked: true,
          })),
    })),
    motivation: snapshot.motivation,
    sharedNotice: snapshot.sharedNotice,
  });
}
