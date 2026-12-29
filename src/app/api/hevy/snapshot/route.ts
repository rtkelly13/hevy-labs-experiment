import { NextResponse } from 'next/server';
import { readHevyEnv } from '@/lib/auth/config';
import { isDemoModeEnabled, readOAuthSession, writeOAuthSession } from '@/lib/auth/session';
import { loadLabSnapshot } from '@/lib/hevy/server';
import {
  attachQuotaHeaders,
  enforceApiQuota,
  type QuotaConnectionMode,
} from '@/lib/quota/guard';

async function resolveSnapshotAuthContext(): Promise<{
  mode: QuotaConnectionMode;
  userId?: string;
}> {
  try {
    if (await isDemoModeEnabled()) {
      return { mode: 'demo' };
    }

    const session = await readOAuthSession();
    if (session) {
      return { mode: 'oauth', userId: session.userId };
    }
  } catch {
    // Fallback cleanly when invoked outside Next.js request cookie scope
  }

  if (readHevyEnv().localApiKey) {
    return { mode: 'api-key' };
  }

  return { mode: 'disconnected' };
}

export async function GET(request: Request) {
  const authContext = await resolveSnapshotAuthContext();
  const quota = await enforceApiQuota(request, 'hevy_snapshot', authContext);
  if (!quota.allowed) {
    return quota.response;
  }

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
    return attachQuotaHeaders(
      NextResponse.json(
        { error: 'Not connected. Sign in with Hevy OAuth or enable Demo Mode.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  if (error || !snapshot) {
    return attachQuotaHeaders(
      NextResponse.json(
        { error: error ?? 'Unable to load Hevy snapshot.' },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  return attachQuotaHeaders(
    NextResponse.json(snapshot, {
      headers: { 'Cache-Control': 'no-store' },
    }),
    quota.headers,
  );
}
