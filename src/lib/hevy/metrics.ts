import type { HevyRoutine, HevyWorkout, LabSnapshotSummary } from './types';

export function workoutDurationMinutes(workout: HevyWorkout): number {
  const start = Date.parse(workout.start_time);
  const end = Date.parse(workout.end_time);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  return Math.round((end - start) / 60_000);
}

export function workoutTonnageKg(workout: HevyWorkout): number {
  let total = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (set.type === 'warmup') {
        continue;
      }
      const weight = set.weight_kg ?? 0;
      const reps = set.reps ?? 0;
      if (weight > 0 && reps > 0) {
        total += weight * reps;
      }
    }
  }
  return Math.round(total);
}

export function summarizeSnapshot(params: {
  workoutCount: number;
  workouts: HevyWorkout[];
  routines: HevyRoutine[];
}): LabSnapshotSummary {
  const { workoutCount, workouts, routines } = params;
  let totalSets = 0;
  let workingSets = 0;
  let totalTonnageKg = 0;
  let totalDurationMinutes = 0;
  const exerciseIds = new Set<string>();

  for (const workout of workouts) {
    totalDurationMinutes += workoutDurationMinutes(workout);
    totalTonnageKg += workoutTonnageKg(workout);
    for (const exercise of workout.exercises) {
      exerciseIds.add(exercise.exercise_template_id || exercise.title);
      for (const set of exercise.sets) {
        totalSets += 1;
        if (set.type !== 'warmup') {
          workingSets += 1;
        }
      }
    }
  }

  const sortedByStart = [...workouts].sort(
    (a, b) => Date.parse(b.start_time) - Date.parse(a.start_time),
  );

  return {
    totalWorkouts: Math.max(workoutCount, workouts.length),
    loadedWorkouts: workouts.length,
    totalRoutines: routines.length,
    totalSets,
    workingSets,
    totalTonnageKg: Math.round(totalTonnageKg),
    averageDurationMinutes:
      workouts.length > 0 ? Math.round(totalDurationMinutes / workouts.length) : 0,
    uniqueExercises: exerciseIds.size,
    latestWorkoutAt: sortedByStart[0]?.start_time ?? null,
  };
}
