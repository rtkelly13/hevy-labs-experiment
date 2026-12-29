import { NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attachQuotaHeaders,
  enforceApiQuota,
  getUserQuotaUsageSummary,
  resolveQuotaSubject,
} from '@/lib/quota/guard';
import {
  OSM_CACHE_MAX_ENTRIES,
  OSM_CACHE_TTL_MS,
  buildOsmCacheKey,
  getCachedOsmFootprint,
  getOsmCacheStats,
  resetOsmCacheForTests,
  setCachedOsmFootprint,
} from '@/lib/quota/osmCache';
import {
  CLIENT_ZERO_COST_OPERATIONS,
  PUBLIC_DATA_SOURCES,
  QUOTA_POLICIES,
  formatMicroUsd,
  getQuotaBudgetConfig,
} from '@/lib/quota/policy';
import {
  MemoryQuotaStore,
  UpstashRestQuotaStore,
  getQuotaBackendKind,
  getQuotaStore,
  resetMemoryQuotaStoreForTests,
} from '@/lib/quota/store';

const SAVED_ENV_KEYS = [
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'HEVY_LABS_DAILY_COST_CAP_USD',
  'HEVY_LABS_ANON_DAILY_COST_CAP_USD',
  'HEVY_LABS_GLOBAL_DAILY_CAP_USD',
] as const;

let envSnapshot: Record<string, string | undefined> = {};

function makeRequest(headers?: Record<string, string>): Request {
  return new Request('https://hevy-labs.example.com/api/gym/osm-lookup', {
    headers,
  });
}

beforeEach(() => {
  envSnapshot = {};
  for (const key of SAVED_ENV_KEYS) {
    envSnapshot[key] = process.env[key];
    delete process.env[key];
  }
  resetMemoryQuotaStoreForTests();
  resetOsmCacheForTests();
});

afterEach(() => {
  for (const key of SAVED_ENV_KEYS) {
    const prev = envSnapshot[key];
    if (prev === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = prev;
    }
  }
  resetMemoryQuotaStoreForTests();
  resetOsmCacheForTests();
  vi.restoreAllMocks();
});

describe('quota policy & formatting', () => {
  it('registers only strictly public data sources and $0 client-side operations', () => {
    expect(PUBLIC_DATA_SOURCES).toHaveLength(5);
    expect(PUBLIC_DATA_SOURCES.every((src) => src.publicOnly === true)).toBe(true);
    expect(PUBLIC_DATA_SOURCES.map((src) => src.id)).toEqual([
      'hevy_public_api',
      'osm_overpass',
      'osm_standard_tiles',
      'esri_world_imagery',
      'browser_local_compute',
    ]);
    expect(CLIENT_ZERO_COST_OPERATIONS).toHaveLength(5);
    expect(CLIENT_ZERO_COST_OPERATIONS.every((op) => op.serverCostMicroUsd === 0)).toBe(true);
  });

  it('formats micro-USD values cleanly across small and large scales', () => {
    expect(formatMicroUsd(0)).toBe('$0.0000');
    expect(formatMicroUsd(10)).toBe('$0.00001');
    expect(formatMicroUsd(250)).toBe('$0.00025');
    expect(formatMicroUsd(1_000)).toBe('$0.0010');
    expect(formatMicroUsd(10_000)).toBe('$0.0100');
    expect(formatMicroUsd(50_000)).toBe('$0.0500');
    expect(formatMicroUsd(5_000_000)).toBe('$5.0000');
  });

  it('reads default budget caps and honours valid env overrides', () => {
    const defaults = getQuotaBudgetConfig();
    expect(defaults.authDailyCapMicroUsd).toBe(50_000);
    expect(defaults.anonDailyCapMicroUsd).toBe(10_000);
    expect(defaults.globalDailyCapMicroUsd).toBe(5_000_000);

    process.env.HEVY_LABS_DAILY_COST_CAP_USD = '0.12';
    process.env.HEVY_LABS_ANON_DAILY_COST_CAP_USD = '0.02';
    process.env.HEVY_LABS_GLOBAL_DAILY_CAP_USD = '2.5';

    const custom = getQuotaBudgetConfig();
    expect(custom.authDailyCapMicroUsd).toBe(120_000);
    expect(custom.anonDailyCapMicroUsd).toBe(20_000);
    expect(custom.globalDailyCapMicroUsd).toBe(2_500_000);
  });
});

