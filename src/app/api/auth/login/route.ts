import { NextResponse } from 'next/server';
import { getCallbackUrl, HEVY_AUTHORIZE_URL, readHevyEnv } from '@/lib/auth/config';
import { createOAuthState } from '@/lib/auth/crypto';
import {
  isDemoModeEnabled,
  readOAuthSession,
  writeOAuthStateCookie,
} from '@/lib/auth/session';
import {
  attachQuotaHeaders,
  enforceApiQuota,
  type QuotaConnectionMode,
} from '@/lib/quota/guard';

async function resolveLoginAuthContext(): Promise<{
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
  const authContext = await resolveLoginAuthContext();
  const quota = await enforceApiQuota(request, 'auth_login', authContext);
  if (!quota.allowed) {
    return quota.response;
  }

  const env = readHevyEnv();
  if (!env.clientId || !env.clientSecret || !env.sessionSecret) {
    const redirectTarget = new URL('/lab/settings?error=oauth_not_configured', request.url);
    return attachQuotaHeaders(NextResponse.redirect(redirectTarget), quota.headers);
  }

  const state = createOAuthState();
  await writeOAuthStateCookie(state);

  const authorizeUrl = new URL(HEVY_AUTHORIZE_URL);
  authorizeUrl.searchParams.set('client_id', env.clientId);
  authorizeUrl.searchParams.set('redirect_uri', getCallbackUrl(request.url));
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('state', state);
  if (env.scopes.length > 0) {
    authorizeUrl.searchParams.set('scope', env.scopes.join(' '));
  }

  return attachQuotaHeaders(NextResponse.redirect(authorizeUrl), quota.headers);
}
