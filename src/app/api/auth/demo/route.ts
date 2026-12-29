import { NextResponse } from 'next/server';
import { setDemoModeCookie } from '@/lib/auth/session';

export async function POST(request: Request) {
  let enabled = true;
  try {
    const body = (await request.json()) as { enabled?: boolean };
    if (typeof body.enabled === 'boolean') {
      enabled = body.enabled;
    }
  } catch {
    enabled = true;
  }

  await setDemoModeCookie(enabled);
  return NextResponse.json({ ok: true, demo: enabled });
}
