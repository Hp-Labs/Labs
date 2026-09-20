import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdminAPI } from '@/lib/services/adminGuard';
import crypto from 'crypto';

export async function GET() {
  const admin = await requireAdminAPI();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = getDb();
  const coupons = db.prepare('SELECT * FROM promo_coupons ORDER BY created_at DESC').all();
  return NextResponse.json({ success: true, coupons });
}

export async function POST(req: Request) {
  const admin = await requireAdminAPI();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await req.json();
    const { code, prefix = 'IND', plan, duration_months, is_free = 1, discount_pct = 0, max_uses = 1, expires_at } = body;
    if (!code || !plan || !duration_months) return NextResponse.json({ error: 'code, plan, duration_months required' }, { status: 400 });
    if (!/^[A-Z0-9]+$/i.test(code)) return NextResponse.json({ error: 'Code must be alphanumeric only (A-Z, 0-9)' }, { status: 400 });
    const db = getDb();
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO promo_coupons (id,code,prefix,plan,duration_months,is_free,discount_pct,max_uses,used_count,expires_at,created_at,created_by) VALUES (?,?,?,?,?,?,?,?,0,?,?,?)')
      .run(id, code.toUpperCase(), prefix.toUpperCase(), plan, Number(duration_months), is_free ? 1 : 0, Number(discount_pct), Number(max_uses), expires_at || null, Date.now(), (admin as any).email || 'admin');
    return NextResponse.json({ success: true, id, code: code.toUpperCase() });
  } catch (err: any) {
    if (err?.message?.includes('UNIQUE')) return NextResponse.json({ error: 'Coupon code already exists' }, { status: 409 });
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
