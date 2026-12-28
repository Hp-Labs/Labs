import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { HPVULN_REGISTRY, HPVULN_TOTAL_WEIGHT } from "@/lib/hpvuln/registry";

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (process.env.CRON_SECRET && authHeader !== "Bearer " + process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const pendingReviews = (
      db.prepare("SELECT COUNT(*) AS cnt FROM hpvuln_submissions WHERE verdict = 'needs_review'").get() as {
        cnt: number;
      }
    )?.cnt ?? 0;

    return NextResponse.json({
      success: true,
      status: "ok",
      registryCount: HPVULN_REGISTRY.length,
      totalWeightPct: HPVULN_TOTAL_WEIGHT,
      pendingHumanReviews: pendingReviews,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
