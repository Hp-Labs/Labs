import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getDb, logSecurityEvent } from "@/lib/db";
import { requireAdminAPI } from "@/lib/services/adminGuard";
import { sendCollabApprovalCodeEmail } from "@/lib/services/emailService";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function generateCouponCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (n: number) =>
    Array.from(crypto.randomBytes(n), (b) => alphabet[b % alphabet.length]).join("");
  return `HPL-${pick(4)}-${pick(4)}-${pick(4)}`;
}

export async function GET() {
  const admin = await requireAdminAPI("admin_coupon_codes_list");
  if (!admin) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = db
    .prepare(`
      SELECT c.id, c.bound_email, c.code_preview, c.duration_months, c.status,
             c.expires_at, c.redeemed_at, c.created_at,
             r.organization_name AS label, r.full_name
      FROM collab_activation_codes c
      LEFT JOIN collab_requests r ON r.id = c.request_id
      ORDER BY c.created_at DESC
      LIMIT 200
    `)
    .all();

  return NextResponse.json({ success: true, codes: rows });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminAPI("admin_coupon_codes_issue");
  if (!admin) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const rawEmails = String(body?.emails ?? "").trim();
  const label = String(body?.label ?? "").trim().slice(0, 120) || "HackerPlus";
  const durationMonths = Math.max(1, Math.min(36, Math.round(Number(body?.durationMonths ?? 1))));

  const emails = Array.from(
    new Set(
      rawEmails
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => EMAIL_RE.test(e))
    )
  ).slice(0, 100);

  if (emails.length === 0) {
    return NextResponse.json(
      { success: false, message: "Please enter at least one valid email address." },
      { status: 400 }
    );
  }

  const db = getDb();
  const now = Date.now();
  const expiresAt = now + 7 * 24 * 60 * 60 * 1000;
  const issued: Array<{ email: string; code: string; emailSent: boolean }> = [];

  for (const email of emails) {
    const plainCode = generateCouponCode();
    const codeHash = crypto.createHash("sha256").update(plainCode).digest("hex");
    const codePreview = `${plainCode.slice(0, 8)}-••••-${plainCode.slice(-4)}`;
    const reqId = `colreq_${crypto.randomBytes(8).toString("hex")}`;
    const codeId = `ccode_${crypto.randomBytes(8).toString("hex")}`;
    const displayName = email.split("@")[0] || "Researcher";

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO collab_requests (
          id, applicant_type, full_name, email, phone, organization_name,
          address, status, approved_months, reviewed_by, reviewed_at,
          activation_code_id, created_at, updated_at
        ) VALUES (?, 'institute', ?, ?, '-', ?, 'Direct Issue', 'APPROVED', ?, ?, ?, ?, ?, ?)
      `).run(reqId, displayName, email, label, durationMonths, admin.id, now, codeId, now, now);

      db.prepare(`
        INSERT INTO collab_activation_codes (
          id, request_id, code_hash, code_preview, bound_email, duration_months,
          status, expires_at, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
      `).run(codeId, reqId, codeHash, codePreview, email, durationMonths, expiresAt, admin.id, now);
    });
    tx();

    const emailSent = await sendCollabApprovalCodeEmail({
      to: email,
      fullName: displayName,
      organizationName: label,
      code: plainCode,
      durationMonths,
      expiresAt,
    });

    issued.push({ email, code: plainCode, emailSent });
  }

  logSecurityEvent({
    eventType: "admin_coupon_codes_issued",
    userId: admin.id,
    details: { count: issued.length, durationMonths, label },
    severity: "info",
  });

  return NextResponse.json({
    success: true,
    durationMonths,
    expiresAt,
    issued,
    message: `Generated ${issued.length} coupon code${issued.length === 1 ? "" : "s"} for ${durationMonths} month${durationMonths === 1 ? "" : "s"}.`,
  });
}
