import { NextResponse } from "next/server";
import {
  HPVULN_TARGET,
  HPVULN_TOTAL_WEIGHT,
  HP_SEVERITY_META,
  HP_SEVERITY_ORDER,
  getPublicScopeCatalog,
} from "@/lib/hpvuln/registry";

export async function GET() {
  return NextResponse.json({
    success: true,
    target: HPVULN_TARGET,
    totalWeightPct: HPVULN_TOTAL_WEIGHT,
    severities: HP_SEVERITY_ORDER.map((code) => HP_SEVERITY_META[code]),
    catalog: getPublicScopeCatalog(),
  });
}
