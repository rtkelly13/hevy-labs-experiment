import { NextResponse } from 'next/server';
import { writeOAuthSession } from '@/lib/auth/session';
import { HevyApiError } from '@/lib/hevy/client';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { workoutDurationMinutes } from '@/lib/hevy/metrics';
import { getHevyContext } from '@/lib/hevy/server';
import type { HevyWorkoutEvent } from '@/lib/hevy/types';
import { attachQuotaHeaders, enforceApiQuota } from '@/lib/quota/guard';

interface BufferedWebhookEvent {
  id: string;
  type: string;
  workoutId: string;
  receivedAt: string;
}

const globalStore = globalThis as typeof globalThis & {
  __hevyLabsWebhookBuffer?: BufferedWebhookEvent[];
};

function readFilteredWebhookEvents(since?: string): BufferedWebhookEvent[] {
  const buffer = globalStore.__hevyLabsWebhookBuffer ?? [];
  if (!since) {
    return [...buffer];
  }
  const sinceMs = Date.parse(since);
  if (!Number.isFinite(sinceMs)) {
    return [...buffer];
  }
  return buffer.filter((ev) => Date.parse(ev.receivedAt) >= sinceMs);
}

function buildSimulatedJustFinishedEvent(): HevyWorkoutEvent {
  const latestDemo = buildDemoSnapshot().workouts[0];
  const durationMin = Math.max(workoutDurationMinutes(latestDemo), 30);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const startIso = new Date(nowMs - durationMin * 60_000).toISOString();
  const simulatedId = `sim-live-${nowMs.toString(36)}`;

  return {
    type: 'updated',
    id: simulatedId,
    workout: {
      ...latestDemo,
      id: simulatedId,
      title: `${latestDemo.title} (Just Finished)`,
      start_time: startIso,
      end_time: nowIso,
      updated_at: nowIso,
    },
  };
}

function mergeWebhookEventsIntoList(
  events: HevyWorkoutEvent[],
  webhookEvents: BufferedWebhookEvent[],
): HevyWorkoutEvent[] {
  const seenWorkoutIds = new Set<string>();
  for (const ev of events) {
    const wid = ev.workout?.id ?? ev.id;
    if (wid) {
      seenWorkoutIds.add(wid);
    }
  }

  const merged = [...events];
  for (const wh of webhookEvents) {
    if (seenWorkoutIds.has(wh.workoutId)) {
      continue;
    }
    seenWorkoutIds.add(wh.workoutId);
    const isDeleted = wh.type.toLowerCase().includes('delete');
    merged.unshift(
      isDeleted
        ? { type: 'deleted', id: wh.workoutId, deleted_at: wh.receivedAt }
        : { type: 'updated', id: wh.workoutId },
    );
  }
  return merged;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const since = url.searchParams.get('since')?.trim() || undefined;
  const simulateParam = url.searchParams.get('simulate')?.trim().toLowerCase();
  const simulate = simulateParam === '1' || simulateParam === 'true';

  const context = await getHevyContext();
  if (context.refreshedSession) {
    await writeOAuthSession(context.refreshedSession);
  }

  const quota = await enforceApiQuota(request, 'hevy_events_poll', {
    mode: context.mode,
    userId: context.session?.userId,
  });
  if (!quota.allowed) {
    return quota.response;
  }

  const webhookEvents = readFilteredWebhookEvents(since);

  if (simulate) {
    const simulatedEvent = buildSimulatedJustFinishedEvent();
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: context.mode === 'disconnected' ? 'demo' : context.mode,
          simulated: true,
          events: [simulatedEvent],
          webhookEvents,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  if (context.mode === 'disconnected') {
    return attachQuotaHeaders(
      NextResponse.json(
        { ok: false, error: 'Not connected. Sign in with Hevy OAuth or enable Demo Mode.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  if (context.mode === 'demo' || !context.client) {
    const latestDemo = buildDemoSnapshot().workouts[0];
    const baseEvents: HevyWorkoutEvent[] = latestDemo
      ? [{ type: 'updated', id: latestDemo.id, workout: latestDemo }]
      : [];
    const events = mergeWebhookEventsIntoList(baseEvents, webhookEvents);
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: 'demo',
          simulated: false,
          events,
          webhookEvents,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  try {
    const result = await context.client.getWorkoutEvents(1, 10, since);
    const events = mergeWebhookEventsIntoList(result.items, webhookEvents);
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: context.mode,
          simulated: false,
          page: result.page,
          pageCount: result.page_count,
          events,
          webhookEvents,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  } catch (err) {
    if (err instanceof HevyApiError) {
      const status = err.status >= 400 && err.status < 500 ? err.status : 502;
      return attachQuotaHeaders(
        NextResponse.json(
          { ok: false, error: err.message, detail: err.responseBody.slice(0, 300) },
          { status, headers: { 'Cache-Control': 'no-store' } },
        ),
        quota.headers,
      );
    }
    const message = err instanceof Error ? err.message : 'Failed to load workout events from Hevy.';
    return attachQuotaHeaders(
      NextResponse.json(
        { ok: false, error: message },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }
}
