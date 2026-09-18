import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdminAPI } from '@/lib/services/adminGuard';
import { getUserById } from '@/lib/services/userStore';
import { createSession } from '@/lib/services/sessionStore';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const adminUser = requireAdminAPI("user_management");
  if (!adminUser) return NextResponse.json({ success: false }, { status: 403 });

  const targetUser = getUserById(id);
  if (!targetUser) return NextResponse.json({ success: false });

  const safeTargetUser = { ...targetUser, mfaVerified: true };
  delete safeTargetUser.passwordHash;
  delete safeTargetUser.passwordSalt;
  const sessionToken = createSession(safeTargetUser);

  const db = getDb();
  db.prepare("INSERT OR REPLACE INTO remote_login (email, session_token, expires_at) VALUES (?, ?, ?)").run(
    targetUser.email.toLowerCase(), 
    sessionToken, 
    Date.now() + 5 * 60 * 1000 // 5 minutes to claim
  );

  return NextResponse.json({ success: true, message: 'Remote login authorized. User will be logged in automatically within 3 seconds.' });
}
