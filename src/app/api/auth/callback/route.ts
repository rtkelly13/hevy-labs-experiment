import { NextResponse } from 'next/server';
import { getCallbackUrl, readHevyEnv } from '@/lib/auth/config';
import {
  consumeOAuthStateCookie,
  exchangeAuthorizationCode,
  tokenResponseToSession,
  writeOAuthSession,
} from '@/lib/auth/session';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get('error');
  if (error) {
    const redirectUrl = new URL('/lab/settings', url.origin);
    redirectUrl.searchParams.set('error', error);
    return NextResponse.redirect(redirectUrl);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expectedState = await consumeOAuthStateCookie();

  if (!code || !state || !expectedState || state !== expectedState) {
    const redirectUrl = new URL('/lab/settings?error=invalid_oauth_state', url.origin);
    return NextResponse.redirect(redirectUrl);
  }

  try {
    const env = readHevyEnv();
    const token = await exchangeAuthorizationCode({
      code,
      redirectUri: getCallbackUrl(request.url),
    });
    const session = tokenResponseToSession(token, env.scopes.join(' '));
    await writeOAuthSession(session);
    return NextResponse.redirect(new URL('/?connected=1', url.origin));
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'token_exchange_failed';
    const redirectUrl = new URL('/lab/settings', url.origin);
    redirectUrl.searchParams.set('error', reason.slice(0, 160));
    return NextResponse.redirect(redirectUrl);
  }
}
