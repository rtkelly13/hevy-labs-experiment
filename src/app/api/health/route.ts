import { NextResponse } from 'next/server';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { GYM_SPEC_VERSION } from '@/lib/gym/schema';

export const dynamic = 'force-dynamic';

export function GET() {
  const oauth = getOAuthConfigStatus();
  const upstashConfigured = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );

  return NextResponse.json(
    {
      ok: true,
      service: 'hevy-labs-experiment',
      version: '0.1.0',
      gymSpecVersion: GYM_SPEC_VERSION,
      publicDataOnly: true,
      oauthConfigured: oauth.hasClientId && oauth.hasClientSecret,
      sessionSecretConfigured: oauth.hasSessionSecret,
      webhookSecretConfigured: Boolean(process.env.HEVY_WEBHOOK_SECRET?.trim()),
      quotaBackend: upstashConfigured ? 'upstash' : 'memory',
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
