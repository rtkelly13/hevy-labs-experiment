import { NextResponse } from 'next/server';
import { writeOAuthSession } from '@/lib/auth/session';
import { HevyApiError } from '@/lib/hevy/client';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { computeExerciseProgress } from '@/lib/hevy/exercise-stats';
import { getHevyContext } from '@/lib/hevy/server';
import type { HevyExerciseHistoryEntry, HevyWorkout } from '@/lib/hevy/types';
import { attachQuotaHeaders, enforceApiQuota } from '@/lib/quota/guard';

function extractHistoryFromWorkouts(
  templateId: string,
  workouts: readonly HevyWorkout[],
): HevyExerciseHistoryEntry[] {
  const entries: HevyExerciseHistoryEntry[] = [];
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (exercise.exercise_template_id !== templateId) {
        continue;
      }
      for (const set of exercise.sets) {
        entries.push({
          workout_id: workout.id,
          workout_title: workout.title,
          workout_start_time: workout.start_time,
          workout_end_time: workout.end_time,
          exercise_template_id: templateId,
          weight_kg: set.weight_kg,
          reps: set.reps,
          distance_meters: set.distance_meters,
          duration_seconds: set.duration_seconds,
          rpe: set.rpe,
          set_type: set.type,
        });
      }
    }
  }
  return entries.sort(
    (a, b) => Date.parse(b.workout_start_time) - Date.parse(a.workout_start_time),
  );
}

function groupHistoryIntoWorkouts(
  templateId: string,
  history: readonly HevyExerciseHistoryEntry[],
): HevyWorkout[] {
  const byWorkoutId = new Map<string, HevyWorkout>();

  for (const entry of history) {
    let workout = byWorkoutId.get(entry.workout_id);
    if (!workout) {
      workout = {
        id: entry.workout_id,
        title: entry.workout_title,
        start_time: entry.workout_start_time,
        end_time: entry.workout_end_time,
        exercises: [
          {
            index: 0,
            title: templateId,
            exercise_template_id: templateId,
            sets: [],
          },
        ],
      };
      byWorkoutId.set(entry.workout_id, workout);
    }

    const exercise = workout.exercises[0];
    exercise.sets.push({
      index: exercise.sets.length,
      type: entry.set_type,
      weight_kg: entry.weight_kg,
      reps: entry.reps,
      distance_meters: entry.distance_meters,
      duration_seconds: entry.duration_seconds,
      rpe: entry.rpe,
    });
  }

  return Array.from(byWorkoutId.values());
}

export async function GET(
  request: Request,
  routeContext: { params: Promise<{ templateId: string }> },
) {
  const { templateId: rawTemplateId } = await routeContext.params;
  const templateId = rawTemplateId.trim();
  if (!templateId) {
    return NextResponse.json(
      { ok: false, error: 'Exercise templateId parameter is required.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const context = await getHevyContext();
  if (context.refreshedSession) {
    await writeOAuthSession(context.refreshedSession);
  }

  const quota = await enforceApiQuota(request, 'hevy_exercise_history', {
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
    const snapshot = buildDemoSnapshot();
    const progress = computeExerciseProgress(
      templateId,
      snapshot.workouts,
      snapshot.exerciseTemplates,
    );
    const history = extractHistoryFromWorkouts(templateId, snapshot.workouts);
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: 'demo',
          progress,
          history,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }

  try {
    const history = await context.client.getExerciseHistory(templateId);
    const groupedWorkouts = groupHistoryIntoWorkouts(templateId, history);
    const progress = computeExerciseProgress(templateId, groupedWorkouts, []);
    return attachQuotaHeaders(
      NextResponse.json(
        {
          ok: true,
          mode: context.mode,
          progress,
          history,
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
    const message =
      err instanceof Error ? err.message : 'Failed to load exercise history from Hevy.';
    return attachQuotaHeaders(
      NextResponse.json(
        { ok: false, error: message },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      ),
      quota.headers,
    );
  }
}
