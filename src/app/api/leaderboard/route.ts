import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { HPVULN_REGISTRY, getHpVulnById } from "@/lib/hpvuln/registry";

const TOTAL_VULNS = HPVULN_REGISTRY.length;

export async function GET() {
  try {
    const db = getDb();
    const users = db
      .prepare(
        `
        SELECT id, username, premium_until, created_at
        FROM users
        WHERE COALESCE(is_admin, 0) = 0
          AND LOWER(COALESCE(role, 'user')) NOT IN ('admin', 'superadmin')
          AND LOWER(email) != 'info@hackerplus.in'
        ORDER BY created_at ASC
      `
      )
      .all() as Array<{ id: string; username: string; premium_until: number | null; created_at: number }>;

    const confirmedRows = db
      .prepare(
        `
        SELECT user_id, vuln_id
        FROM hpvuln_submissions
        WHERE verdict = 'confirmed' AND is_duplicate = 0 AND vuln_id IS NOT NULL
      `
      )
      .all() as Array<{ user_id: string; vuln_id: string }>;

    const byUser = new Map<string, Set<string>>();
    for (const row of confirmedRows) {
      let set = byUser.get(row.user_id);
      if (!set) {
        set = new Set<string>();
        byUser.set(row.user_id, set);
      }
      set.add(row.vuln_id);
    }

    const ranked = users
      .map((u) => {
        const foundIds = byUser.get(u.id) ?? new Set<string>();
        let rawWeight = 0;
        for (const vid of foundIds) {
          rawWeight += getHpVulnById(vid)?.weightPct ?? 0;
        }
        const protectionPct = Math.min(100, Math.round(rawWeight * 10) / 10);
        return {
          id: u.id,
          username: u.username,
          confirmedCount: foundIds.size,
          totalCount: TOTAL_VULNS,
          protectionPct,
          createdAt: u.created_at,
        };
      })
      .sort((a, b) => {
        if (b.confirmedCount !== a.confirmedCount) return b.confirmedCount - a.confirmedCount;
        if (b.protectionPct !== a.protectionPct) return b.protectionPct - a.protectionPct;
        return a.createdAt - b.createdAt;
      })
      .slice(0, 50)
      .map((row) => ({
        id: row.id,
        username: row.username,
        confirmedCount: row.confirmedCount,
        totalCount: row.totalCount,
        protectionPct: row.protectionPct,
      }));

    return NextResponse.json({ success: true, totalRegistryCount: TOTAL_VULNS, data: ranked });
  } catch {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
