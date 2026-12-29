import { summarizeSnapshot } from './metrics';
import type {
  HevyBodyMeasurement,
  HevyExerciseTemplate,
  HevyRoutine,
  HevySet,
  HevyWorkout,
  LabSnapshot,
} from './types';

const DEMO_TEMPLATES: HevyExerciseTemplate[] = [
  {
    id: 'tpl-bench-barbell',
    title: 'Bench Press (Barbell)',
    type: 'weight_reps',
    primary_muscle_group: 'chest',
    secondary_muscle_groups: ['triceps', 'shoulders'],
    equipment: 'barbell',
    is_custom: false,
  },
  {
    id: 'tpl-incline-db',
    title: 'Incline Bench Press (Dumbbell)',
    type: 'weight_reps',
    primary_muscle_group: 'chest',
    secondary_muscle_groups: ['shoulders', 'triceps'],
    equipment: 'dumbbell',
    is_custom: false,
  },
  {
    id: 'tpl-row-cable',
    title: 'Seated Cable Row',
    type: 'weight_reps',
    primary_muscle_group: 'upper_back',
    secondary_muscle_groups: ['lats', 'biceps'],
    equipment: 'machine',
    is_custom: false,
  },
  {
    id: 'tpl-pullup',
    title: 'Pull Up',
    type: 'bodyweight_reps',
    primary_muscle_group: 'lats',
    secondary_muscle_groups: ['upper_back', 'biceps'],
    equipment: 'none',
    is_custom: false,
  },
  {
    id: 'tpl-squat-barbell',
    title: 'Squat (Barbell)',
    type: 'weight_reps',
    primary_muscle_group: 'quadriceps',
    secondary_muscle_groups: ['glutes', 'hamstrings'],
    equipment: 'barbell',
    is_custom: false,
  },
  {
    id: 'tpl-rdl-barbell',
    title: 'Romanian Deadlift (Barbell)',
    type: 'weight_reps',
    primary_muscle_group: 'hamstrings',
    secondary_muscle_groups: ['glutes', 'lower_back'],
    equipment: 'barbell',
    is_custom: false,
  },
  {
    id: 'tpl-split-squat',
    title: 'Bulgarian Split Squat (Dumbbell)',
    type: 'weight_reps',
    primary_muscle_group: 'quadriceps',
    secondary_muscle_groups: ['glutes'],
    equipment: 'dumbbell',
    is_custom: false,
  },
  {
    id: 'tpl-ohp-barbell',
    title: 'Overhead Press (Barbell)',
    type: 'weight_reps',
    primary_muscle_group: 'shoulders',
    secondary_muscle_groups: ['triceps'],
    equipment: 'barbell',
    is_custom: false,
  },
  {
    id: 'tpl-kb-swing',
    title: 'Kettlebell Swing',
    type: 'weight_reps',
    primary_muscle_group: 'glutes',
    secondary_muscle_groups: ['hamstrings', 'lower_back'],
    equipment: 'kettlebell',
    is_custom: false,
  },
  {
    id: 'tpl-kb-goblet',
    title: 'Goblet Squat (Kettlebell)',
    type: 'weight_reps',
    primary_muscle_group: 'quadriceps',
    secondary_muscle_groups: ['glutes'],
    equipment: 'kettlebell',
    is_custom: false,
  },
  {
    id: 'tpl-lat-raise',
    title: 'Lateral Raise (Dumbbell)',
    type: 'weight_reps',
    primary_muscle_group: 'shoulders',
    secondary_muscle_groups: [],
    equipment: 'dumbbell',
    is_custom: false,
  },
  {
    id: 'tpl-ab-wheel',
    title: 'Ab Wheel Rollout',
    type: 'bodyweight_reps',
    primary_muscle_group: 'abdominals',
    secondary_muscle_groups: ['shoulders'],
    equipment: 'other',
    is_custom: false,
  },
];

function makeSets(
  weightKg: number | null,
  reps: number[],
  rpes: number[],
  includeWarmup = false,
): HevySet[] {
  const sets: HevySet[] = [];
  let index = 0;
  if (includeWarmup && weightKg && weightKg >= 40) {
    sets.push({
      index: index++,
      type: 'warmup',
      weight_kg: Math.round((weightKg * 0.55) / 2.5) * 2.5,
      reps: 8,
      distance_meters: null,
      duration_seconds: null,
      rpe: 5.5,
    });
  }
  for (let i = 0; i < reps.length; i++) {
    sets.push({
      index: index++,
      type: 'normal',
      weight_kg: weightKg,
      reps: reps[i],
      distance_meters: null,
      duration_seconds: null,
      rpe: rpes[i] ?? 8,
    });
  }
  return sets;
}

