import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAdminAPI } from "@/lib/services/adminGuard";

export async function GET(req: Request) {
  const adminUser = await requireAdminAPI("hpvuln-reviews:list");
  if (!adminUser) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 403 });
  }

  const url = new URL(req.url);
  const filter = url.searchParams.get("verdict") || "needs_review";
  const db = getDb();

  const rows =
    filter === "all"
      ? db
          .prepare(
            `SELECT s.*, u.username, u.email as user_email
             FROM hpvuln_submissions s
             LEFT JOIN users u ON s.user_id = u.id
             ORDER BY s.created_at DESC
             LIMIT 200`
          )
          .all()
      : filter === "duplicates"
        ? db
            .prepare(
              `SELECT s.*, u.username, u.email as user_email
               FROM hpvuln_submissions s
               LEFT JOIN users u ON s.user_id = u.id
               WHERE s.is_duplicate = 1
               ORDER BY s.created_at DESC
               LIMIT 200`
            )
            .all()
        : db
            .prepare(
              `SELECT s.*, u.username, u.email as user_email
               FROM hpvuln_submissions s
               LEFT JOIN users u ON s.user_id = u.id
               WHERE s.verdict = ?
               ORDER BY s.created_at DESC
               LIMIT 200`
            )
            .all(filter);

  const phashFlags = db
    .prepare(
      `SELECT id, user_id, event_type, details, severity, created_at
       FROM security_events
       WHERE event_type IN ('hpvuln_duplicate_phash', 'hpvuln_duplicate_phash_secondary')
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all();

  return NextResponse.json({ success: true, data: rows, phashFlags });
}
