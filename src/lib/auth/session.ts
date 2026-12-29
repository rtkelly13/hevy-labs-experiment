import { cookies } from 'next/headers';
import { HEVY_TOKEN_URL, readHevyEnv } from './config';
import { sealJson, unsealJson } from './crypto';

export const SESSION_COOKIE = 'hevy_lab_session';
export const STATE_COOKIE = 'hevy_lab_oauth_state';
export const DEMO_COOKIE = 'hevy_lab_demo';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const STATE_MAX_AGE_SECONDS = 60 * 10;

export interface OAuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
  userId?: string;
  connectedAt: string;
}

export interface HevyTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
  user_id?: string;
}

function cookieBaseOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

export async function readOAuthSession(): Promise<OAuthSession | null> {
  const { sessionSecret } = readHevyEnv();
  if (!sessionSecret) {
    return null;
  }
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) {
    return null;
  }
  return unsealJson<OAuthSession>(raw, sessionSecret);
}

export async function writeOAuthSession(session: OAuthSession): Promise<void> {
  const { sessionSecret } = readHevyEnv();
  if (!sessionSecret) {
    throw new Error('SESSION_SECRET is required to persist an OAuth session.');
  }
  const store = await cookies();
  store.set(SESSION_COOKIE, sealJson(session, sessionSecret), {
    ...cookieBaseOptions(),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  store.delete(DEMO_COOKIE);
}

export async function clearAllAuthCookies(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(STATE_COOKIE);
  store.delete(DEMO_COOKIE);
}

export async function writeOAuthStateCookie(state: string): Promise<void> {
  const store = await cookies();
  store.set(STATE_COOKIE, state, {
    ...cookieBaseOptions(),
    maxAge: STATE_MAX_AGE_SECONDS,
  });
}

export async function consumeOAuthStateCookie(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(STATE_COOKIE)?.value ?? null;
  store.delete(STATE_COOKIE);
  return value;
}

export async function isDemoModeEnabled(): Promise<boolean> {
  const store = await cookies();
  return store.get(DEMO_COOKIE)?.value === '1';
}

export async function setDemoModeCookie(enabled: boolean): Promise<void> {
  const store = await cookies();
  if (enabled) {
    store.set(DEMO_COOKIE, '1', {
      ...cookieBaseOptions(),
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  } else {
    store.delete(DEMO_COOKIE);
  }
}

export function tokenResponseToSession(
  token: HevyTokenResponse,
  fallbackScope?: string,
  nowMs: number = Date.now(),
): OAuthSession {
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: typeof token.expires_in === 'number' ? nowMs + token.expires_in * 1000 : undefined,
    scope: token.scope ?? fallbackScope,
    userId: token.user_id,
    connectedAt: new Date(nowMs).toISOString(),
  };
}

export async function exchangeAuthorizationCode(params: {
  code: string;
  redirectUri: string;
}): Promise<HevyTokenResponse> {
  const env = readHevyEnv();
  if (!env.clientId || !env.clientSecret) {
    throw new Error('HEVY_CLIENT_ID and HEVY_CLIENT_SECRET must be configured.');
  }

  const response = await fetch(HEVY_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code: params.code,
      client_id: env.clientId,
      client_secret: env.clientSecret,
      redirect_uri: params.redirectUri,
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Hevy token exchange failed (${response.status}): ${body.slice(0, 300)}`);
  }

  return (await response.json()) as HevyTokenResponse;
}

export async function refreshAccessTokenIfExpired(
  session: OAuthSession,
  nowMs: number = Date.now(),
): Promise<{ session: OAuthSession; refreshed: boolean }> {
  if (!session.expiresAt || session.expiresAt - nowMs > 60_000 || !session.refreshToken) {
    return { session, refreshed: false };
  }

  const env = readHevyEnv();
  if (!env.clientId || !env.clientSecret) {
    return { session, refreshed: false };
  }

  const response = await fetch(HEVY_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
      client_id: env.clientId,
      client_secret: env.clientSecret,
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    return { session, refreshed: false };
  }

  const token = (await response.json()) as HevyTokenResponse;
  return {
    session: {
      ...tokenResponseToSession(token, session.scope, nowMs),
      refreshToken: token.refresh_token ?? session.refreshToken,
      userId: token.user_id ?? session.userId,
    },
    refreshed: true,
  };
}