function buildDemoWorkouts(): HevyWorkout[] {
  const workouts: HevyWorkout[] = [];
  // Anchor strictly on a fixed synthetic reference date so demo output is deterministic.
  const anchorMs = Date.parse('2026-12-28T18:00:00.000Z');
  const dayMs = 24 * 60 * 60 * 1000;

  for (let week = 0; week < 8; week++) {
    const weeksAgo = 7 - week;
    const baseMs = anchorMs - weeksAgo * 7 * dayMs;

    // Session 1: Upper Strength (Bench stalls in weeks 5-7 while RPE creeps up)
    const benchWeight = week < 5 ? 72.5 + week * 2.5 : 82.5;
    const benchRpe = week < 5 ? 7.5 + week * 0.25 : 8.5 + (week - 5) * 0.5;
    const upperStart = new Date(baseMs - 4 * dayMs);
    const upperEnd = new Date(upperStart.getTime() + (52 + (week % 3) * 4) * 60_000);
    workouts.push({
      id: `demo-wk-${week + 1}-upper`,
      title: 'Upper Strength A',
      description:
        week >= 5
          ? 'Bar speed slowed on final bench set; kept weight steady.'
          : 'Clean progression on press and horizontal pull.',
      start_time: upperStart.toISOString(),
      end_time: upperEnd.toISOString(),
      exercises: [
        {
          index: 0,
          title: 'Bench Press (Barbell)',
          exercise_template_id: 'tpl-bench-barbell',
          sets: makeSets(benchWeight, [6, 6, week >= 6 ? 5 : 6], [benchRpe - 0.5, benchRpe, benchRpe], true),
        },
        {
          index: 1,
          title: 'Seated Cable Row',
          exercise_template_id: 'tpl-row-cable',
          sets: makeSets(55 + week * 2.5, [10, 10, 10], [7.5, 8, 8.5]),
        },
        {
          index: 2,
          title: 'Overhead Press (Barbell)',
          exercise_template_id: 'tpl-ohp-barbell',
          sets: makeSets(42.5 + Math.floor(week / 2) * 2.5, [8, 8, 7], [7.5, 8, 8.5]),
        },
        {
          index: 3,
          title: 'Lateral Raise (Dumbbell)',
          exercise_template_id: 'tpl-lat-raise',
          sets: makeSets(10 + (week >= 4 ? 2 : 0), [14, 14, 13], [8, 8.5, 9]),
        },
      ],
    });

    // Session 2: Lower Power (steady linear squat + RDL progression)
    const lowerStart = new Date(baseMs - 2 * dayMs);
    const lowerEnd = new Date(lowerStart.getTime() + (58 + (week % 2) * 5) * 60_000);
    workouts.push({
      id: `demo-wk-${week + 1}-lower`,
      title: 'Lower Power B',
      description: 'Controlled eccentric on squats; strong hinge lockouts.',
      start_time: lowerStart.toISOString(),
      end_time: lowerEnd.toISOString(),
      exercises: [
        {
          index: 0,
          title: 'Squat (Barbell)',
          exercise_template_id: 'tpl-squat-barbell',
          sets: makeSets(90 + week * 2.5, [5, 5, 5], [7.5, 8, 8], true),
        },
        {
          index: 1,
          title: 'Romanian Deadlift (Barbell)',
          exercise_template_id: 'tpl-rdl-barbell',
          sets: makeSets(80 + week * 2.5, [8, 8, 8], [7.5, 8, 8.5], true),
        },
        {
          index: 2,
          title: 'Bulgarian Split Squat (Dumbbell)',
          exercise_template_id: 'tpl-split-squat',
          sets: makeSets(16 + Math.floor(week / 3) * 2, [10, 10, 10], [8, 8.5, 8.5]),
        },
      ],
    });

    // Session 3: Home Kettlebell & Pull Anchor (density progression on fixed 24kg bell)
    const homeStart = new Date(baseMs);
    const homeEnd = new Date(homeStart.getTime() + (38 - Math.min(week, 5)) * 60_000);
    workouts.push({
      id: `demo-wk-${week + 1}-home`,
      title: 'Home Anchor — Kettlebell & Pull',
      description: 'Lunchtime WFH session on fixed 24kg kettlebell + pull-up bar.',
      start_time: homeStart.toISOString(),
      end_time: homeEnd.toISOString(),
      exercises: [
        {
          index: 0,
          title: 'Kettlebell Swing',
          exercise_template_id: 'tpl-kb-swing',
          sets: makeSets(24, [15 + week, 15 + week, 15 + week, 15 + week], [7, 7.5, 8, 8]),
        },
        {
          index: 1,
          title: 'Goblet Squat (Kettlebell)',
          exercise_template_id: 'tpl-kb-goblet',
          sets: makeSets(24, [10 + Math.floor(week / 2), 10 + Math.floor(week / 2), 10 + Math.floor(week / 2)], [7.5, 8, 8.5]),
        },
        {
          index: 2,
          title: 'Pull Up',
          exercise_template_id: 'tpl-pullup',
          sets: makeSets(null, [7 + Math.floor(week / 3), 7 + Math.floor(week / 3), 6 + Math.floor(week / 3)], [8, 8.5, 9]),
        },
        {
          index: 3,
          title: 'Ab Wheel Rollout',
          exercise_template_id: 'tpl-ab-wheel',
          sets: makeSets(null, [10, 10, 10], [7.5, 8, 8.5]),
        },
      ],
    });
  }

  return workouts.sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
}

