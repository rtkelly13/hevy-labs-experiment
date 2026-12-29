import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import {
  computeExerciseProgress,
  estimateE1rmKg,
  parseGymTag,
} from '@/lib/hevy/exercise-stats';
import type { HevyServerContext } from '@/lib/hevy/server';
import type { HevyClient } from '@/lib/hevy/client';
import type { OAuthSession } from '@/lib/auth/session';
import { resetOsmCacheForTests } from '@/lib/quota/osmCache';
import { resetMemoryQuotaStoreForTests } from '@/lib/quota/store';

const {
  getHevyContextMock,
  writeOAuthSessionMock,
  isDemoModeEnabledMock,
  readOAuthSessionMock,
} = vi.hoisted(() => ({
  getHevyContextMock: vi.fn<() => Promise<HevyServerContext>>(),
  writeOAuthSessionMock: vi.fn(),
  isDemoModeEnabledMock: vi.fn<() => Promise<boolean>>(),
  readOAuthSessionMock: vi.fn<() => Promise<OAuthSession | null>>(),
}));

vi.mock('@/lib/hevy/server', () => ({
  getHevyContext: getHevyContextMock,
}));

vi.mock('@/lib/auth/session', () => ({
  writeOAuthSession: writeOAuthSessionMock,
  isDemoModeEnabled: isDemoModeEnabledMock,
  readOAuthSession: readOAuthSessionMock,
}));

import { POST as postRoutine } from '@/app/api/hevy/routines/route';
import { PUT as putRoutine } from '@/app/api/hevy/routines/[id]/route';
import { GET as getEvents } from '@/app/api/hevy/events/route';
import { GET as getWebhook, POST as postWebhook } from '@/app/api/hevy/webhook/route';
import { GET as getExerciseHistory } from '@/app/api/hevy/exercise-history/[templateId]/route';
import { GET as getOsmLookup } from '@/app/api/gym/osm-lookup/route';
import { GET as getUsage } from '@/app/api/usage/route';

function clearWebhookBuffer() {
  const g = globalThis as Record<string, unknown>;
  delete g.__hevyLabsWebhookBuffer;
  delete g.__hevyLabsWebhookSeq;
}

const VALID_ROUTINE_BODY = {
  title: 'Foundry Spatial Push',
  notes: 'Generated from Gym World @gym:preset-foundry-london',
  exercises: [
    {
      exercise_template_id: 'tpl-bench-barbell',
      rest_seconds: 150,
      sets: [
        { type: 'warmup', weight_kg: 52.5, reps: 8 },
        { type: 'normal', weight_kg: 95, reps: 5, rpe: 9 },
      ],
    },
  ],
};

describe('exercise-stats helpers', () => {
  it('calculates Epley estimated 1RM capped cleanly at 12 reps', () => {
    expect(estimateE1rmKg(null, 5)).toBe(0);
    expect(estimateE1rmKg(100, 0)).toBe(0);
    expect(estimateE1rmKg(-50, 5)).toBe(0);
    expect(estimateE1rmKg(100, 1)).toBe(100);
    expect(estimateE1rmKg(100, 6)).toBe(120);
    // Capped at 12 reps: 100 * (1 + 12/30) = 140
    expect(estimateE1rmKg(100, 12)).toBe(140);
    expect(estimateE1rmKg(100, 25)).toBe(140);
  });

  it('parses @gym: and #gym: tags from workout descriptions', () => {
    expect(parseGymTag('Heavy upper session @gym:preset-foundry-london today')).toBe(
      'preset-foundry-london',
    );
    expect(parseGymTag('#gym:Preset-WFH-Studio-London quick session')).toBe(
      'preset-wfh-studio-london',
    );
    expect(parseGymTag('No gym tag here')).toBeNull();
    expect(parseGymTag(null)).toBeNull();
  });

  it('detects the 3-week bench plateau before Week 8 and clears it after the 95 kg breakthrough', () => {
    const snapshot = buildDemoSnapshot();

    // Slice out Week 8 to verify the 3-week plateau at 92.5 kg in Weeks 5-7
    const throughWeek7 = snapshot.workouts.filter((w) => !w.id.startsWith('demo-wk-8-'));
    const plateauProgress = computeExerciseProgress(
      'tpl-bench-barbell',
      throughWeek7,
      snapshot.exerciseTemplates,
    );
    expect(plateauProgress.isPlateaued).toBe(true);
    expect(plateauProgress.plateauWeeks).toBeGreaterThanOrEqual(3);
    expect(plateauProgress.bestWeightKg).toBe(92.5);

    // Full 8 weeks includes the 95 kg micro-loaded breakthrough
    const fullProgress = computeExerciseProgress(
      'tpl-bench-barbell',
      snapshot.workouts,
      snapshot.exerciseTemplates,
    );
    expect(fullProgress.isPlateaued).toBe(false);
    expect(fullProgress.plateauWeeks).toBe(0);
    expect(fullProgress.bestWeightKg).toBe(95);
    expect(fullProgress.sessionsCount).toBe(8);
    expect(fullProgress.primaryMuscleGroup).toBe('chest');
    expect(fullProgress.recentSessions[0]?.gymTag).toBe('preset-foundry-london');

    // Overhead Press stays stalled at 52.5 kg across Weeks 5-8
    const ohpProgress = computeExerciseProgress(
      'tpl-ohp-barbell',
      snapshot.workouts,
      snapshot.exerciseTemplates,
    );
    expect(ohpProgress.isPlateaued).toBe(true);
    expect(ohpProgress.plateauWeeks).toBeGreaterThanOrEqual(3);
  });
});

