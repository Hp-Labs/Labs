// Authenticated PoC video streaming endpoint (owner or verified admin only, strict path validation).
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { requireAdminAPI } from "@/lib/services/adminGuard";
import {
  getPocMediaDir,
  isSafeStoredVideoFilename,
  mimeForVideoFilename,
} from "@/lib/hpvuln/mediaValidator";

export async function GET(req: Request, props: { params: Promise<{ filename: string }> }) {
  const { filename } = await props.params;
  if (!isSafeStoredVideoFilename(filename)) {
    return NextResponse.json({ success: false, message: "Invalid media identifier." }, { status: 400 });
  }

  const cookieHeader = req.headers.get("cookie") || "";
  const userMatch = cookieHeader.match(/hplabs_session_id=([^;]+)/);
  const sessionUser = userMatch ? getSession(userMatch[1].trim()) : null;
  const adminUser = await requireAdminAPI("hpvuln-media:read");

  if (!sessionUser && !adminUser) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const row = db
    .prepare("SELECT user_id FROM hpvuln_submissions WHERE video_filename = ? LIMIT 1")
    .get(filename) as { user_id: string } | undefined;

  if (!row) {
    return NextResponse.json({ success: false, message: "Media not found." }, { status: 404 });
  }

  if (!adminUser && sessionUser?.id !== row.user_id) {
    return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
  }

  const mediaDir = path.resolve(getPocMediaDir());
  const fullPath = path.resolve(mediaDir, filename);
  if (!fullPath.startsWith(mediaDir + path.sep) || !fs.existsSync(fullPath)) {
    return NextResponse.json({ success: false, message: "Media file missing." }, { status: 404 });
  }

  const buf = fs.readFileSync(fullPath);
  const mime = mimeForVideoFilename(filename);

  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(buf.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${filename}"`,
    },
  });
}
