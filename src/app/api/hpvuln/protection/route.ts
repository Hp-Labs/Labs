import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { buildProtectionSnapshot } from "@/lib/hpvuln/protection";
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
  const confirmedRows = db
    .prepare(
      "SELECT id, vuln_id, title, endpoint, severity, category, triage_upgrade_note, upgraded_from_severity, steps_to_reproduce, output_observed, created_at, is_duplicate FROM hpvuln_submissions WHERE user_id = ? AND verdict = 'confirmed'"
    )
    .all(sessionUser.id) as Parameters<typeof buildProtectionSnapshot>[0];
  const hardeningRows = db
    .prepare("SELECT vuln_id, status, submission_id, hardened_at FROM hpvuln_hardening WHERE user_id = ?")
    .all(sessionUser.id) as Parameters<typeof buildProtectionSnapshot>[1];

  const planAccess = getUserPlanAccess(sessionUser.id);
  const snapshot = buildProtectionSnapshot(confirmedRows, hardeningRows);

  return NextResponse.json({
    success: true,
    isPro: planAccess.isPro,
    displayPlan: planAccess.displayPlan,
    snapshot: planAccess.officialAdvisory
      ? snapshot
      : {
          ...snapshot,
          severityBuckets: snapshot.severityBuckets.map((bucket) => ({
            ...bucket,
            items: bucket.items.map((item) => ({
              ...item,
              about: "PRO plan required to view official vulnerability background.",
              impact: "PRO plan required to view official impact analysis.",
              remediation: "PRO plan required to view official remediation steps.",
              triageUpgradeNote: null,
            })),
          })),
        },
  });
}