describe('Direct two-way Hevy API routes', () => {
  const originalWebhookSecret = process.env.HEVY_WEBHOOK_SECRET;
  const originalApiKey = process.env.HEVY_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    clearWebhookBuffer();
    resetMemoryQuotaStoreForTests();
    resetOsmCacheForTests();
    isDemoModeEnabledMock.mockResolvedValue(false);
    readOAuthSessionMock.mockResolvedValue(null);
    delete process.env.HEVY_WEBHOOK_SECRET;
    delete process.env.HEVY_API_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalWebhookSecret === undefined) {
      delete process.env.HEVY_WEBHOOK_SECRET;
    } else {
      process.env.HEVY_WEBHOOK_SECRET = originalWebhookSecret;
    }
    if (originalApiKey === undefined) {
      delete process.env.HEVY_API_KEY;
    } else {
      process.env.HEVY_API_KEY = originalApiKey;
    }
  });

  describe('POST /api/hevy/routines', () => {
    it('validates routine payloads and returns 400 on invalid input', async () => {
      const badJsonRes = await postRoutine(
        new Request('http://localhost/api/hevy/routines', { method: 'POST', body: '{bad' }),
      );
      expect(badJsonRes.status).toBe(400);

      const emptyTitleRes = await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...VALID_ROUTINE_BODY, title: '   ' }),
        }),
      );
      expect(emptyTitleRes.status).toBe(400);

      const noExercisesRes = await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Empty', exercises: [] }),
        }),
      );
      expect(noExercisesRes.status).toBe(400);
    });

    it('returns 401 when disconnected', async () => {
      getHevyContextMock.mockResolvedValue({
        mode: 'disconnected',
        client: null,
        session: null,
        refreshedSession: null,
      });

      const res = await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
      );
      expect(res.status).toBe(401);
    });

    it('simulates routine creation cleanly in demo mode', async () => {
      getHevyContextMock.mockResolvedValue({
        mode: 'demo',
        client: null,
        session: null,
        refreshedSession: null,
      });

      const res = await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
      );
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.ok).toBe(true);
      expect(data.mode).toBe('demo');
      expect(data.persistedToHevy).toBe(false);
      expect(data.simulated).toBe(true);
      expect(data.routine.id).toMatch(/^demo-routine-/);
      expect(data.routine.exercises[0].title).toBe('Bench Press (Barbell)');
    });

    it('calls HevyClient.createRoutine in live OAuth mode', async () => {
      const createRoutine = vi.fn().mockResolvedValue({
        id: 'rtn-live-42',
        title: VALID_ROUTINE_BODY.title,
        exercises: [],
      });
      getHevyContextMock.mockResolvedValue({
        mode: 'oauth',
        client: { createRoutine } as unknown as HevyClient,
        session: null,
        refreshedSession: null,
      });

      const res = await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
      );
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.ok).toBe(true);
      expect(data.persistedToHevy).toBe(true);
      expect(data.routine.id).toBe('rtn-live-42');
      expect(createRoutine).toHaveBeenCalledTimes(1);
    });
  });

  describe('PUT /api/hevy/routines/[id]', () => {
    it('simulates routine update in demo mode and updates live in OAuth mode', async () => {
      getHevyContextMock.mockResolvedValue({
        mode: 'demo',
        client: null,
        session: null,
        refreshedSession: null,
      });

      const demoRes = await putRoutine(
        new Request('http://localhost/api/hevy/routines/demo-rtn-upper-a', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
        { params: Promise.resolve({ id: 'demo-rtn-upper-a' }) },
      );
      expect(demoRes.status).toBe(200);
      const demoData = await demoRes.json();
      expect(demoData.ok).toBe(true);
      expect(demoData.simulated).toBe(true);
      expect(demoData.persistedToHevy).toBe(false);
      expect(demoData.routine.id).toBe('demo-rtn-upper-a');

      const updateRoutine = vi.fn().mockResolvedValue({
        id: 'rtn-live-42',
        title: VALID_ROUTINE_BODY.title,
        exercises: [],
      });
      getHevyContextMock.mockResolvedValue({
        mode: 'oauth',
        client: { updateRoutine } as unknown as HevyClient,
        session: null,
        refreshedSession: null,
      });

      const liveRes = await putRoutine(
        new Request('http://localhost/api/hevy/routines/rtn-live-42', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
        { params: Promise.resolve({ id: 'rtn-live-42' }) },
      );
      expect(liveRes.status).toBe(200);
      const liveData = await liveRes.json();
      expect(liveData.persistedToHevy).toBe(true);
      expect(updateRoutine).toHaveBeenCalledWith('rtn-live-42', expect.any(Object));
    });
  });

  describe('POST & GET /api/hevy/webhook', () => {
    it('enforces HEVY_WEBHOOK_SECRET when configured and buffers up to 25 events', async () => {
      process.env.HEVY_WEBHOOK_SECRET = 'top-secret-key';

      const unauthRes = await postWebhook(
        new Request('http://localhost/api/hevy/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workoutId: 'wk-1', type: 'workout.updated' }),
        }),
      );
      expect(unauthRes.status).toBe(401);

      const badSecretRes = await postWebhook(
        new Request('http://localhost/api/hevy/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer wrong-secret',
          },
          body: JSON.stringify({ workoutId: 'wk-1' }),
        }),
      );
      expect(badSecretRes.status).toBe(401);

      // Valid Bearer secret with nested payload shape
      const okRes = await postWebhook(
        new Request('http://localhost/api/hevy/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer top-secret-key',
          },
          body: JSON.stringify({ id: 'evt-1', payload: { workoutId: 'wk-nested' } }),
        }),
      );
      expect(okRes.status).toBe(200);
      const okData = await okRes.json();
      expect(okData.ok).toBe(true);
      expect(okData.received).toBe(true);
      expect(okData.event.workoutId).toBe('wk-nested');

      // Valid x-hevy-webhook-secret header; push 28 total events to verify 25-item cap
      for (let i = 0; i < 27; i++) {
        const res = await postWebhook(
          new Request('http://localhost/api/hevy/webhook', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-hevy-webhook-secret': 'top-secret-key',
            },
            body: JSON.stringify({ workoutId: `wk-ring-${i}`, type: 'workout.updated' }),
          }),
        );
        expect(res.status).toBe(200);
      }

      const listRes = await getWebhook();
      expect(listRes.status).toBe(200);
      const listData = await listRes.json();
      expect(listData.webhookConfigured).toBe(true);
      expect(listData.events).toHaveLength(25);
      expect(listData.events[0].workoutId).toBe('wk-ring-26');
    });

    it('rejects payloads missing workoutId with 400', async () => {
      const res = await postWebhook(
        new Request('http://localhost/api/hevy/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'workout.updated' }),
        }),
      );
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/hevy/events', () => {
    it('supports demo mode, ?simulate=1 pulse events, and merges webhook ring buffer in live mode', async () => {
      getHevyContextMock.mockResolvedValue({
        mode: 'demo',
        client: null,
        session: null,
        refreshedSession: null,
      });

      const demoRes = await getEvents(new Request('http://localhost/api/hevy/events'));
      expect(demoRes.status).toBe(200);
      const demoData = await demoRes.json();
      expect(demoData.ok).toBe(true);
      expect(demoData.mode).toBe('demo');
      expect(demoData.events).toHaveLength(1);
      expect(demoData.events[0].workout.id).toBe('demo-wk-8-upper');

      const simRes = await getEvents(new Request('http://localhost/api/hevy/events?simulate=1'));
      expect(simRes.status).toBe(200);
      const simData = await simRes.json();
      expect(simData.simulated).toBe(true);
      expect(simData.events[0].workout.title).toContain('Just Finished');

      // Seed a webhook event and verify live merge
      await postWebhook(
        new Request('http://localhost/api/hevy/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workoutId: 'wk-webhook-99', type: 'workout.updated' }),
        }),
      );

      const getWorkoutEvents = vi.fn().mockResolvedValue({
        page: 1,
        page_count: 1,
        items: [{ type: 'updated', id: 'wk-api-1' }],
      });
      getHevyContextMock.mockResolvedValue({
        mode: 'oauth',
        client: { getWorkoutEvents } as unknown as HevyClient,
        session: null,
        refreshedSession: null,
      });

      const liveRes = await getEvents(
        new Request('http://localhost/api/hevy/events?since=2026-01-01T00:00:00.000Z'),
      );
      expect(liveRes.status).toBe(200);
      const liveData = await liveRes.json();
      expect(getWorkoutEvents).toHaveBeenCalledWith(1, 10, '2026-01-01T00:00:00.000Z');
      expect(liveData.events.map((e: { id?: string }) => e.id)).toEqual([
        'wk-webhook-99',
        'wk-api-1',
      ]);
    });
  });

  describe('GET /api/hevy/exercise-history/[templateId]', () => {
    it('returns computed exercise progress and raw history in demo mode', async () => {
      getHevyContextMock.mockResolvedValue({
        mode: 'demo',
        client: null,
        session: null,
        refreshedSession: null,
      });

      const res = await getExerciseHistory(
        new Request('http://localhost/api/hevy/exercise-history/tpl-bench-barbell'),
        { params: Promise.resolve({ templateId: 'tpl-bench-barbell' }) },
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.ok).toBe(true);
      expect(data.mode).toBe('demo');
      expect(data.progress.templateId).toBe('tpl-bench-barbell');
      expect(data.progress.bestWeightKg).toBe(95);
      expect(data.history.length).toBeGreaterThan(20);
    });
  });

  describe('Per-user rate limiting, spatial OSM caching, and /api/usage', () => {
    it('attaches quota headers on POST /api/hevy/routines and returns 429 with Retry-After once limit is exceeded', async () => {
      getHevyContextMock.mockResolvedValue({
        mode: 'demo',
        client: null,
        session: null,
        refreshedSession: null,
      });

      for (let i = 0; i < 10; i++) {
        const res = await postRoutine(
          new Request('http://localhost/api/hevy/routines', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-forwarded-for': '203.0.113.10',
            },
            body: JSON.stringify(VALID_ROUTINE_BODY),
          }),
        );
        expect(res.status).toBe(201);
        expect(res.headers.get('X-RateLimit-Limit')).toBe('10');
        expect(res.headers.get('X-RateLimit-Remaining')).toBe(String(9 - i));
        expect(Number(res.headers.get('X-User-Cost-Usd'))).toBeCloseTo((i + 1) * 0.0001, 6);
        expect(res.headers.get('X-User-Budget-Remaining-Usd')).toBeTruthy();
        expect(res.headers.get('X-Quota-Backend')).toBe('memory');
      }

      const blockedRes = await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '203.0.113.10',
          },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
      );
      expect(blockedRes.status).toBe(429);
      expect(blockedRes.headers.get('X-RateLimit-Limit')).toBe('10');
      expect(blockedRes.headers.get('X-RateLimit-Remaining')).toBe('0');
      expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
      const blockedBody = await blockedRes.json();
      expect(blockedBody.ok).toBe(false);
      expect(blockedBody.code).toBe('rate_limit');
    });

    it('caches valid Overpass responses across nearby coordinates (~50m apart) with zero second fetch', async () => {
      const overpassPayload = {
        version: 0.6,
        generator: 'Overpass API',
        elements: [
          {
            type: 'way',
            id: 424242,
            tags: { name: 'Foundry Spatial Gym', leisure: 'fitness_centre' },
            geometry: [
              { lat: 51.5156, lon: -0.0921 },
              { lat: 51.5156, lon: -0.0919 },
              { lat: 51.5158, lon: -0.0919 },
              { lat: 51.5158, lon: -0.0921 },
              { lat: 51.5156, lon: -0.0921 },
            ],
          },
        ],
      };

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify(overpassPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      // First call: (51.5156, -0.0921) -> grid cell (51.516, -0.092, 350) -> cache MISS
      const firstRes = await getOsmLookup(
        new Request(
          'http://localhost/api/gym/osm-lookup?lat=51.5156&lng=-0.0921&radius=350',
          { headers: { 'x-forwarded-for': '198.51.100.7' } },
        ),
      );
      expect(firstRes.status).toBe(200);
      expect(firstRes.headers.get('X-OSM-Cache')).toBe('MISS');
      expect(firstRes.headers.get('X-RateLimit-Limit')).toBe('6');
      expect(firstRes.headers.get('X-User-Cost-Usd')).toBe('0.000250');
      const firstData = await firstRes.json();
      expect(firstData.ok).toBe(true);
      expect(firstData.source).toBe('overpass');
      expect(firstData.cached).toBe(false);
      expect(firstData.elements).toHaveLength(1);
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Second call: ~49m away at (51.5160, -0.0918) in the same 0.001 deg cell -> cache HIT, zero second fetch
      const secondRes = await getOsmLookup(
        new Request(
          'http://localhost/api/gym/osm-lookup?lat=51.5160&lng=-0.0918&radius=350',
          { headers: { 'x-forwarded-for': '198.51.100.7' } },
        ),
      );
      expect(secondRes.status).toBe(200);
      expect(secondRes.headers.get('X-OSM-Cache')).toBe('HIT');
      expect(secondRes.headers.get('X-RateLimit-Limit')).toBe('30');
      expect(secondRes.headers.get('X-User-Cost-Usd')).toBe('0.000260');
      const secondData = await secondRes.json();
      expect(secondData.ok).toBe(true);
      expect(secondData.source).toBe('overpass');
      expect(secondData.cached).toBe(true);
      expect(secondData.elements).toHaveLength(1);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('GET /api/usage returns live per-user cost, rate-limit buckets, OSM cache stats, and publicDataOnly: true', async () => {
      isDemoModeEnabledMock.mockResolvedValue(true);
      getHevyContextMock.mockResolvedValue({
        mode: 'demo',
        client: null,
        session: null,
        refreshedSession: null,
      });

      const overpassPayload = {
        elements: [
          {
            type: 'way',
            id: 9090,
            tags: { name: 'Shoreditch Barbell', leisure: 'fitness_centre' },
            geometry: [
              { lat: 51.5229, lon: -0.0856 },
              { lat: 51.5229, lon: -0.0854 },
              { lat: 51.5231, lon: -0.0854 },
              { lat: 51.5231, lon: -0.0856 },
            ],
          },
        ],
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify(overpassPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const clientHeaders = { 'x-forwarded-for': '192.0.2.55' };

      await postRoutine(
        new Request('http://localhost/api/hevy/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...clientHeaders },
          body: JSON.stringify(VALID_ROUTINE_BODY),
        }),
      );

      await getOsmLookup(
        new Request(
          'http://localhost/api/gym/osm-lookup?lat=51.5229&lng=-0.0856&radius=350',
          { headers: clientHeaders },
        ),
      );
      await getOsmLookup(
        new Request(
          'http://localhost/api/gym/osm-lookup?lat=51.5231&lng=-0.0858&radius=350',
          { headers: clientHeaders },
        ),
      );

      const usageRes = await getUsage(
        new Request('http://localhost/api/usage', { headers: clientHeaders }),
      );
      expect(usageRes.status).toBe(200);
      expect(usageRes.headers.get('Cache-Control')).toBe('no-store');

      const usage = await usageRes.json();
      expect(usage.ok).toBe(true);
      expect(usage.mode).toBe('demo');
      expect(usage.publicDataOnly).toBe(true);
      // 100 (routine write) + 250 (osm miss) + 10 (osm cache hit) = 360 micro-USD
      expect(usage.userDailyMicroUsd).toBe(360);
      expect(usage.globalDailyMicroUsd).toBe(360);
      expect(usage.osmCache).toEqual({ hits: 1, misses: 1, entries: 1 });
      expect(Array.isArray(usage.clientZeroCostOperations)).toBe(true);
      expect(usage.clientZeroCostOperations.length).toBeGreaterThan(0);

      const routineOp = usage.operations.find(
        (op: { operation: string }) => op.operation === 'hevy_routine_write',
      );
      expect(routineOp).toMatchObject({ used: 1, limit: 10, remaining: 9 });

      const osmMissOp = usage.operations.find(
        (op: { operation: string }) => op.operation === 'osm_overpass_lookup',
      );
      expect(osmMissOp).toMatchObject({ used: 1, limit: 6, remaining: 5 });

      const osmHitOp = usage.operations.find(
        (op: { operation: string }) => op.operation === 'osm_overpass_cache_hit',
      );
      expect(osmHitOp).toMatchObject({ used: 1, limit: 30, remaining: 29 });
    });
  });
});
