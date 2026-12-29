export const HEVY_AUTHORIZE_URL = 'https://hevy.com/oauth/authorize';
export const HEVY_TOKEN_URL = 'https://hevy.com/api/token';
export const HEVY_API_BASE_URL = 'https://api.hevyapp.com/v1';

export const DEFAULT_OAUTH_SCOPES = ['read-workout', 'read-routine'] as const;

export interface HevyOAuthEnv {
  clientId: string | undefined;
  clientSecret: string | undefined;
  scopes: string[];
  sessionSecret: string | undefined;
  appUrl: string | undefined;
  localApiKey: string | undefined;
}

export interface OAuthConfigStatus {
  oauthReady: boolean;
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasSessionSecret: boolean;
  hasLocalApiKey: boolean;
  scopes: string[];
  callbackUrl: string;
}

export function readHevyEnv(): HevyOAuthEnv {
  const rawScopes = process.env.HEVY_OAUTH_SCOPES?.trim();
  const scopes = rawScopes
    ? rawScopes.split(/[\s,]+/).filter(Boolean)
    : [...DEFAULT_OAUTH_SCOPES];

  return {
    clientId: process.env.HEVY_CLIENT_ID?.trim() || undefined,
    clientSecret: process.env.HEVY_CLIENT_SECRET?.trim() || undefined,
    scopes,
    sessionSecret: process.env.SESSION_SECRET?.trim() || undefined,
    appUrl: process.env.APP_URL?.trim().replace(/\/+$/, '') || undefined,
    localApiKey: process.env.HEVY_API_KEY?.trim() || undefined,
  };
}

export function getCallbackUrl(requestUrl?: string): string {
  const { appUrl } = readHevyEnv();
  if (appUrl) {
    return `${appUrl}/api/auth/callback`;
  }
  if (requestUrl) {
    const origin = new URL(requestUrl).origin;
    return `${origin}/api/auth/callback`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}/api/auth/callback`;
  }
  return 'http://localhost:3000/api/auth/callback';
}

export function getOAuthConfigStatus(requestUrl?: string): OAuthConfigStatus {
  const env = readHevyEnv();
  const hasClientId = Boolean(env.clientId);
  const hasClientSecret = Boolean(env.clientSecret);
  const hasSessionSecret = Boolean(env.sessionSecret && env.sessionSecret.length >= 16);

  return {
    oauthReady: hasClientId && hasClientSecret && hasSessionSecret,
    hasClientId,
    hasClientSecret,
    hasSessionSecret,
    hasLocalApiKey: Boolean(env.localApiKey),
    scopes: env.scopes,
    callbackUrl: getCallbackUrl(requestUrl),
  };
}
