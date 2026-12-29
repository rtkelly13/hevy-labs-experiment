import { NextResponse } from 'next/server';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { getHevyContext } from '@/lib/hevy/server';
import { writeOAuthSession } from '@/lib/auth/session';

export async function GET(request: Request) {
  const config = getOAuthConfigStatus(request.url);
  const context = await getHevyContext();

  if (context.refreshedSession) {
    await writeOAuthSession(context.refreshedSession);
  }

  return NextResponse.json(
    {
      mode: context.mode,
      oauthReady: config.oauthReady,
      scopes: context.session?.scope?.split(/\s+/).filter(Boolean) ?? config.scopes,
      connectedAt: context.session?.connectedAt ?? null,
      expiresAt: context.session?.expiresAt ?? null,
      callbackUrl: config.callbackUrl,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