const DEMO_ROUTINES: HevyRoutine[] = [
  {
    id: 'demo-rtn-upper-a',
    title: 'Upper Strength A',
    notes: 'Primary horizontal press + row focus.',
    exercises: [
      {
        index: 0,
        title: 'Bench Press (Barbell)',
        exercise_template_id: 'tpl-bench-barbell',
        rest_seconds: 150,
        sets: [
          { index: 0, type: 'warmup', weight_kg: 50, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 82.5, reps: 6, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 82.5, reps: 6, distance_meters: null, duration_seconds: null },
          { index: 3, type: 'normal', weight_kg: 82.5, reps: 6, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 1,
        title: 'Seated Cable Row',
        exercise_template_id: 'tpl-row-cable',
        rest_seconds: 120,
        sets: [
          { index: 0, type: 'normal', weight_kg: 72.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 72.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 72.5, reps: 10, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 2,
        title: 'Overhead Press (Barbell)',
        exercise_template_id: 'tpl-ohp-barbell',
        rest_seconds: 120,
        sets: [
          { index: 0, type: 'normal', weight_kg: 50, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 50, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 50, reps: 8, distance_meters: null, duration_seconds: null },
        ],
      },
    ],
  },
  {
    id: 'demo-rtn-lower-b',
    title: 'Lower Power B',
    notes: 'Barbell squat + hip hinge anchor.',
    exercises: [
      {
        index: 0,
        title: 'Squat (Barbell)',
        exercise_template_id: 'tpl-squat-barbell',
        rest_seconds: 180,
        sets: [
          { index: 0, type: 'warmup', weight_kg: 60, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 107.5, reps: 5, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 107.5, reps: 5, distance_meters: null, duration_seconds: null },
          { index: 3, type: 'normal', weight_kg: 107.5, reps: 5, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 1,
        title: 'Romanian Deadlift (Barbell)',
        exercise_template_id: 'tpl-rdl-barbell',
        rest_seconds: 150,
        sets: [
          { index: 0, type: 'normal', weight_kg: 97.5, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 97.5, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 97.5, reps: 8, distance_meters: null, duration_seconds: null },
        ],
      },
    ],
  },
  {
    id: 'demo-rtn-home-kb',
    title: 'Home Anchor — Kettlebell & Pull',
    notes: 'Fixed 24kg kettlebell + pull-up bar density progression.',
    exercises: [
      {
        index: 0,
        title: 'Kettlebell Swing',
        exercise_template_id: 'tpl-kb-swing',
        rest_seconds: 75,
        sets: [
          { index: 0, type: 'normal', weight_kg: 24, reps: 22, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 24, reps: 22, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 24, reps: 22, distance_meters: null, duration_seconds: null },
          { index: 3, type: 'normal', weight_kg: 24, reps: 22, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 1,
        title: 'Goblet Squat (Kettlebell)',
        exercise_template_id: 'tpl-kb-goblet',
        rest_seconds: 90,
        sets: [
          { index: 0, type: 'normal', weight_kg: 24, reps: 13, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 24, reps: 13, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 24, reps: 13, distance_meters: null, duration_seconds: null },
        ],
      },
    ],
  },
];

const DEMO_MEASUREMENTS: HevyBodyMeasurement[] = [
  { id: 'bm-1', date: '2026-11-09', weight_kg: 80.4, body_fat_percentage: 16.4 },
  { id: 'bm-2', date: '2026-11-16', weight_kg: 80.6, body_fat_percentage: 16.2 },
  { id: 'bm-3', date: '2026-11-23', weight_kg: 80.3, body_fat_percentage: 16.1 },
  { id: 'bm-4', date: '2026-11-30', weight_kg: 80.8, body_fat_percentage: 16.0 },
  { id: 'bm-5', date: '2026-12-07', weight_kg: 81.1, body_fat_percentage: 15.9 },
  { id: 'bm-6', date: '2026-12-14', weight_kg: 80.9, body_fat_percentage: 15.8 },
  { id: 'bm-7', date: '2026-12-21', weight_kg: 81.3, body_fat_percentage: 15.7 },
  { id: 'bm-8', date: '2026-12-28', weight_kg: 81.4, body_fat_percentage: 15.6 },
];

export function buildDemoSnapshot(): LabSnapshot {
  const workouts = buildDemoWorkouts();
  const workoutCount = 148;
  return {
    mode: 'demo',
    syncedAt: '2026-12-28T18:45:00.000Z',
    user: {
      id: 'demo-user-001',
      name: 'Sandbox Lifter',
      username: 'sandbox_lifter',
      url: 'https://hevy.com',
    },
    workoutCount,
    workouts,
    routines: DEMO_ROUTINES,
    exerciseTemplates: DEMO_TEMPLATES,
    bodyMeasurements: DEMO_MEASUREMENTS,
    summary: summarizeSnapshot({ workoutCount, workouts, routines: DEMO_ROUTINES }),
    warnings: [],
  };
}
