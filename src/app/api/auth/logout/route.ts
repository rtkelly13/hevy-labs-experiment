import { NextResponse } from 'next/server';
import { clearAllAuthCookies } from '@/lib/auth/session';

export async function POST() {
  await clearAllAuthCookies();
  return NextResponse.json({ ok: true });
}
