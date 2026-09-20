import { NextResponse } from 'next/server';
import { getDb, logSecurityEvent } from '@/lib/db';
import { getSession } from '@/lib/services/sessionStore';
import { consumeRateLimit } from '@/lib/services/rateLimiter';
import crypto from 'crypto';

function getIp(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function POST(req: Request) {
  const ip = getIp(req);
  const cookie = req.headers.get('cookie') || '';
  const match = cookie.match(/hplabs_session_id=([^;]+)/);
  const sessionId = match?.[1]?.trim();
  if (!sessionId) return NextResponse.json({ success: false, error: 'Login required to redeem a code.' }, { status: 401 });

  const sessionUser = getSession(sessionId);
  if (!sessionUser?.id) return NextResponse.json({ success: false, error: 'Invalid session.' }, { status: 401 });

  const allowed = consumeRateLimit('promo:' + sessionUser.id, 10, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ success: false, error: 'Too many attempts. Try again later.' }, { status: 429 });

  try {
    const { code } = await req.json();
    if (!code || typeof code !== 'string') return NextResponse.json({ success: false, error: 'Code is required.' }, { status: 400 });
    const cleanCode = code.trim().toUpperCase();
    const db = getDb();
    const coupon = db.prepare('SELECT * FROM promo_coupons WHERE UPPER(code) = ? AND (expires_at IS NULL OR expires_at > ?) AND used_count < max_uses').get(cleanCode, Date.now()) as any;
    if (!coupon) {
      logSecurityEvent({ eventType: 'promo_redeem_fail', userId: sessionUser.id, ip, details: { code: cleanCode, reason: 'not_found_or_expired' } });
      return NextResponse.json({ success: false, error: 'Invalid or expired coupon code.' }, { status: 400 });
    }
    const alreadyUsed = db.prepare('SELECT id FROM promo_coupon_uses WHERE coupon_id = ? AND user_id = ?').get(coupon.id, sessionUser.id);
    if (alreadyUsed) return NextResponse.json({ success: false, error: 'You have already used this coupon.' }, { status: 400 });

    const now = Date.now();
    const user = db.prepare('SELECT premium_until, plan FROM users WHERE id = ?').get(sessionUser.id) as any;
    const baseTime = (user?.premium_until && user.premium_until > now) ? user.premium_until : now;
    const newPremiumUntil = baseTime + (coupon.duration_months * 30 * 24 * 60 * 60 * 1000);

    db.transaction(() => {
      db.prepare('UPDATE users SET plan = ?, premium_until = ?, updated_at = ? WHERE id = ?').run(coupon.plan, newPremiumUntil, now, sessionUser.id);
      db.prepare('UPDATE promo_coupons SET used_count = used_count + 1 WHERE id = ?').run(coupon.id);
      db.prepare('INSERT INTO promo_coupon_uses (id, coupon_id, user_id, used_at) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), coupon.id, sessionUser.id, now);
    })();

    logSecurityEvent({ eventType: 'promo_redeem_success', userId: sessionUser.id, ip, details: { code: cleanCode, plan: coupon.plan, months: coupon.duration_months }, severity: 'info' });
    return NextResponse.json({ success: true, plan: coupon.plan, durationMonths: coupon.duration_months, message: coupon.plan + ' plan activated for ' + coupon.duration_months + ' month(s)!' });
  } catch (err) {
    console.error('promo redeem error:', err);
    return NextResponse.json({ success: false, error: 'Server error.' }, { status: 500 });
  }
}