describe('resolveQuotaSubject & attachQuotaHeaders', () => {
  it('hashes raw IP and user IDs with SHA-256 (16 hex chars) and never leaks plaintext', () => {
    const rawIp = '203.0.113.42';
    const rawUserId = 'hevy-user-secret-99123';

    const anonReq = makeRequest({ 'x-forwarded-for': `${rawIp}, 10.0.0.1` });
    const anonSubject = resolveQuotaSubject(anonReq);
    expect(anonSubject.tier).toBe('anonymous');
    expect(anonSubject.id).toMatch(/^a_[0-9a-f]{16}$/);
    expect(anonSubject.id).not.toContain(rawIp);

    const sameIpViaRealIp = resolveQuotaSubject(makeRequest({ 'x-real-ip': rawIp }));
    expect(sameIpViaRealIp.id).toBe(anonSubject.id);

    const authSubject = resolveQuotaSubject(anonReq, {
      userId: rawUserId,
      mode: 'oauth',
    });
    expect(authSubject.tier).toBe('authenticated');
    expect(authSubject.id).toMatch(/^u_[0-9a-f]{16}$/);
    expect(authSubject.id).not.toContain(rawUserId);
    expect(authSubject.id).not.toContain(rawIp);

    const demoSubject = resolveQuotaSubject(anonReq, { mode: 'demo' });
    expect(demoSubject.tier).toBe('demo');
    expect(demoSubject.id).toMatch(/^d_[0-9a-f]{16}$/);
  });

  it('attaches quota headers onto an existing NextResponse', () => {
    const response = NextResponse.json({ ok: true });
    const updated = attachQuotaHeaders(response, {
      'X-RateLimit-Limit': '10',
      'X-RateLimit-Remaining': '9',
      'X-Quota-Backend': 'memory',
    });

    expect(updated).toBe(response);
    expect(updated.headers.get('X-RateLimit-Limit')).toBe('10');
    expect(updated.headers.get('X-RateLimit-Remaining')).toBe('9');
    expect(updated.headers.get('X-Quota-Backend')).toBe('memory');
  });
});

