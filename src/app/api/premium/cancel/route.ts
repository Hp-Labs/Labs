import { NextRequest, NextResponse } from "next/server";
import { getDb, logSecurityEvent } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { getUserTrialRecord } from "@/lib/services/planAccess";

export async function POST(req: NextRequest) {
  try {
    const sessionId = req.cookies.get("hplabs_session_id")?.value;
    const sessionUser = sessionId ? getSession(sessionId) : null;
    if (!sessionUser?.id) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const trial = getUserTrialRecord(sessionUser.id);
    if (!trial || (trial.status !== "TRIALING" && trial.status !== "ACTIVE")) {
      return NextResponse.json(
        { success: false, message: "No active auto-renewing trial or subscription found to cancel." },
        { status: 404 }
      );
    }

    const now = Date.now();
    const db = getDb();
    db.prepare(
      "UPDATE subscription_trials SET status = 'CANCEL_AT_PERIOD_END', cancel_requested_at = ?, updated_at = ? WHERE user_id = ?"
    ).run(now, now, sessionUser.id);

    db.prepare(
      "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
    ).run(
      sessionUser.id,
      "Subscription Cancellation Scheduled",
      `Auto-renewal is turned off. Your PRO access remains active until ${new Date(trial.trialEndsAt).toLocaleDateString("en-IN")}.`,
      now
    );

    logSecurityEvent({
      eventType: "pro_subscription_cancel_scheduled",
      userId: sessionUser.id,
      details: { trialEndsAt: trial.trialEndsAt },
      severity: "info",
    });

    return NextResponse.json({
      success: true,
      status: "CANCEL_AT_PERIOD_END",
      accessUntil: trial.trialEndsAt,
      message: `Subscription cancelled. You will not be billed, and PRO access stays active until ${new Date(trial.trialEndsAt).toLocaleDateString("en-IN")}.`,
    });
  } catch (err) {
    console.error("[premium/cancel] error:", err);
    return NextResponse.json({ success: false, message: "Failed to cancel subscription." }, { status: 500 });
  }
}
