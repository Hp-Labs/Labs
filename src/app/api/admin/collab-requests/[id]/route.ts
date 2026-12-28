import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getDb, logSecurityEvent } from "@/lib/db";
import { requireAdminAPI } from "@/lib/services/adminGuard";
import { sendCollabApprovalCodeEmail, sendCollabRejectionEmail } from "@/lib/services/emailService";

function generateActivationCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // avoids 0/O/1/I confusion
  const pick = (n: number) =>
    Array.from(crypto.randomBytes(n), (b) => alphabet[b % alphabet.length]).join("");
  return `HPL-${pick(4)}-${pick(4)}-${pick(4)}`;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminAPI("admin_collab_request_action");
  if (!admin) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ success: false, message: "Request ID required." }, { status: 400 });
  }

  const body = await req.json();
  const action = body?.action === "approve" ? "approve" : body?.action === "reject" ? "reject" : null;
  const adminNote = String(body?.adminNote ?? "").trim().slice(0, 400) || null;
  const durationMonths = Math.max(1, Math.min(36, Math.round(Number(body?.durationMonths ?? 1))));

  if (!action) {
    return NextResponse.json({ success: false, message: "Invalid action. Use approve or reject." }, { status: 400 });
  }

  const db = getDb();
  const row = db
    .prepare("SELECT * FROM collab_requests WHERE id = ?")
    .get(id) as
    | {
        id: string;
        full_name: string;
        email: string;
        organization_name: string;
        status: string;
      }
    | undefined;

  if (!row) {
    return NextResponse.json({ success: false, message: "Request not found." }, { status: 404 });
  }
  if (row.status !== "PENDING") {
    return NextResponse.json({ success: false, message: `Request is already ${row.status}.` }, { status: 409 });
  }

  const now = Date.now();

  if (action === "approve") {
    const plainCode = generateActivationCode();
    const codeHash = crypto.createHash("sha256").update(plainCode).digest("hex");
    const codePreview = `${plainCode.slice(0, 8)}-••••-${plainCode.slice(-4)}`;
    const codeId = `ccode_${crypto.randomBytes(8).toString("hex")}`;
    const expiresAt = now + 7 * 24 * 60 * 60 * 1000; // 7 days to redeem

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO collab_activation_codes (
          id, request_id, code_hash, code_preview, bound_email, duration_months,
          status, expires_at, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
      `).run(
        codeId,
        row.id,
        codeHash,
        codePreview,
        row.email.trim().toLowerCase(),
        durationMonths,
        expiresAt,
        admin.id,
        now
      );

      db.prepare(`
        UPDATE collab_requests
        SET status = 'APPROVED', approved_months = ?, admin_note = ?,
            reviewed_by = ?, reviewed_at = ?, activation_code_id = ?, updated_at = ?
        WHERE id = ? AND status = 'PENDING'
      `).run(durationMonths, adminNote, admin.id, now, codeId, now, row.id);
    });
    tx();

    const emailSent = await sendCollabApprovalCodeEmail({
      to: row.email,
      fullName: row.full_name,
      organizationName: row.organization_name,
      code: plainCode,
      durationMonths,
      expiresAt,
    });

    logSecurityEvent({
      eventType: "collab_request_approved",
      userId: admin.id,
      details: {
        requestId: row.id,
        applicantEmail: row.email,
        organizationName: row.organization_name,
        durationMonths,
        codePreview,
        emailSent,
      },
      severity: "info",
    });

    return NextResponse.json({
      success: true,
      action: "approve",
      requestId: row.id,
      code: plainCode, // Shown ONCE to admin so it can also be copied if RESEND_API_KEY isn't configured
      codePreview,
      durationMonths,
      expiresAt,
      emailSent,
      message: emailSent
        ? `Approved for ${durationMonths} month(s) and emailed activation code to ${row.email}.`
        : `Approved for ${durationMonths} month(s). Copy the one-time code below and send it to ${row.email} (email sending is not configured).`,
    });
  }

  // Reject path
  db.prepare(`
    UPDATE collab_requests
    SET status = 'REJECTED', admin_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
    WHERE id = ? AND status = 'PENDING'
  `).run(adminNote, admin.id, now, now, row.id);

  const emailSent = await sendCollabRejectionEmail({
    to: row.email,
    fullName: row.full_name,
    organizationName: row.organization_name,
    reason: adminNote ?? undefined,
  });

  logSecurityEvent({
    eventType: "collab_request_rejected",
    userId: admin.id,
    details: { requestId: row.id, applicantEmail: row.email, reason: adminNote, emailSent },
    severity: "info",
  });

  return NextResponse.json({
    success: true,
    action: "reject",
    requestId: row.id,
    emailSent,
    message: `Request rejected${emailSent ? ` and applicant notified at ${row.email}` : ""}.`,
  });
}