describe('enforceApiQuota rate limits & cost caps', () => {
  const FIXED_NOW_MS = Date.UTC(2026, 4, 10, 12, 5, 0); // 12:05:00 UTC (10m left in 15m window)

  it('enforces per-route rate limits with 429, Retry-After, and X-RateLimit-* headers', async () => {
    const req = makeRequest({ 'x-forwarded-for': '198.51.100.10' });
    const anonLimit = QUOTA_POLICIES.osm_overpass_lookup.maxRequestsAnon;
    expect(anonLimit).toBe(6);

    for (let i = 1; i <= anonLimit; i += 1) {
      const result = await enforceApiQuota(req, 'osm_overpass_lookup', {
        mode: 'disconnected',
        nowMs: FIXED_NOW_MS,
      });
      expect(result.allowed).toBe(true);
      if (result.allowed) {
        expect(result.limit).toBe(anonLimit);
        expect(result.remaining).toBe(anonLimit - i);
        expect(result.headers['X-RateLimit-Limit']).toBe(String(anonLimit));
        expect(result.headers['X-RateLimit-Remaining']).toBe(String(anonLimit - i));
        expect(result.headers['X-RateLimit-Reset']).toBe(String(result.resetEpochSec));
        expect(result.headers['X-Quota-Backend']).toBe('memory');
        expect(result.userDailyMicroUsd).toBe(i * 250);
      }
    }

    const blocked = await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'disconnected',
      nowMs: FIXED_NOW_MS,
    });
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.status).toBe(429);
      expect(blocked.reason).toBe('rate_limit');
      expect(blocked.retryAfterSeconds).toBe(600);
      expect(blocked.headers['Retry-After']).toBe('600');
      expect(blocked.headers['X-RateLimit-Limit']).toBe(String(anonLimit));
      expect(blocked.headers['X-RateLimit-Remaining']).toBe('0');
      expect(blocked.response.status).toBe(429);
      expect(blocked.response.headers.get('Retry-After')).toBe('600');
      expect(blocked.response.headers.get('Cache-Control')).toBe('no-store');

      const body = (await blocked.response.json()) as {
        ok: boolean;
        code: string;
        retryAfterSeconds: number;
        cost: { operation: string; userDailyMicroUsd: number };
      };
      expect(body.ok).toBe(false);
      expect(body.code).toBe('rate_limit');
      expect(body.retryAfterSeconds).toBe(600);
      expect(body.cost.operation).toBe('osm_overpass_lookup');
      expect(body.cost.userDailyMicroUsd).toBe(anonLimit * 250);
    }
  });

  it('gives authenticated users higher per-window limits than anonymous or demo visitors', async () => {
    const req = makeRequest({ 'x-forwarded-for': '198.51.100.22' });
    const authLimit = QUOTA_POLICIES.osm_overpass_lookup.maxRequestsAuth;
    const anonLimit = QUOTA_POLICIES.osm_overpass_lookup.maxRequestsAnon;
    expect(authLimit).toBeGreaterThan(anonLimit);

    // Demo visitor hits the anon limit (6)
    for (let i = 0; i < anonLimit; i += 1) {
      const res = await enforceApiQuota(req, 'osm_overpass_lookup', {
        mode: 'demo',
        nowMs: FIXED_NOW_MS,
      });
      expect(res.allowed).toBe(true);
    }
    const demoBlocked = await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'demo',
      nowMs: FIXED_NOW_MS,
    });
    expect(demoBlocked.allowed).toBe(false);

    // Authenticated user on the same IP gets full auth limit (10)
    for (let i = 0; i < authLimit; i += 1) {
      const res = await enforceApiQuota(req, 'osm_overpass_lookup', {
        mode: 'oauth',
        userId: 'user-auth-1',
        nowMs: FIXED_NOW_MS,
      });
      expect(res.allowed).toBe(true);
    }
    const authBlocked = await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'user-auth-1',
      nowMs: FIXED_NOW_MS,
    });
    expect(authBlocked.allowed).toBe(false);
    if (!authBlocked.allowed) {
      expect(authBlocked.reason).toBe('rate_limit');
    }
  });

  it('enforces per-user daily cost cap (user_cost_cap)', async () => {
    // 0.0005 USD = 500 micro-USD => allows two osm_overpass_lookup calls (250 each), blocks 3rd
    process.env.HEVY_LABS_DAILY_COST_CAP_USD = '0.0005';
    const req = makeRequest({ 'x-forwarded-for': '198.51.100.33' });

    const first = await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'cost-capped-user',
      nowMs: FIXED_NOW_MS,
    });
    const second = await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'cost-capped-user',
      nowMs: FIXED_NOW_MS,
    });
    const third = await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'cost-capped-user',
      nowMs: FIXED_NOW_MS,
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    if (!third.allowed) {
      expect(third.status).toBe(429);
      expect(third.reason).toBe('user_cost_cap');
      expect(third.headers['X-User-Cost-Usd']).toBe('0.000500');
      expect(third.headers['X-User-Budget-Remaining-Usd']).toBe('0.000000');
      expect(third.response.status).toBe(429);
      const body = (await third.response.json()) as { code: string };
      expect(body.code).toBe('user_cost_cap');
    }
  });

  it('trips the global daily circuit breaker (global_cost_cap) across distinct users', async () => {
    // Global cap of 500 micro-USD across everyone
    process.env.HEVY_LABS_GLOBAL_DAILY_CAP_USD = '0.0005';

    const userA = makeRequest({ 'x-forwarded-for': '198.51.100.41' });
    const userB = makeRequest({ 'x-forwarded-for': '198.51.100.42' });

    const a1 = await enforceApiQuota(userA, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'user-a',
      nowMs: FIXED_NOW_MS,
    });
    const a2 = await enforceApiQuota(userA, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'user-a',
      nowMs: FIXED_NOW_MS,
    });
    expect(a1.allowed).toBe(true);
    expect(a2.allowed).toBe(true);

    // Brand-new user B with 0 personal spend is stopped by global circuit breaker
    const b1 = await enforceApiQuota(userB, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'user-b',
      nowMs: FIXED_NOW_MS,
    });
    expect(b1.allowed).toBe(false);
    if (!b1.allowed) {
      expect(b1.status).toBe(429);
      expect(b1.reason).toBe('global_cost_cap');
      const body = (await b1.response.json()) as {
        code: string;
        cost: { globalDailyMicroUsd: number; globalDailyCapMicroUsd: number };
      };
      expect(body.code).toBe('global_cost_cap');
      expect(body.cost.globalDailyMicroUsd).toBe(500);
      expect(body.cost.globalDailyCapMicroUsd).toBe(500);
    }
  });
});

