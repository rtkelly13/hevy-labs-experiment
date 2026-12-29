import { NextResponse } from 'next/server';
import { writeOAuthSession } from '@/lib/auth/session';
import { loadLabSnapshot } from '@/lib/hevy/server';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get('limit') ?? '30');
  const workoutLimit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
    : 30;

  const { context, snapshot, error } = await loadLabSnapshot({ workoutLimit });

  if (context.refreshedSession) {
    await writeOAuthSession(context.refreshedSession);
  }

  if (context.mode === 'disconnected') {
    return NextResponse.json(
      { error: 'Not connected. Sign in with Hevy OAuth or enable Demo Mode.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (error || !snapshot) {
    return NextResponse.json(
      { error: error ?? 'Unable to load Hevy snapshot.' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(snapshot, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
