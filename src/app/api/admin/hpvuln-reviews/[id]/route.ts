import { NextResponse } from "next/server";
import { getDb, logSecurityEvent } from "@/lib/db";
import { requireAdminAPI } from "@/lib/services/adminGuard";
import { awardUserXPAndLab } from "@/lib/services/userStore";
import { updateTicketStatus } from "@/lib/services/ticketStore";
import { getHpVulnById, getOfficialImpact, HP_SEVERITY_META, getPeerMotivation, type HpSeverityCode } from "@/lib/hpvuln/registry";

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const adminUser = await requireAdminAPI("hpvuln-reviews:decide");
  if (!adminUser) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 403 });
  }

  const { id } = await props.params;
  let body: {
    decision: "confirmed" | "not_vulnerable";
    vulnId?: string;
    severity?: HpSeverityCode;
    reason?: string;
    triageUpgradeNote?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON" }, { status: 400 });
  }

  if (body.decision !== "confirmed" && body.decision !== "not_vulnerable") {
    return NextResponse.json({ success: false, message: "Decision must be 'confirmed' or 'not_vulnerable'." }, { status: 400 });
  }

  const db = getDb();
  const existing = db.prepare("SELECT * FROM hpvuln_submissions WHERE id = ?").get(id) as
    | {
        id: string;
        user_id: string;
        vuln_id: string | null;
        title: string;
        severity: HpSeverityCode | null;
        category: string | null;
        verdict: string;
        is_duplicate: number;
        triage_upgrade_note: string | null;
        review_ticket_id: string | null;
      }
    | undefined;
  if (!existing) {
    return NextResponse.json({ success: false, message: "Submission not found." }, { status: 404 });
  }

  const now = Date.now();
  const chosenEntry = getHpVulnById(body.vulnId || existing.vuln_id);
  const finalSeverity: HpSeverityCode | null =
    body.decision === "confirmed" ? body.severity || chosenEntry?.severity || existing.severity || "P4" : null;
  const finalReason =
    body.reason?.trim() ||
    (body.decision === "confirmed"
      ? `Manually confirmed by Security Review Team${chosenEntry ? ` as ${chosenEntry.id}` : ""}.`
      : "Reviewed by Security Review Team: does not demonstrate a reproducible vulnerability.");

  let isDuplicate = existing.is_duplicate ? 1 : 0;
  let xpAwarded = 0;

  if (body.decision === "confirmed" && chosenEntry) {
    const dup = db
      .prepare(
        "SELECT id FROM hpvuln_submissions WHERE user_id = ? AND vuln_id = ? AND verdict = 'confirmed' AND is_duplicate = 0 AND id != ? LIMIT 1"
      )
      .get(existing.user_id, chosenEntry.id, id) as { id: string } | undefined;

    if (dup) {
      isDuplicate = 1;
    } else {
      isDuplicate = 0;
      xpAwarded = 0;
      if (existing.verdict !== "confirmed") {
        awardUserXPAndLab(existing.user_id, 0, chosenEntry.id);
      }
      db.prepare(`
        INSERT OR REPLACE INTO hpvuln_hardening (user_id, vuln_id, status, submission_id, hardened_at)
        VALUES (?, ?, 'hardened', ?, ?)
      `).run(existing.user_id, chosenEntry.id, id, now);
    }
  }

  db.prepare(`
    UPDATE hpvuln_submissions
    SET verdict = ?,
        vuln_id = ?,
        title = ?,
        severity = ?,
        category = ?,
        verdict_reason = ?,
        triage_upgrade_note = ?,
        is_duplicate = ?,
        reviewed_by = ?,
        reviewed_at = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    body.decision,
    chosenEntry?.id ?? existing.vuln_id ?? null,
    chosenEntry?.title ?? existing.title,
    finalSeverity,
    chosenEntry?.category ?? existing.category,
    finalReason,
    body.triageUpgradeNote?.trim() || chosenEntry?.triageUpgradeTip || existing.triage_upgrade_note,
    isDuplicate,
    adminUser.email || adminUser.id,
    now,
    now,
    id
  );

  if (existing.review_ticket_id) {
    try {
      updateTicketStatus(existing.review_ticket_id, "resolved");
    } catch {
      // Ignore if ticket deleted
    }
  }

  const countRow = db
    .prepare(
      "SELECT COUNT(DISTINCT vuln_id) AS cnt FROM hpvuln_submissions WHERE user_id = ? AND verdict = 'confirmed' AND is_duplicate = 0"
    )
    .get(existing.user_id) as { cnt: number };

  try {
    const titleStr =
      body.decision === "confirmed"
        ? `Review Approved: ${finalSeverity ? HP_SEVERITY_META[finalSeverity].label : ""} ${chosenEntry?.id ?? id}`
        : `Review Completed: Not a Vulnerability (${id})`;
    const msgStr =
      body.decision === "confirmed"
        ? chosenEntry
          ? `${finalReason}${isDuplicate === 0 ? ` (+${chosenEntry.weightPct}% Protection weight)` : ""} About: ${chosenEntry.summary} Impact: ${getOfficialImpact(chosenEntry)} Remediation: ${chosenEntry.remediation} — ${getPeerMotivation(countRow?.cnt ?? 1)}`
          : `${finalReason} — ${getPeerMotivation(countRow?.cnt ?? 1)}`
        : finalReason;
    db.prepare(
      "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
    ).run(existing.user_id, titleStr, msgStr, now);
  } catch {
    // Non-fatal
  }

  logSecurityEvent({
    eventType: "hpvuln_admin_review_decision",
    userId: adminUser.id,
    details: { submissionId: id, targetUserId: existing.user_id, decision: body.decision, vulnId: chosenEntry?.id, severity: finalSeverity },
  });

  return NextResponse.json({ success: true, message: `Submission updated to ${body.decision}.`, xpAwarded });
}