describe('getUserQuotaUsageSummary', () => {
  it('returns live per-operation remaining counts, daily spend, backend kind, and public sources', async () => {
    const nowMs = Date.UTC(2026, 4, 10, 14, 2, 0);
    const req = makeRequest({ 'x-forwarded-for': '203.0.113.77' });

    await enforceApiQuota(req, 'hevy_snapshot', {
      mode: 'oauth',
      userId: 'summary-user',
      nowMs,
    });
    await enforceApiQuota(req, 'osm_overpass_lookup', {
      mode: 'oauth',
      userId: 'summary-user',
      nowMs,
    });

    const summary = await getUserQuotaUsageSummary(req, {
      mode: 'oauth',
      userId: 'summary-user',
      nowMs,
    });

    expect(summary.backend).toBe('memory');
    expect(summary.utcDay).toBe('2026-05-10');
    expect(summary.subject.tier).toBe('authenticated');
    expect(summary.userDailyMicroUsd).toBe(300); // 50 + 250
    expect(summary.userDailyCapMicroUsd).toBe(50_000);
    expect(summary.userDailyRemainingMicroUsd).toBe(49_700);
    expect(summary.globalDailyMicroUsd).toBe(300);
    expect(summary.globalDailyCapMicroUsd).toBe(5_000_000);
    expect(summary.publicDataSources).toEqual(PUBLIC_DATA_SOURCES);
    expect(summary.clientZeroCostOperations).toEqual(CLIENT_ZERO_COST_OPERATIONS);

    const snapshotOp = summary.operations.find((o) => o.operation === 'hevy_snapshot');
    const osmOp = summary.operations.find((o) => o.operation === 'osm_overpass_lookup');
    expect(snapshotOp).toBeDefined();
    expect(snapshotOp?.used).toBe(1);
    expect(snapshotOp?.remaining).toBe(QUOTA_POLICIES.hevy_snapshot.maxRequestsAuth - 1);
    expect(osmOp?.used).toBe(1);
    expect(osmOp?.remaining).toBe(QUOTA_POLICIES.osm_overpass_lookup.maxRequestsAuth - 1);
  });
});

