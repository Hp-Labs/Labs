import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getDb, logSecurityEvent } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { consumeRateLimit } from "@/lib/services/rateLimiter";
import { grantEntitlement } from "@/lib/services/entitlements";

export async function POST(req: NextRequest) {
  try {
    const sessionId = req.cookies.get("hplabs_session_id")?.value;
    const sessionUser = sessionId ? getSession(sessionId) : null;
    if (!sessionUser?.id || !sessionUser.email) {
      return NextResponse.json({ success: false, message: "Please sign in first to redeem your coupon code." }, { status: 401 });
    }

    if (!consumeRateLimit(`collab_redeem_${sessionUser.id}`, 8, 15 * 60 * 1000)) {
      return NextResponse.json(
        { success: false, message: "Too many redemption attempts. Please wait 15 minutes." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const rawCode = String(body?.code ?? "").trim().toUpperCase();
    if (!rawCode || rawCode.length < 8 || rawCode.length > 40) {
      return NextResponse.json({ success: false, message: "Please enter a valid coupon code." }, { status: 400 });
    }

    const codeHash = crypto.createHash("sha256").update(rawCode).digest("hex");
    const userEmail = sessionUser.email.trim().toLowerCase();
    const db = getDb();
    const now = Date.now();

    const codeRow = db
      .prepare(`
        SELECT c.*, r.organization_name, r.full_name
        FROM collab_activation_codes c
        INNER JOIN collab_requests r ON r.id = c.request_id
        WHERE c.code_hash = ?
      `)
      .get(codeHash) as
      | {
          id: string;
          request_id: string;
          code_preview: string;
          bound_email: string;
          duration_months: number;
          status: string;
          expires_at: number;
          organization_name: string;
          full_name: string;
        }
      | undefined;

    if (!codeRow) {
      logSecurityEvent({
        eventType: "collab_code_invalid",
        userId: sessionUser.id,
        details: { attemptedPrefix: rawCode.slice(0, 6) },
        severity: "warn",
      });
      return NextResponse.json({ success: false, message: "Invalid coupon code. Please check the code sent to your email." }, { status: 404 });
    }

    if (codeRow.status === "REDEEMED") {
      return NextResponse.json({ success: false, message: "This coupon code has already been redeemed." }, { status: 409 });
    }
    if (codeRow.status !== "ACTIVE") {
      return NextResponse.json({ success: false, message: "This coupon code is no longer active." }, { status: 400 });
    }
    if (codeRow.expires_at <= now) {
      db.prepare("UPDATE collab_activation_codes SET status = 'EXPIRED' WHERE id = ?").run(codeRow.id);
      return NextResponse.json({ success: false, message: "This coupon code has expired. Please contact support." }, { status: 400 });
    }
    if (codeRow.bound_email.trim().toLowerCase() !== userEmail) {
      logSecurityEvent({
        eventType: "collab_code_email_mismatch",
        userId: sessionUser.id,
        details: { codeId: codeRow.id, codePreview: codeRow.code_preview },
        severity: "warn",
      });
      return NextResponse.json(
        {
          success: false,
          message: "This coupon code is locked to a different email address. Sign in with the exact email where you received the code.",
        },
        { status: 403 }
      );
    }

    // Atomic redemption inside SQLite transaction
    const redeemTx = db.transaction(() => {
      const changed = db
        .prepare(
          "UPDATE collab_activation_codes SET status = 'REDEEMED', redeemed_by_user_id = ?, redeemed_at = ? WHERE id = ? AND status = 'ACTIVE'"
        )
        .run(sessionUser.id, now, codeRow.id);
      if (changed.changes !== 1) return false;
      return true;
    });

    if (!redeemTx()) {
      return NextResponse.json({ success: false, message: "This coupon code was just redeemed." }, { status: 409 });
    }

    const entitlement = grantEntitlement(sessionUser.id, "PREMIUM", "COLLABORATION", codeRow.duration_months, {
      requestId: codeRow.request_id,
      organization: codeRow.organization_name,
      codePreview: codeRow.code_preview,
    });

    db.prepare(
      "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
    ).run(
      sessionUser.id,
      `PRO Plan Activated (${codeRow.duration_months} Month${codeRow.duration_months === 1 ? "" : "s"})`,
      `Your coupon code was verified. All PRO features are unlocked until ${new Date(entitlement.expiresAt || now).toLocaleDateString("en-IN")}.`,
      now
    );

    logSecurityEvent({
      eventType: "collab_code_redeemed",
      userId: sessionUser.id,
      details: {
        requestId: codeRow.request_id,
        organization: codeRow.organization_name,
        durationMonths: codeRow.duration_months,
        codePreview: codeRow.code_preview,
      },
      severity: "info",
    });

    return NextResponse.json({
      success: true,
      plan: "PRO",
      durationMonths: codeRow.duration_months,
      organization: codeRow.organization_name,
      expiresAt: entitlement.expiresAt,
      message: `PRO activated for ${codeRow.duration_months} month${codeRow.duration_months === 1 ? "" : "s"}! All PRO features are now unlocked.`,
    });
  } catch (err) {
    console.error("[collab/redeem] error:", err);
    return NextResponse.json({ success: false, message: "Failed to redeem coupon code." }, { status: 500 });
  }
}
