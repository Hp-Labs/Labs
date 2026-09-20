import { NextResponse } from 'next/server';
import { getDb, logSecurityEvent } from '@/lib/db';
import { getSession } from '@/lib/services/sessionStore';
import { consumeRateLimit } from '@/lib/services/rateLimiter';
import crypto from 'crypto';

function getIp(req: Request) { return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'; }

export async function POST(req: Request) {
  const ip = getIp(req);
  const cookie = req.headers.get('cookie') || '';
  const match = cookie.match(/hplabs_session_id=([^;]+)/);
  const sessionId = match?.[1]?.trim();
  if (!sessionId) return NextResponse.json({ success: false, error: 'Login required to activate plan.' }, { status: 401 });
  const sessionUser = getSession(sessionId);
  if (!sessionUser?.id) return NextResponse.json({ success: false, error: 'Invalid session.' }, { status: 401 });

  try {
    const { studentId, code } = await req.json();
    if (!studentId || !code) return NextResponse.json({ success: false, error: 'Student ID and code required.' }, { status: 400 });

    const allowed = consumeRateLimit('collab_activate:' + studentId, 3, 30 * 60 * 1000);
    if (!allowed) return NextResponse.json({ success: false, error: 'Too many attempts. Try again in 30 minutes.' }, { status: 429 });

    const db = getDb();
    const student = db.prepare('SELECT * FROM collaboration_students WHERE id = ?').get(studentId) as any;
    if (!student) return NextResponse.json({ success: false, error: 'Student record not found.' }, { status: 404 });
    if (student.status === 'REDEEMED' || student.status === 'ACTIVATED') return NextResponse.json({ success: false, error: 'This enrollment has already been redeemed.' }, { status: 400 });
    if (student.status !== 'CLAIMED') return NextResponse.json({ success: false, error: 'Please verify your roll number first.' }, { status: 400 });
    if (!student.code_expires_at || Date.now() > student.code_expires_at) {
      db.prepare("UPDATE collaboration_students SET status='PENDING', secret_code_hash=NULL, code_attempts=0 WHERE id=?").run(studentId);
      return NextResponse.json({ success: false, error: 'Code expired. Please request a new code.' }, { status: 400 });
    }
    if (student.locked_email && student.locked_email !== (sessionUser as any).email?.toLowerCase()) {
      logSecurityEvent({ eventType: 'collab_email_mismatch', userId: sessionUser.id, ip, details: { studentId }, severity: 'warn' });
      return NextResponse.json({ success: false, error: 'This code can only be activated from the email it was sent to. Please login with the correct email.' }, { status: 403 });
    }
    const secret = process.env.HPLABS_FLAG_SECRET || 'hplabs-default-secret';
    const inputCode = code.trim().toUpperCase();
    const expectedHash = crypto.createHash('sha256').update(inputCode + secret).digest('hex');
    if (expectedHash !== student.secret_code_hash) {
      const newAttempts = (student.code_attempts || 0) + 1;
      if (newAttempts >= 3) {
        db.prepare("UPDATE collaboration_students SET code_attempts=?, status='PENDING', secret_code_hash=NULL WHERE id=?").run(newAttempts, studentId);
        logSecurityEvent({ eventType: 'collab_code_locked', userId: sessionUser.id, ip, details: { studentId }, severity: 'warn' });
        return NextResponse.json({ success: false, error: 'Too many wrong attempts. Please request a new code.' }, { status: 400 });
      }
      db.prepare('UPDATE collaboration_students SET code_attempts=? WHERE id=?').run(newAttempts, studentId);
      return NextResponse.json({ success: false, error: 'Invalid code. ' + (3 - newAttempts) + ' attempt(s) remaining.' }, { status: 400 });
    }
    const batch = db.prepare('SELECT * FROM collaboration_batches WHERE id = ?').get(student.batch_id) as any;
    if (!batch) return NextResponse.json({ success: false, error: 'Batch configuration not found.' }, { status: 400 });

    const totalMonths = (batch.access_duration_months || 3) + (batch.bonus_months || 2);
    const now = Date.now();
    const user = db.prepare('SELECT premium_until FROM users WHERE id = ?').get(sessionUser.id) as any;
    const baseTime = (user?.premium_until && user.premium_until > now) ? user.premium_until : now;
    const newPremiumUntil = baseTime + (totalMonths * 30 * 24 * 60 * 60 * 1000);

    db.transaction(() => {
      db.prepare('UPDATE users SET plan=?, premium_until=?, updated_at=? WHERE id=?').run(batch.plan, newPremiumUntil, now, sessionUser.id);
      db.prepare("UPDATE collaboration_students SET status='REDEEMED', user_id=?, activated_at=? WHERE id=?").run(sessionUser.id, now, studentId);
      db.prepare('UPDATE collaboration_batches SET used_slots=used_slots+1 WHERE id=?').run(batch.id);
    })();

    logSecurityEvent({ eventType: 'collab_redeemed', userId: sessionUser.id, ip, details: { studentId, plan: batch.plan, months: totalMonths }, severity: 'info' });
    return NextResponse.json({ success: true, plan: batch.plan, months: totalMonths, message: batch.plan + ' plan activated for ' + totalMonths + ' months!' });
  } catch (err) {
    console.error('collab activate error:', err);
    return NextResponse.json({ success: false, error: 'Server error.' }, { status: 500 });
  }
}