describe('QuotaStore implementations (Memory & Upstash REST)', () => {
  it('enforces the 5,000-key memory cap by evicting oldest entries', async () => {
    const store = new MemoryQuotaStore(() => 1_000_000);
    for (let i = 0; i < 5_005; i += 1) {
      await store.incrementBy(`k:${i}`, 1, 600);
    }

    expect(globalThis.__hevyLabsQuotaMemory?.size).toBe(5_000);
    expect(await store.getNumber('k:0')).toBe(0);
    expect(await store.getNumber('k:4')).toBe(0);
    expect(await store.getNumber('k:5')).toBe(1);
    expect(await store.getNumber('k:5004')).toBe(1);
  });

  it('sends Upstash REST pipeline commands for incrementBy and getNumber', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      expect(url).toBe('https://demo-redis.upstash.io/pipeline');
      const headers = new Headers(init?.headers);
      expect(headers.get('Authorization')).toBe('Bearer secret-token');

      const commands = JSON.parse(String(init?.body)) as unknown[][];
      if (commands.length === 3) {
        expect(commands).toEqual([
          ['INCRBY', 'quota:test:key', 250],
          ['EXPIRE', 'quota:test:key', 900, 'NX'],
          ['TTL', 'quota:test:key'],
        ]);
        return new Response(
          JSON.stringify([{ result: 500 }, { result: 1 }, { result: 895 }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      expect(commands).toEqual([['GET', 'quota:test:key']]);
      return new Response(JSON.stringify([{ result: '500' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const upstash = new UpstashRestQuotaStore(
      'https://demo-redis.upstash.io/',
      'secret-token',
      fetchMock,
    );

    expect(upstash.backend).toBe('upstash');
    const inc = await upstash.incrementBy('quota:test:key', 250, 900);
    expect(inc).toEqual({ total: 500, ttlSeconds: 895 });

    const value = await upstash.getNumber('quota:test:key');
    expect(value).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gracefully falls back to MemoryQuotaStore and logs once on Upstash failure', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('simulated network blip');
    });

    const upstash = new UpstashRestQuotaStore(
      'https://unreachable.upstash.io',
      'token',
      failingFetch,
    );

    const first = await upstash.incrementBy('quota:fallback:k', 100, 600);
    const second = await upstash.incrementBy('quota:fallback:k', 150, 600);
    const readBack = await upstash.getNumber('quota:fallback:k');

    expect(first.total).toBe(100);
    expect(second.total).toBe(250);
    expect(readBack).toBe(250);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('detects backend kind from UPSTASH_REDIS_REST_* env vars', () => {
    expect(getQuotaBackendKind()).toBe('memory');
    expect(getQuotaStore().backend).toBe('memory');

    process.env.UPSTASH_REDIS_REST_URL = 'https://live.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'live-token';

    expect(getQuotaBackendKind()).toBe('upstash');
    expect(getQuotaStore().backend).toBe('upstash');
  });
});

describe('osmCache spatial rounding, TTL expiration, and stats', () => {
  it('rounds coordinates to 0.001 deg (~110m) and radius to 50m buckets so nearby queries share results', () => {
    const keyA = buildOsmCacheKey(51.50741, -0.12776, 340);
    const keyB = buildOsmCacheKey(51.50712, -0.12791, 360);
    const keyFar = buildOsmCacheKey(51.512, -0.1278, 350);

    expect(keyA).toBe('osm:51.507:-0.128:350');
    expect(keyB).toBe(keyA);
    expect(keyFar).not.toBe(keyA);

    const t0 = 1_700_000_000_000;
    const payload = { source: 'overpass', elements: [{ id: 101 }] };

    expect(getCachedOsmFootprint(51.50741, -0.12776, 340, t0)).toBeNull();
    setCachedOsmFootprint(51.50741, -0.12776, 340, payload, t0);

    // Nearby query hits the same spatial grid cell
    const hit = getCachedOsmFootprint<typeof payload>(51.50712, -0.12791, 360, t0 + 1_000);
    expect(hit).toEqual(payload);

    expect(getOsmCacheStats(t0 + 1_000)).toEqual({
      hits: 1,
      misses: 1,
      entries: 1,
    });
  });

  it('expires cached OSM footprints after 15 minutes (900,000 ms)', () => {
    const t0 = 1_700_000_000_000;
    setCachedOsmFootprint(40.7128, -74.006, 350, { id: 'nyc-gym' }, t0);

    expect(
      getCachedOsmFootprint(40.7128, -74.006, 350, t0 + OSM_CACHE_TTL_MS - 1),
    ).toEqual({ id: 'nyc-gym' });

    expect(
      getCachedOsmFootprint(40.7128, -74.006, 350, t0 + OSM_CACHE_TTL_MS),
    ).toBeNull();

    expect(getOsmCacheStats(t0 + OSM_CACHE_TTL_MS)).toEqual({
      hits: 1,
      misses: 1,
      entries: 0,
    });
  });

  it('enforces the 250-entry cap by evicting oldest entries', () => {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < OSM_CACHE_MAX_ENTRIES + 5; i += 1) {
      setCachedOsmFootprint(i * 0.01, 0, 350, { idx: i }, t0 + i);
    }

    const stats = getOsmCacheStats(t0 + 1_000);
    expect(stats.entries).toBe(OSM_CACHE_MAX_ENTRIES);
    expect(getCachedOsmFootprint(0, 0, 350, t0 + 1_000)).toBeNull();
    expect(
      getCachedOsmFootprint((OSM_CACHE_MAX_ENTRIES + 4) * 0.01, 0, 350, t0 + 1_000),
    ).toEqual({ idx: OSM_CACHE_MAX_ENTRIES + 4 });
  });
});
