import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAdminAPI } from "@/lib/services/adminGuard";
import { HPVULN_REGISTRY, HPVULN_TOTAL_WEIGHT, HP_SEVERITY_META } from "@/lib/hpvuln/registry";

export async function GET() {
  const adminUser = await requireAdminAPI("hpvuln-registry:list");
  if (!adminUser) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 403 });

  const db = getDb();
  const overrides = db.prepare("SELECT * FROM hpvuln_registry_overrides").all() as any[];
  const ovMap = new Map(overrides.map((o) => [o.vuln_id, o]));

  const entries = HPVULN_REGISTRY.map((v) => {
    const ov = ovMap.get(v.id);
    return {
      ...v,
      severityLabel: HP_SEVERITY_META[v.severity].label,
      enabled: ov ? ov.enabled === 1 : true,
      remediationOverride: ov?.remediation_note ?? null,
    };
  });

  return NextResponse.json({ success: true, totalWeightPct: HPVULN_TOTAL_WEIGHT, entries });
}

export async function POST(req: Request) {
  const adminUser = await requireAdminAPI("hpvuln-registry:update");
  if (!adminUser) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 403 });

  try {
    const body = await req.json();
    const vulnId = String(body.vulnId || "").toUpperCase();
    const enabled = body.enabled === false ? 0 : 1;
    const remediationNote = typeof body.remediationNote === "string" ? body.remediationNote.trim() : null;

    if (!vulnId.startsWith("HPV-")) {
      return NextResponse.json({ success: false, message: "Invalid HPV-xxx ID." }, { status: 400 });
    }

    const db = getDb();
    db.prepare(`
      INSERT INTO hpvuln_registry_overrides (vuln_id, enabled, remediation_note, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(vuln_id) DO UPDATE SET
        enabled = excluded.enabled,
        remediation_note = excluded.remediation_note,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `).run(vulnId, enabled, remediationNote, adminUser.email || adminUser.id, Date.now());

    return NextResponse.json({ success: true, message: `${vulnId} override saved.` });
  } catch {
    return NextResponse.json({ success: false, message: "Invalid payload." }, { status: 400 });
  }
}
