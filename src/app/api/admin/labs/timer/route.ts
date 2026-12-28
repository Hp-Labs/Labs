import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdminAPI } from '@/lib/services/adminGuard';

export async function POST(req: Request) {
  const adminUser = await requireAdminAPI();
  if (!adminUser) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });

  try {
    const { lab_session_id, action } = await req.json();
    const db = getDb();
    
    if (action === 'add_hour') {
      db.prepare(`UPDATE lab_sessions SET expires_at = expires_at + 3600000 WHERE lab_session_id = ?`).run(lab_session_id);
    } else if (action === 'terminate') {
      db.prepare(`UPDATE lab_sessions SET expires_at = ? WHERE lab_session_id = ?`).run(Date.now() - 1000, lab_session_id);
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
