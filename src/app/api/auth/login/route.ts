import { NextResponse } from 'next/server';
import { getCallbackUrl, HEVY_AUTHORIZE_URL, readHevyEnv } from '@/lib/auth/config';
import { createOAuthState } from '@/lib/auth/crypto';
import { writeOAuthStateCookie } from '@/lib/auth/session';

export async function GET(request: Request) {
  const env = readHevyEnv();
  if (!env.clientId || !env.clientSecret || !env.sessionSecret) {
    const redirectTarget = new URL('/lab/settings?error=oauth_not_configured', request.url);
    return NextResponse.redirect(redirectTarget);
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

  return NextResponse.redirect(authorizeUrl);
}
