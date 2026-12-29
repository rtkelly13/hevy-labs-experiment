import type { HevyExerciseTemplate, HevyWorkout } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const EPLEY_MAX_REPS = 12;
const GYM_TAG_REGEX = /(?:^|[\s([,;])[@#]gym:([a-z0-9][a-z0-9_-]*)/i;

export interface ExerciseRecentSession {
  workoutId: string;
  workoutTitle: string;
  date: string;
  gymTag: string | null;
  workingSets: number;
  totalSets: number;
  topWeightKg: number;
  bestE1rmKg: number;
  tonnageKg: number;
  topRpe: number | null;
}

export interface ExerciseProgressSummary {
  templateId: string;
  title: string;
  primaryMuscleGroup: string | null;
  totalSets: number;
  totalTonnageKg: number;
  bestWeightKg: number;
  bestE1rmKg: number;
  lastTrainedAt: string | null;
  sessionsCount: number;
  isPlateaued: boolean;
  plateauWeeks: number;
  recentSessions: ExerciseRecentSession[];
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function estimateE1rmKg(
  weightKg: number | null | undefined,
  reps: number | null | undefined,
): number {
  if (
    typeof weightKg !== 'number' ||
    typeof reps !== 'number' ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(reps) ||
    weightKg <= 0 ||
    reps <= 0
  ) {
    return 0;
  }
  if (reps <= 1) {
    return round1(weightKg);
  }
  const cappedReps = Math.min(reps, EPLEY_MAX_REPS);
  return round1(weightKg * (1 + cappedReps / 30));
}

export function parseGymTag(description?: string | null): string | null {
  if (!description) {
    return null;
  }
  const match = GYM_TAG_REGEX.exec(description);
  if (!match?.[1]) {
    return null;
  }
  return match[1].toLowerCase();
}

function detectPlateau(chronologicalSessions: readonly ExerciseRecentSession[]): {
  isPlateaued: boolean;
  plateauWeeks: number;
} {
  const weighted = chronologicalSessions.filter((s) => s.topWeightKg > 0 && s.bestE1rmKg > 0);
  if (weighted.length < 3) {
    return { isPlateaued: false, plateauWeeks: 0 };
  }

  const latest = weighted[weighted.length - 1];
  let stagnantStart = weighted.length - 1;

  // Walk backwards while the latest session has not clearly broken past an earlier session's
  // top weight (> +0.5 kg) or estimated 1RM (> +2%).
  for (let i = weighted.length - 2; i >= 0; i--) {
    const earlier = weighted[i];
    const beatWeight = latest.topWeightKg > earlier.topWeightKg + 0.5;
    const beatE1rm = latest.bestE1rmKg > earlier.bestE1rmKg * 1.02;
    if (beatWeight && beatE1rm) {
      break;
    }
    stagnantStart = i;
  }

  const stagnantCount = weighted.length - stagnantStart;
  if (stagnantCount < 3) {
    return { isPlateaued: false, plateauWeeks: 0 };
  }

  const earliestMs = Date.parse(weighted[stagnantStart].date);
  const latestMs = Date.parse(latest.date);
  if (!Number.isFinite(earliestMs) || !Number.isFinite(latestMs)) {
    return { isPlateaued: false, plateauWeeks: 0 };
  }

  const spanDays = Math.max(0, (latestMs - earliestMs) / DAY_MS);
  if (spanDays < 12) {
    return { isPlateaued: false, plateauWeeks: 0 };
  }

  const plateauWeeks = Math.max(2, Math.floor(spanDays / 7) + 1);
  return { isPlateaued: true, plateauWeeks };
}

export function computeExerciseProgress(
  templateId: string,
  workouts: readonly HevyWorkout[],
  templates: readonly HevyExerciseTemplate[] = [],
): ExerciseProgressSummary {
  const template = templates.find((t) => t.id === templateId);
  let resolvedTitle = template?.title ?? '';
  const primaryMuscleGroup = template?.primary_muscle_group ?? null;

  let totalSets = 0;
  let totalTonnageKg = 0;
  let bestWeightKg = 0;
  let bestE1rmKg = 0;

  const sessions: ExerciseRecentSession[] = [];

  for (const workout of workouts) {
    const matchingExercises = workout.exercises.filter(
      (ex) => ex.exercise_template_id === templateId,
    );
    if (matchingExercises.length === 0) {
      continue;
    }

    if (!resolvedTitle) {
      resolvedTitle = matchingExercises[0].title;
    }

    let sessionTotalSets = 0;
    let sessionWorkingSets = 0;
    let sessionTopWeightKg = 0;
    let sessionBestE1rmKg = 0;
    let sessionTonnageKg = 0;
    let sessionTopRpe: number | null = null;

    for (const exercise of matchingExercises) {
      for (const set of exercise.sets) {
        sessionTotalSets += 1;
        totalSets += 1;

        if (set.type === 'warmup') {
          continue;
        }

        sessionWorkingSets += 1;
        const weight = set.weight_kg ?? 0;
        const reps = set.reps ?? 0;
        const e1rm = estimateE1rmKg(weight, reps);

        if (weight > sessionTopWeightKg) {
          sessionTopWeightKg = weight;
        }
        if (weight > bestWeightKg) {
          bestWeightKg = weight;
        }
        if (e1rm > sessionBestE1rmKg) {
          sessionBestE1rmKg = e1rm;
        }
        if (e1rm > bestE1rmKg) {
          bestE1rmKg = e1rm;
        }
        if (weight > 0 && reps > 0) {
          sessionTonnageKg += weight * reps;
        }
        if (typeof set.rpe === 'number' && Number.isFinite(set.rpe)) {
          sessionTopRpe = sessionTopRpe === null ? set.rpe : Math.max(sessionTopRpe, set.rpe);
        }
      }
    }

    const roundedSessionTonnage = Math.round(sessionTonnageKg);
    totalTonnageKg += roundedSessionTonnage;

    sessions.push({
      workoutId: workout.id,
      workoutTitle: workout.title,
      date: workout.start_time,
      gymTag: parseGymTag(workout.description),
      workingSets: sessionWorkingSets,
      totalSets: sessionTotalSets,
      topWeightKg: round1(sessionTopWeightKg),
      bestE1rmKg: round1(sessionBestE1rmKg),
      tonnageKg: roundedSessionTonnage,
      topRpe: sessionTopRpe,
    });
  }

  const chronological = [...sessions].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const { isPlateaued, plateauWeeks } = detectPlateau(chronological);
  const recentSessions = [...chronological].reverse();

  return {
    templateId,
    title: resolvedTitle || templateId,
    primaryMuscleGroup,
    totalSets,
    totalTonnageKg: Math.round(totalTonnageKg),
    bestWeightKg: round1(bestWeightKg),
    bestE1rmKg: round1(bestE1rmKg),
    lastTrainedAt: recentSessions[0]?.date ?? null,
    sessionsCount: recentSessions.length,
    isPlateaued,
    plateauWeeks,
    recentSessions,
  };
}
