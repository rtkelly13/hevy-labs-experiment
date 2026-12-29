import { NextResponse } from 'next/server';
import { writeOAuthSession } from '@/lib/auth/session';
import { HevyApiError } from '@/lib/hevy/client';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { getHevyContext } from '@/lib/hevy/server';
import type { CreateRoutineInput, HevyRoutine, HevySetType } from '@/lib/hevy/types';
import { attachQuotaHeaders, enforceApiQuota } from '@/lib/quota/guard';

const VALID_SET_TYPES = new Set<HevySetType>(['warmup', 'normal', 'failure', 'dropset']);

function isFiniteOrNil(value: unknown): value is number | null | undefined {
  return value === undefined || value === null || (typeof value === 'number' && Number.isFinite(value));
}

function validateRoutineInput(raw: unknown): { ok: true; data: CreateRoutineInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const candidate =
    'routine' in raw && raw.routine && typeof raw.routine === 'object'
      ? (raw as { routine: Record<string, unknown> }).routine
      : (raw as Record<string, unknown>);

  if (typeof candidate.title !== 'string' || candidate.title.trim().length === 0) {
    return { ok: false, error: 'Routine title is required and must be a non-empty string.' };
  }

  if (!isFiniteOrNil(candidate.folder_id)) {
    return { ok: false, error: 'folder_id must be a number or null.' };
  }

  if (candidate.notes !== undefined && candidate.notes !== null && typeof candidate.notes !== 'string') {
    return { ok: false, error: 'notes must be a string or null.' };
  }

  if (!Array.isArray(candidate.exercises) || candidate.exercises.length === 0) {
    return { ok: false, error: 'Routine must include at least one exercise.' };
  }

  const exercises: CreateRoutineInput['exercises'] = [];
  for (let i = 0; i < candidate.exercises.length; i++) {
    const ex = candidate.exercises[i];
    if (!ex || typeof ex !== 'object') {
      return { ok: false, error: `Exercise at index ${i} must be an object.` };
    }
    const exObj = ex as Record<string, unknown>;
    if (typeof exObj.exercise_template_id !== 'string' || exObj.exercise_template_id.trim().length === 0) {
      return { ok: false, error: `Exercise at index ${i} requires a non-empty exercise_template_id.` };
    }
    if (!isFiniteOrNil(exObj.superset_id) || !isFiniteOrNil(exObj.rest_seconds)) {
      return { ok: false, error: `Exercise at index ${i} has invalid superset_id or rest_seconds.` };
    }
    if (exObj.notes !== undefined && exObj.notes !== null && typeof exObj.notes !== 'string') {
      return { ok: false, error: `Exercise at index ${i} notes must be a string or null.` };
    }
    if (!Array.isArray(exObj.sets) || exObj.sets.length === 0) {
      return { ok: false, error: `Exercise at index ${i} must include at least one set.` };
    }

    const sets: CreateRoutineInput['exercises'][number]['sets'] = [];
    for (let s = 0; s < exObj.sets.length; s++) {
      const rawSet = exObj.sets[s];
      if (!rawSet || typeof rawSet !== 'object') {
        return { ok: false, error: `Set ${s} on exercise ${i} must be an object.` };
      }
      const setObj = rawSet as Record<string, unknown>;
      const setType = setObj.type;
      if (typeof setType !== 'string' || !VALID_SET_TYPES.has(setType as HevySetType)) {
        return {
          ok: false,
          error: `Set ${s} on exercise ${i} must have type warmup, normal, failure, or dropset.`,
        };
      }
      if (
        !isFiniteOrNil(setObj.weight_kg) ||
        !isFiniteOrNil(setObj.reps) ||
        !isFiniteOrNil(setObj.distance_meters) ||
        !isFiniteOrNil(setObj.duration_seconds) ||
        !isFiniteOrNil(setObj.rpe)
      ) {
        return { ok: false, error: `Set ${s} on exercise ${i} has invalid numeric fields.` };
      }

      sets.push({
        type: setType as HevySetType,
        weight_kg: setObj.weight_kg ?? null,
        reps: setObj.reps ?? null,
        distance_meters: setObj.distance_meters ?? null,
        duration_seconds: setObj.duration_seconds ?? null,
        rpe: setObj.rpe ?? null,
      });
    }

    exercises.push({
      exercise_template_id: exObj.exercise_template_id.trim(),
      superset_id: exObj.superset_id ?? null,
      rest_seconds: exObj.rest_seconds ?? null,
      notes: exObj.notes ?? null,
      sets,
    });
  }

  return {
    ok: true,
    data: {
      title: candidate.title.trim(),
      folder_id: candidate.folder_id ?? null,
      notes: candidate.notes ?? null,
      exercises,
    },
  };
}

function buildSimulatedUpdatedRoutine(id: string, input: CreateRoutineInput): HevyRoutine {
  const nowIso = new Date().toISOString();
  const templateTitles = new Map(
    buildDemoSnapshot().exerciseTemplates.map((t) => [t.id, t.title]),
  );

  return {
    id,
    title: input.title,
    folder_id: input.folder_id ?? null,
    notes: input.notes ?? null,
    updated_at: nowIso,
    exercises: input.exercises.map((exercise, index) => ({
      index,
      title: templateTitles.get(exercise.exercise_template_id) ?? exercise.exercise_template_id,
      exercise_template_id: exercise.exercise_template_id,
      superset_id: exercise.superset_id ?? null,
      rest_seconds: exercise.rest_seconds ?? null,
      notes: exercise.notes ?? null,
      sets: exercise.sets.map((set, setIndex) => ({
        index: setIndex,
        type: set.type,
        weight_kg: set.weight_kg ?? null,
        reps: set.reps ?? null,
        distance_meters: set.distance_meters ?? null,
        duration_seconds: set.duration_seconds ?? null,
        rpe: set.rpe ?? null,
      })),
    })),
  };
}

export async function PUT(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const routineId = id.trim();
  if (!routineId) {
    return NextResponse.json(
      { ok: false, error: 'Routine id parameter is required.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const parsed = validateRoutineInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const context = await getHevyContext();
  if (context.refreshedSession) {
    await writeOAuthSession(context.refreshedSession);
  }

  const quota = await enforceApiQuota(request, 'hevy_routine_write', {
    mode: context.mode,
    userId: context.session?.userId,
  });
  if (!quota.allowed) {
    return quota.response;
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
    const routine = buildSimulatedUpdatedRoutine(routineId, parsed.data);
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: 'demo',
          persistedToHevy: false,
          simulated: true,
          routine,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  try {
    const routine = await context.client.updateRoutine(routineId, parsed.data);
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: context.mode,
          persistedToHevy: true,
          routine,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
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
    const message = err instanceof Error ? err.message : 'Failed to update routine in Hevy.';
    return attachQuotaHeaders(
      NextResponse.json(
        { ok: false, error: message },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }
}
