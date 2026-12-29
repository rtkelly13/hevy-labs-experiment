import { NextResponse } from 'next/server';
import { readHevyEnv } from '@/lib/auth/config';
import { isDemoModeEnabled, readOAuthSession } from '@/lib/auth/session';
import { getUserQuotaUsageSummary, type QuotaConnectionMode } from '@/lib/quota/guard';
import { getOsmCacheStats } from '@/lib/quota/osmCache';
import { CLIENT_ZERO_COST_OPERATIONS } from '@/lib/quota/policy';

export const dynamic = 'force-dynamic';

async function resolveUsageAuthContext(): Promise<{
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

  const env = readHevyEnv();
  if (env.localApiKey) {
    return { mode: 'api-key' };
  }

  return { mode: 'disconnected' };
}

export async function GET(request: Request) {
  const { mode, userId } = await resolveUsageAuthContext();
  const summary = await getUserQuotaUsageSummary(request, { mode, userId });

  return NextResponse.json(
    {
      ok: true,
      mode,
      ...summary,
      osmCache: getOsmCacheStats(),
      clientZeroCostOperations: CLIENT_ZERO_COST_OPERATIONS,
      publicDataOnly: true,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
