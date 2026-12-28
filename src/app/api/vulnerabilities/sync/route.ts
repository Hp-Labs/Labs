import { NextResponse } from "next/server";
import { requireAdminAPI } from "@/lib/services/adminGuard";
import { HPVULN_REGISTRY, HPVULN_TOTAL_WEIGHT } from "@/lib/hpvuln/registry";
import { getPublishedPipelineLabs } from "@/lib/services/vulnPipelineStore";

export async function GET() {
  const adminUser = await requireAdminAPI();
  if (!adminUser) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 403 });

  const pipelineLabs = getPublishedPipelineLabs();
  return NextResponse.json({
    success: true,
    totalRegistryEntries: HPVULN_REGISTRY.length,
    totalWeightPct: HPVULN_TOTAL_WEIGHT,
    pipelinePublishedCount: pipelineLabs.length,
    timestamp: new Date().toISOString(),
  });
}

export async function POST() {
  return GET();
}
