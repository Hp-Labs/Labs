import { NextResponse, NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const text = await req.text();
    const body = JSON.parse(text);
    if (!body.email) return NextResponse.json({ success: false });
    
    const email = body.email.toLowerCase().trim();
    const db = getDb();
    
    // Only delete if they are NOT verified!
    const user = db.prepare("SELECT id, email_verified FROM users WHERE email = ?").get(email) as any;
    
    if (user && !user.email_verified) {
      db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
      db.prepare("DELETE FROM otp_store WHERE identifier = ?").run(email);
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ success: false });
  }
}
