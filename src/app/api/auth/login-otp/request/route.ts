import { NextResponse, NextRequest } from 'next/server';
import { generateAndStoreLoginOTP } from '@/lib/services/otpStore';
import { getUserByEmail } from '@/lib/services/userStore';
import { consumeRateLimit } from '@/lib/services/rateLimiter';

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    if (!email) return NextResponse.json({ success: false, message: 'Email required' }, { status: 400 });
    
    const normEmail = email.toLowerCase().trim();
    
    const user = getUserByEmail(normEmail);
    if (!user) return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    if (user.email === 'info@hackerplus.in' || user.isAdmin) {
      return NextResponse.json({ success: false, message: 'Admin login is not allowed on the public portal.' }, { status: 403 });
    }

    
    if (!consumeRateLimit(`otp_gen_${normEmail}`, 3, 15 * 60 * 1000)) {
      return NextResponse.json({ success: false, message: 'Too many OTP requests. Please wait 15 minutes.' }, { status: 429 });
    }
    generateAndStoreLoginOTP(normEmail);
    
    return NextResponse.json({ success: true, message: 'OTP sent' });
  } catch(e) {
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 });
  }
}
