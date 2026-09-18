import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAPI } from '@/lib/services/adminGuard';
import { getUserById } from '@/lib/services/userStore';
import { generateAndStoreLoginOTP } from '@/lib/services/otpStore';
import { getDb } from '@/lib/db';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const adminUser = requireAdminAPI("user_management");
  if (!adminUser) return NextResponse.json({ success: false }, { status: 403 });

  const targetUser = getUserById(id);
  if (!targetUser) return NextResponse.json({ success: false });

  const email = targetUser.email.toLowerCase();
  const db = getDb();

  // Reset rate limits
  db.prepare("DELETE FROM rate_limits WHERE id = ?").run(`otp_gen_${email}`);
  db.prepare("DELETE FROM rate_limits WHERE id = ?").run(`login_acc_${email}`);
  
  // Clear any existing lockout
  db.prepare("DELETE FROM otp_store WHERE identifier = ?").run('login_' + email);

  // Generate and send new OTP
  generateAndStoreLoginOTP(email);

  return NextResponse.json({ success: true, message: 'OTP sent and limits reset successfully.' });
}
