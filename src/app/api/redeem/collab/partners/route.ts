import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();
    const partners = db.prepare('SELECT id, name, slug FROM coupon_partners WHERE active = 1 ORDER BY name').all();
    return NextResponse.json({ success: true, partners });
  } catch {
    return NextResponse.json({ success: false, partners: [] });
  }
}
