import { NextRequest, NextResponse } from "next/server";
import { getDb, logSecurityEvent } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { grantEntitlement } from "@/lib/services/entitlements";
import { getUserPlanAccess, getUserTrialRecord } from "@/lib/services/planAccess";

const LIVE_GATEWAY_CONFIGURED = Boolean(process.env.RAZORPAY_KEY_ID || process.env.STRIPE_SECRET_KEY);

export async function POST(req: NextRequest) {
  try {
    const sessionId = req.cookies.get("hplabs_session_id")?.value;
    const sessionUser = sessionId ? getSession(sessionId) : null;
    if (!sessionUser?.id) {
      return NextResponse.json({ success: false, message: "Please sign in first to start your 1-month free trial." }, { status: 401 });
    }

    const currentAccess = getUserPlanAccess(sessionUser.id);
    if (currentAccess.isPro) {
      return NextResponse.json({
        success: false,
        message: "Your account already has active PRO access.",
      }, { status: 409 });
    }

    const existingTrial = getUserTrialRecord(sessionUser.id);
    if (existingTrial) {
      return NextResponse.json(
        {
          success: false,
          message: "Your account has already used its 1-month free trial. Upgrade via billing or redeem a coupon code.",
        },
        { status: 409 }
      );
    }

    if (LIVE_GATEWAY_CONFIGURED) {
      // Production hook: redirect user to hosted Razorpay Subscriptions / Stripe Checkout mandate URL
      return NextResponse.json({
        success: false,
        message: "Live subscription checkout is being configured. Connect Razorpay/Stripe webhook mandate creation in production.",
      }, { status: 503 });
    }

    // Preview / Test Mode (zero card collected on our server; mirrors exact LinkedIn/OpenAI trial lifecycle)
    const now = Date.now();
    const entitlement = grantEntitlement(sessionUser.id, "PREMIUM", "PAYMENT", 1, {
      mode: "trial_preview",
      planLabel: "PRO",
    });
    const trialEndsAt = entitlement.expiresAt ?? now + 30 * 24 * 60 * 60 * 1000;

    const db = getDb();
    db.prepare(`
      INSERT INTO subscription_trials (
        user_id, plan, status, trial_started_at, trial_ends_at, gateway, gateway_sub_id, updated_at
      ) VALUES (?, 'PREMIUM', 'TRIALING', ?, ?, 'test_mode', ?, ?)
    `).run(sessionUser.id, now, trialEndsAt, `trial_test_${sessionUser.id}`, now);

    db.prepare(
      "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
    ).run(
      sessionUser.id,
      "1-Month PRO Free Trial Activated",
      `You now have full PRO access until ${new Date(trialEndsAt).toLocaleDateString("en-IN")}. You can cancel anytime from your Profile page.`,
      now
    );

    logSecurityEvent({
      eventType: "pro_trial_started",
      userId: sessionUser.id,
      details: { mode: "test_mode", trialEndsAt },
      severity: "info",
    });

    return NextResponse.json({
      success: true,
      mode: "test_mode",
      status: "TRIALING",
      trialEndsAt,
      message: "1-Month PRO Free Trial activated! Cancel anytime from your Profile page.",
    });
  } catch (err) {
    console.error("[premium/trial] error:", err);
    return NextResponse.json({ success: false, message: "Failed to start trial." }, { status: 500 });
  }
}
