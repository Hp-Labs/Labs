import { NextResponse } from 'next/server';
import { getDb, logSecurityEvent } from '@/lib/db';
import { consumeRateLimit } from '@/lib/services/rateLimiter';

function getIp(req: Request) { return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'; }

export async function POST(req: Request) {
  const ip = getIp(req);
  const allowed = consumeRateLimit('collab_verify:' + ip, 5, 15 * 60 * 1000);
  if (!allowed) return NextResponse.json({ success: false, error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });

  try {
    const { partnerId, rollNumber } = await req.json();
    if (!partnerId || !rollNumber) return NextResponse.json({ success: false, error: 'Partner and roll number required.' }, { status: 400 });
    const db = getDb();

    const student = db.prepare(`
      SELECT cs.id, cs.name, cs.status, cs.locked_email
      FROM collaboration_students cs
      JOIN collaboration_batches cb ON cs.batch_id = cb.id
      WHERE (cb.partner_id = ? OR cb.organization = ?)
        AND UPPER(cs.roll_number) = UPPER(?)
      ORDER BY cs.created_at DESC LIMIT 1
    `).get(partnerId, partnerId, rollNumber.trim()) as any;

    if (!student) {
      logSecurityEvent({ eventType: 'collab_verify_fail', ip, details: { partnerId, rollNumber: rollNumber.trim(), reason: 'not_found' } });
      return NextResponse.json({ success: false, error: 'Roll number not found in our partner records.' }, { status: 404 });
    }
    if (student.status === 'REDEEMED' || student.status === 'ACTIVATED') {
      return NextResponse.json({ success: false, error: 'This roll number has already been redeemed.' }, { status: 400 });
    }
    if (student.status === 'CLAIMED' && student.locked_email) {
      return NextResponse.json({ success: false, error: 'This roll number is already being claimed. Check your email for the code.' }, { status: 400 });
    }
    return NextResponse.json({ success: true, studentName: student.name, studentId: student.id });
  } catch (err) {
    console.error('collab verify error:', err);
    return NextResponse.json({ success: false, error: 'Server error.' }, { status: 500 });
  }
}
