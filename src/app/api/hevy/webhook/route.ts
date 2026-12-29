import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

const MAX_BUFFER_SIZE = 25;

interface BufferedWebhookEvent {
  id: string;
  type: string;
  workoutId: string;
  receivedAt: string;
}

const globalStore = globalThis as typeof globalThis & {
  __hevyLabsWebhookBuffer?: BufferedWebhookEvent[];
  __hevyLabsWebhookSeq?: number;
};

function readBuffer(): BufferedWebhookEvent[] {
  if (!globalStore.__hevyLabsWebhookBuffer) {
    globalStore.__hevyLabsWebhookBuffer = [];
  }
  return globalStore.__hevyLabsWebhookBuffer;
}

function constantTimeMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function extractWebhookToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization')?.trim();
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim() || null;
  }
  const customHeader = request.headers.get('x-hevy-webhook-secret')?.trim();
  return customHeader || null;
}

export async function GET() {
  const events = readBuffer();
  return NextResponse.json(
    {
      ok: true,
      webhookConfigured: Boolean(process.env.HEVY_WEBHOOK_SECRET?.trim()),
      maxBufferSize: MAX_BUFFER_SIZE,
      count: events.length,
      events,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request) {
  const configuredSecret = process.env.HEVY_WEBHOOK_SECRET?.trim();
  if (configuredSecret) {
    const provided = extractWebhookToken(request);
    if (!provided || !constantTimeMatch(configuredSecret, provided)) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized webhook request.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON webhook payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: 'Webhook payload must be a JSON object.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const record = body as Record<string, unknown>;
  const nestedPayload =
    record.payload && typeof record.payload === 'object' && !Array.isArray(record.payload)
      ? (record.payload as Record<string, unknown>)
      : null;

  const rawWorkoutId =
    record.workoutId ??
    record.workout_id ??
    nestedPayload?.workoutId ??
    nestedPayload?.workout_id;

  if (typeof rawWorkoutId !== 'string' || rawWorkoutId.trim().length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Webhook payload requires a non-empty workoutId.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const rawType = record.type;
  if (rawType !== undefined && (typeof rawType !== 'string' || rawType.trim().length === 0)) {
    return NextResponse.json(
      { ok: false, error: 'Webhook event type must be a non-empty string when provided.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const seq = (globalStore.__hevyLabsWebhookSeq ?? 0) + 1;
  globalStore.__hevyLabsWebhookSeq = seq;

  const rawId = typeof record.id === 'string' && record.id.trim().length > 0 ? record.id.trim() : null;
  const event: BufferedWebhookEvent = {
    id: rawId ?? `wh-${Date.now().toString(36)}-${seq}`,
    type: typeof rawType === 'string' ? rawType.trim() : 'workout.updated',
    workoutId: rawWorkoutId.trim(),
    receivedAt: new Date().toISOString(),
  };

  const buffer = readBuffer();
  buffer.unshift(event);
  if (buffer.length > MAX_BUFFER_SIZE) {
    buffer.length = MAX_BUFFER_SIZE;
  }

  return NextResponse.json(
    { ok: true, received: true, event },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
