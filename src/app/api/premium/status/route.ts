import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/services/sessionStore";
import { getUserById } from "@/lib/services/userStore";
import { getUserPlanAccess, getUserTrialRecord } from "@/lib/services/planAccess";

export async function GET(req: NextRequest) {
  const sessionId = req.cookies.get("hplabs_session_id")?.value;
  if (!sessionId) {
    return NextResponse.json({
      isPremium: false,
      isPro: false,
      currentPlan: "FREE",
      displayPlan: "FREE",
      premiumUntil: null,
      trial: null,
      features: {
        videoPoc: false,
        cryptoReversing: false,
        fullScope: false,
        officialAdvisory: false,
        pdfReport: false,
      },
    });
  }

  const session = getSession(sessionId);
  if (!session) {
    return NextResponse.json({
      isPremium: false,
      isPro: false,
      currentPlan: "FREE",
      displayPlan: "FREE",
      premiumUntil: null,
      trial: null,
      features: {
        videoPoc: false,
        cryptoReversing: false,
        fullScope: false,
        officialAdvisory: false,
        pdfReport: false,
      },
    });
  }

  const user = getUserById(session.id);
  if (!user) {
    return NextResponse.json({
      isPremium: false,
      isPro: false,
      currentPlan: "FREE",
      displayPlan: "FREE",
      premiumUntil: null,
      trial: null,
      features: {
        videoPoc: false,
        cryptoReversing: false,
        fullScope: false,
        officialAdvisory: false,
        pdfReport: false,
      },
    });
  }

  const access = getUserPlanAccess(user.id);
  const trial = getUserTrialRecord(user.id);

  return NextResponse.json({
    isPremium: access.isPro,
    isPro: access.isPro,
    currentPlan: access.plan,
    displayPlan: access.displayPlan,
    premiumUntil: access.expiry,
    trial,
    features: {
      videoPoc: access.videoPoc,
      cryptoReversing: access.cryptoReversing,
      fullScope: access.fullScope,
      officialAdvisory: access.officialAdvisory,
      pdfReport: access.pdfReport,
    },
  });
}
