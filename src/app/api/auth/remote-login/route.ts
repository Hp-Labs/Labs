import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get('email');
  if (!email) return NextResponse.json({ success: false });

  const db = getDb();
  const normEmail = email.toLowerCase().trim();
  const record = db.prepare("SELECT * FROM remote_login WHERE email = ?").get(normEmail) as any;
  
  if (record && Date.now() < record.expires_at) {
    db.prepare("DELETE FROM remote_login WHERE email = ?").run(normEmail);
    const res = NextResponse.json({ success: true, user: { email: normEmail } });
    res.cookies.set('hplabs_session_id', record.session_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 86400
    });
    return res;
  }
  return NextResponse.json({ success: false });
}
