import { NextResponse } from 'next/server';
import { getDb, logSecurityEvent } from '@/lib/db';
import { consumeRateLimit } from '@/lib/services/rateLimiter';
import { sendCollabActivationCode } from '@/lib/services/emailService';
import crypto from 'crypto';

function getIp(req: Request) { return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'; }

export async function POST(req: Request) {
  const ip = getIp(req);
  try {
    const { studentId, email, phone } = await req.json();
    if (!studentId || !email || !phone) return NextResponse.json({ success: false, error: 'All fields required.' }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ success: false, error: 'Invalid email address.' }, { status: 400 });
    if (!/^\+?[0-9]{10,15}$/.test(phone.replace(/[\s\-]/g, ''))) return NextResponse.json({ success: false, error: 'Invalid phone number (min 10 digits).' }, { status: 400 });

    const allowed = consumeRateLimit('collab_send:' + studentId, 3, 60 * 60 * 1000);
    if (!allowed) return NextResponse.json({ success: false, error: 'Too many code requests. Try again in an hour.' }, { status: 429 });

    const db = getDb();
    const student = db.prepare('SELECT * FROM collaboration_students WHERE id = ?').get(studentId) as any;
    if (!student) return NextResponse.json({ success: false, error: 'Student not found.' }, { status: 404 });

    if (student.locked_email && student.locked_email !== email.toLowerCase()) {
      return NextResponse.json({ success: false, error: 'Email is already locked for this roll number. Cannot change.' }, { status: 400 });
    }
    const emailTaken = db.prepare("SELECT id FROM collaboration_students WHERE locked_email = ? AND id != ? AND status IN ('CLAIMED','REDEEMED','ACTIVATED')").get(email.toLowerCase(), studentId);
    if (emailTaken) return NextResponse.json({ success: false, error: 'This email is already associated with another student.' }, { status: 400 });
    const phoneTaken = db.prepare("SELECT id FROM collaboration_students WHERE locked_phone = ? AND id != ? AND status IN ('CLAIMED','REDEEMED','ACTIVATED')").get(phone, studentId);
    if (phoneTaken) return NextResponse.json({ success: false, error: 'This phone number is already associated with another student.' }, { status: 400 });

    const secret = process.env.HPLABS_FLAG_SECRET || 'hplabs-default-secret';
    const payload = studentId + email.toLowerCase() + Date.now().toString();
    const raw = crypto.createHmac('sha256', secret).update(payload).digest('hex').substring(0, 8).toUpperCase();
    const formattedCode = raw.substring(0, 4) + '-' + raw.substring(4, 8);
    const codeHash = crypto.createHash('sha256').update(formattedCode + secret).digest('hex');

    const now = Date.now();
    const batch = db.prepare('SELECT * FROM collaboration_batches WHERE id = ?').get(student.batch_id) as any;

    db.prepare("UPDATE collaboration_students SET locked_email=?, locked_phone=?, secret_code_hash=?, code_sent_at=?, code_expires_at=?, code_attempts=0, status='CLAIMED' WHERE id=?")
      .run(email.toLowerCase(), phone, codeHash, now, now + 30 * 60 * 1000, studentId);

    const plan = batch?.plan || 'BASIC';
    const totalMonths = (batch?.access_duration_months || 3) + (batch?.bonus_months || 2);
    await sendCollabActivationCode({ to: email, studentName: student.name, partnerName: batch?.organization || 'Partner', plan, durationMonths: totalMonths, code: formattedCode });

    logSecurityEvent({ eventType: 'collab_code_sent', ip, details: { studentId, email }, severity: 'info' });
    return NextResponse.json({ success: true, message: 'Code sent to your email. Valid for 30 minutes.' });
  } catch (err) {
    console.error('send-code error:', err);
    return NextResponse.json({ success: false, error: 'Failed to send code. Try again.' }, { status: 500 });
  }
}
