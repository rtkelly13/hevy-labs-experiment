import { NextResponse } from 'next/server';
import { readHevyEnv } from '@/lib/auth/config';
import {
  isDemoModeEnabled,
  readOAuthSession,
  setDemoModeCookie,
} from '@/lib/auth/session';
import {
  attachQuotaHeaders,
  enforceApiQuota,
  type QuotaConnectionMode,
} from '@/lib/quota/guard';

async function resolveDemoAuthContext(): Promise<{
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

export async function POST(request: Request) {
  const authContext = await resolveDemoAuthContext();
  const quota = await enforceApiQuota(request, 'auth_demo', authContext);
  if (!quota.allowed) {
    return quota.response;
  }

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
  return attachQuotaHeaders(
    NextResponse.json(
      { ok: true, demo: enabled },
      { headers: { 'Cache-Control': 'no-store' } },
    ),
    quota.headers,
  );
}
