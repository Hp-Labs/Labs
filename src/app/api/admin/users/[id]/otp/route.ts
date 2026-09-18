import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAPI } from '@/lib/services/adminGuard';
import { getUserById } from '@/lib/services/userStore';
import { generateAndStoreLoginOTP, generateAndStoreRegistrationOTPs } from '@/lib/services/otpStore';
import { getDb } from '@/lib/db';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const adminUser = requireAdminAPI("user_management");
  if (!adminUser) return NextResponse.json({ success: false }, { status: 403 });

  const targetUser = getUserById(id);
  if (!targetUser) return NextResponse.json({ success: false });

  const email = targetUser.email.toLowerCase();
  const db = getDb();
  
  const body = await req.json();
  const action = body.action; // 'login', 'register', 'reset'

  if (action === 'reset') {
    db.prepare("DELETE FROM rate_limits WHERE id = ?").run(`otp_gen_${email}`);
    db.prepare("DELETE FROM rate_limits WHERE id = ?").run(`otp_generate_${email}`);
    db.prepare("DELETE FROM rate_limits WHERE id = ?").run(`login_acc_${email}`);
    db.prepare("DELETE FROM otp_store WHERE identifier = ?").run('login_' + email);
    db.prepare("DELETE FROM otp_store WHERE identifier = ?").run(email);
    return NextResponse.json({ success: true, message: 'All rate limits and lockouts have been reset.' });
  } 
  
  else if (action === 'login') {
    // Generate without wiping the user's rate limits
    const otp = generateAndStoreLoginOTP(email);
    return NextResponse.json({ success: true, message: `Login OTP generated successfully! OTP: ${otp}`, otp });
  }
  
  else if (action === 'register') {
    const otps = generateAndStoreRegistrationOTPs(email, undefined, true); // true = bypass rate limit
    return NextResponse.json({ success: true, message: `Register OTP generated successfully! OTP: ${otps.emailOTP}`, otp: otps.emailOTP });
  }

  return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 });
}
