import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAdminAPI } from "@/lib/services/adminGuard";

export async function GET(req: NextRequest) {
  const admin = await requireAdminAPI("admin_collab_requests_list");
  if (!admin) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const statusFilter = req.nextUrl.searchParams.get("status")?.toUpperCase() || "ALL";
  const db = getDb();

  let rows;
  if (statusFilter === "PENDING" || statusFilter === "APPROVED" || statusFilter === "REJECTED") {
    rows = db
      .prepare(`
        SELECT r.*, c.code_preview, c.status AS code_status, c.expires_at AS code_expires_at,
               c.redeemed_at AS code_redeemed_at, c.duration_months AS code_duration_months
        FROM collab_requests r
        LEFT JOIN collab_activation_codes c ON c.id = r.activation_code_id
        WHERE r.status = ?
        ORDER BY r.created_at DESC
        LIMIT 200
      `)
      .all(statusFilter);
  } else {
    rows = db
      .prepare(`
        SELECT r.*, c.code_preview, c.status AS code_status, c.expires_at AS code_expires_at,
               c.redeemed_at AS code_redeemed_at, c.duration_months AS code_duration_months
        FROM collab_requests r
        LEFT JOIN collab_activation_codes c ON c.id = r.activation_code_id
        ORDER BY
          CASE r.status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END,
          r.created_at DESC
        LIMIT 200
      `)
      .all();
  }

  const summary = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
        SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected
      FROM collab_requests
    `)
    .get() as { pending: number | null; approved: number | null; rejected: number | null };

  return NextResponse.json({
    success: true,
    requests: rows,
    counts: {
      pending: summary?.pending ?? 0,
      approved: summary?.approved ?? 0,
      rejected: summary?.rejected ?? 0,
    },
  });
}
