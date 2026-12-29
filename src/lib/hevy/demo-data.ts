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
    title: 'Incline Dumbbell Press',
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
    id: 'tpl-cable-crossover',
    title: 'Cable Crossover',
    type: 'weight_reps',
    primary_muscle_group: 'chest',
    secondary_muscle_groups: ['shoulders'],
    equipment: 'cable',
    is_custom: false,
  },
  {
    id: 'tpl-lat-pulldown',
    title: 'Lat Pulldown',
    type: 'weight_reps',
    primary_muscle_group: 'lats',
    secondary_muscle_groups: ['upper_back', 'biceps'],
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
    id: 'tpl-leg-press',
    title: 'Leg Press',
    type: 'weight_reps',
    primary_muscle_group: 'quadriceps',
    secondary_muscle_groups: ['glutes', 'hamstrings'],
    equipment: 'machine',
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
    id: 'tpl-preacher-curl',
    title: 'Preacher Curl',
    type: 'weight_reps',
    primary_muscle_group: 'biceps',
    secondary_muscle_groups: ['forearms'],
    equipment: 'dumbbell',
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
  {
    id: 'tpl-concept2-row',
    title: 'Concept2 Rowing Erg',
    type: 'distance_duration',
    primary_muscle_group: 'full_body',
    secondary_muscle_groups: ['upper_back', 'quadriceps'],
    equipment: 'cardio',
    is_custom: false,
  },
  {
    id: 'tpl-treadmill-intervals',
    title: 'Treadmill Intervals',
    type: 'distance_duration',
    primary_muscle_group: 'cardio',
    secondary_muscle_groups: ['calves', 'quadriceps'],
    equipment: 'cardio',
    is_custom: false,
  },
  {
    id: 'tpl-swim-freestyle',
    title: '25m Freestyle Swim',
    type: 'distance_duration',
    primary_muscle_group: 'cardio',
    secondary_muscle_groups: ['lats', 'shoulders'],
    equipment: 'cardio',
    is_custom: false,
  },
  {
    id: 'tpl-assault-bike',
    title: 'Assault Bike',
    type: 'duration',
    primary_muscle_group: 'cardio',
    secondary_muscle_groups: ['quadriceps', 'shoulders'],
    equipment: 'cardio',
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

function makeCardioSets(
  intervals: Array<{ distanceMeters: number | null; durationSeconds: number; rpe: number }>,
): HevySet[] {
  return intervals.map((item, index) => ({
    index,
    type: 'normal',
    weight_kg: null,
    reps: null,
    distance_meters: item.distanceMeters,
    duration_seconds: item.durationSeconds,
    rpe: item.rpe,
  }));
}

interface UpperWeekPlan {
  benchKg: number;
  benchReps: number[];
  benchRpes: number[];
  rowKg: number;
  inclineKg: number;
  ohpKg: number;
  ohpReps: number[];
  ohpRpes: number[];
  curlKg: number;
  latRaiseKg: number;
  durationMin: number;
  note: string;
}

const UPPER_PLANS: Record<number, UpperWeekPlan> = {
  0: {
    benchKg: 85,
    benchReps: [5, 5, 5],
    benchRpes: [7.5, 8, 8],
    rowKg: 62.5,
    inclineKg: 20,
    ohpKg: 47.5,
    ohpReps: [8, 8, 7],
    ohpRpes: [7.5, 8, 8.5],
    curlKg: 20,
    latRaiseKg: 10,
    durationMin: 61,
    note: 'Crisp bar speed on bench; paired bench with cable row across the floor. @gym:preset-foundry-london',
  },
  1: {
    benchKg: 87.5,
    benchReps: [5, 5, 5],
    benchRpes: [8, 8, 8.5],
    rowKg: 65,
    inclineKg: 22.5,
    ohpKg: 50,
    ohpReps: [8, 7, 7],
    ohpRpes: [8, 8.5, 8.5],
    curlKg: 20,
    latRaiseKg: 10,
    durationMin: 64,
    note: 'Moved incline DBs up to 22.5 kg; slight shoulder fatigue late. @gym:preset-foundry-london',
  },
  2: {
    benchKg: 90,
    benchReps: [5, 5, 5],
    benchRpes: [8, 8.5, 9],
    rowKg: 67.5,
    inclineKg: 22.5,
    ohpKg: 50,
    ohpReps: [8, 8, 8],
    ohpRpes: [8, 8.5, 9],
    curlKg: 22.5,
    latRaiseKg: 12.5,
    durationMin: 68,
    note: 'Solid 90 kg triples before flying out for work next week. @gym:preset-foundry-london',
  },
  4: {
    benchKg: 92.5,
    benchReps: [5, 5, 4],
    benchRpes: [8.5, 9, 9.5],
    rowKg: 67.5,
    inclineKg: 22.5,
    ohpKg: 52.5,
    ohpReps: [7, 7, 6],
    ohpRpes: [8.5, 9, 9.5],
    curlKg: 22.5,
    latRaiseKg: 12.5,
    durationMin: 63,
    note: 'First session back after travel week. Bench stalled at 92.5 kg (RPE 9.5 grind on set 3). @gym:preset-foundry-london',
  },
  5: {
    benchKg: 92.5,
    benchReps: [5, 5, 5],
    benchRpes: [8.5, 9, 9.5],
    rowKg: 67.5,
    inclineKg: 22.5,
    ohpKg: 52.5,
    ohpReps: [7, 7, 6],
    ohpRpes: [8.5, 9, 9.5],
    curlKg: 22.5,
    latRaiseKg: 12.5,
    durationMin: 66,
    note: 'Second week pinned at 92.5 kg bench; final rep was a slow RPE 9.5 lockout. @gym:preset-foundry-london',
  },
  6: {
    benchKg: 92.5,
    benchReps: [5, 5, 5],
    benchRpes: [9, 9, 9.5],
    rowKg: 70,
    inclineKg: 22.5,
    ohpKg: 52.5,
    ohpReps: [7, 7, 7],
    ohpRpes: [8.5, 9, 9.5],
    curlKg: 22.5,
    latRaiseKg: 12.5,
    durationMin: 69,
    note: 'Third week stuck on 92.5 kg bench. Added fractional plates to bag for next week. @gym:preset-foundry-london',
  },
  7: {
    benchKg: 95,
    benchReps: [5, 5, 4],
    benchRpes: [8.5, 9, 9.5],
    rowKg: 72.5,
    inclineKg: 25,
    ohpKg: 52.5,
    ohpReps: [7, 7, 6],
    ohpRpes: [9, 9, 9.5],
    curlKg: 22.5,
    latRaiseKg: 12.5,
    durationMin: 66,
    note: 'Breakthrough! Micro-loaded past the 3-week 92.5 kg bench plateau to 95 kg. @gym:preset-foundry-london',
  },
};

interface LowerWeekPlan {
  squatKg: number;
  rdlKg: number;
  legPressKg: number;
  splitSquatKg: number;
  durationMin: number;
  cardioMode: 'row_treadmill' | 'row_swim' | 'bike_swim';
  note: string;
}

const LOWER_PLANS: Record<number, LowerWeekPlan> = {
  0: {
    squatKg: 112.5,
    rdlKg: 92.5,
    legPressKg: 137.5,
    splitSquatKg: 17.5,
    durationMin: 64,
    cardioMode: 'row_treadmill',
    note: 'Steady barbell squats and 2k erg intervals upstairs. @gym:preset-foundry-london',
  },
  1: {
    squatKg: 115,
    rdlKg: 95,
    legPressKg: 140,
    splitSquatKg: 17.5,
    durationMin: 67,
    cardioMode: 'row_swim',
    note: 'Heavy leg press paired with erg finisher, then recovery swim downstairs. @gym:preset-foundry-london',
  },
  2: {
    squatKg: 117.5,
    rdlKg: 97.5,
    legPressKg: 142.5,
    splitSquatKg: 20,
    durationMin: 71,
    cardioMode: 'bike_swim',
    note: 'Hit 142.5 kg on leg press before closing with assault bike and pool laps. @gym:preset-foundry-london',
  },
  4: {
    squatKg: 117.5,
    rdlKg: 97.5,
    legPressKg: 142.5,
    splitSquatKg: 20,
    durationMin: 58,
    cardioMode: 'row_treadmill',
    note: 'Post-travel rust; held 117.5 kg squat and 142.5 kg leg press. @gym:preset-foundry-london',
  },
  5: {
    squatKg: 120,
    rdlKg: 100,
    legPressKg: 142.5,
    splitSquatKg: 22.5,
    durationMin: 73,
    cardioMode: 'row_swim',
    note: 'Strong hinge lockouts and 22.5 kg DB split squats; finished in the 25m lap pool. @gym:preset-foundry-london',
  },
  6: {
    squatKg: 122.5,
    rdlKg: 102.5,
    legPressKg: 145,
    splitSquatKg: 22.5,
    durationMin: 70,
    cardioMode: 'bike_swim',
    note: 'High-effort 122.5 kg squat session; assault bike sprints burned. @gym:preset-foundry-london',
  },
  7: {
    squatKg: 125,
    rdlKg: 105,
    legPressKg: 147.5,
    splitSquatKg: 22.5,
    durationMin: 74,
    cardioMode: 'row_treadmill',
    note: 'Clean 125 kg squat PR; kept eccentric tight and finished with treadmill intervals. @gym:preset-foundry-london',
  },
};

function buildDemoWorkouts(): HevyWorkout[] {
  const workouts: HevyWorkout[] = [];
  // Anchor strictly on a fixed synthetic reference date so demo output is deterministic.
  const anchorMs = Date.parse('2026-12-28T18:00:00.000Z');
  const dayMs = 24 * 60 * 60 * 1000;

  for (let week = 0; week < 8; week++) {
    const weeksAgo = 7 - week;
    const baseMs = anchorMs - weeksAgo * 7 * dayMs;

    // Week 4 (index 3): Missed travel week — only 1 short hotel/home kettlebell session.
    if (week === 3) {
      const travelStart = new Date(baseMs - 2 * dayMs);
      const travelEnd = new Date(travelStart.getTime() + 24 * 60_000);
      workouts.push({
        id: 'demo-wk-4-travel-kb',
        title: 'Travel Week — Short KB & Core',
        description:
          'Missed commercial gym all week on client travel; squeezed in one 24-minute hotel/home kettlebell anchor. @gym:preset-wfh-studio-london',
        start_time: travelStart.toISOString(),
        end_time: travelEnd.toISOString(),
        exercises: [
          {
            index: 0,
            title: 'Kettlebell Swing',
            exercise_template_id: 'tpl-kb-swing',
            sets: makeSets(24, [18, 18, 18], [7.5, 8, 8.5]),
          },
          {
            index: 1,
            title: 'Goblet Squat (Kettlebell)',
            exercise_template_id: 'tpl-kb-goblet',
            superset_id: 1,
            sets: makeSets(24, [12, 12, 12], [7.5, 8, 8.5]),
          },
          {
            index: 2,
            title: 'Ab Wheel Rollout',
            exercise_template_id: 'tpl-ab-wheel',
            superset_id: 1,
            sets: makeSets(null, [12, 12, 10], [8, 8.5, 9]),
          },
        ],
      });
      continue;
    }

    const upperPlan = UPPER_PLANS[week];
    const lowerPlan = LOWER_PLANS[week];

    // On Week 8 (latest week), place Upper Strength A last on anchorMs so the 95 kg
    // breakthrough session is the most recent workout in the demo snapshot.
    const upperOffsetDays = week === 7 ? 0 : 4;
    const lowerOffsetDays = week === 7 ? 4 : 2;
    const homeOffsetDays = week === 7 ? 2 : 0;

    // Session 1: Commercial Club — Upper Strength A (with intentional cross-zone superset_id: 1)
    const upperStart = new Date(baseMs - upperOffsetDays * dayMs);
    const upperEnd = new Date(upperStart.getTime() + upperPlan.durationMin * 60_000);
    workouts.push({
      id: `demo-wk-${week + 1}-upper`,
      title: 'Upper Strength A',
      description: upperPlan.note,
      start_time: upperStart.toISOString(),
      end_time: upperEnd.toISOString(),
      exercises: [
        {
          index: 0,
          title: 'Bench Press (Barbell)',
          exercise_template_id: 'tpl-bench-barbell',
          superset_id: 1,
          sets: makeSets(upperPlan.benchKg, upperPlan.benchReps, upperPlan.benchRpes, true),
        },
        {
          index: 1,
          title: 'Seated Cable Row',
          exercise_template_id: 'tpl-row-cable',
          superset_id: 1,
          sets: makeSets(upperPlan.rowKg, [10, 10, 10], [7.5, 8, 8.5]),
        },
        {
          index: 2,
          title: 'Incline Dumbbell Press',
          exercise_template_id: 'tpl-incline-db',
          superset_id: 2,
          sets: makeSets(upperPlan.inclineKg, [10, 10, 9], [8, 8.5, 9]),
        },
        {
          index: 3,
          title: 'Preacher Curl',
          exercise_template_id: 'tpl-preacher-curl',
          superset_id: 2,
          sets: makeSets(upperPlan.curlKg, [12, 11, 10], [8, 8.5, 9]),
        },
        {
          index: 4,
          title: 'Overhead Press (Barbell)',
          exercise_template_id: 'tpl-ohp-barbell',
          sets: makeSets(upperPlan.ohpKg, upperPlan.ohpReps, upperPlan.ohpRpes, true),
        },
        {
          index: 5,
          title: 'Cable Crossover',
          exercise_template_id: 'tpl-cable-crossover',
          sets: makeSets(22.5, [14, 14, 13], [8, 8.5, 9]),
        },
        {
          index: 6,
          title: 'Lateral Raise (Dumbbell)',
          exercise_template_id: 'tpl-lat-raise',
          sets: makeSets(upperPlan.latRaiseKg, [15, 14, 14], [8, 8.5, 9]),
        },
      ],
    });

    // Session 2: Commercial Club — Lower Power & Multi-Floor Conditioning B
    const lowerStart = new Date(baseMs - lowerOffsetDays * dayMs);
    const lowerEnd = new Date(lowerStart.getTime() + lowerPlan.durationMin * 60_000);
    const conditioningExercises =
      lowerPlan.cardioMode === 'row_treadmill'
        ? [
            {
              index: 4,
              title: 'Concept2 Rowing Erg',
              exercise_template_id: 'tpl-concept2-row',
              superset_id: 1,
              sets: makeCardioSets([
                { distanceMeters: 500, durationSeconds: 108, rpe: 8 },
                { distanceMeters: 500, durationSeconds: 111, rpe: 8.5 },
              ]),
            },
            {
              index: 5,
              title: 'Treadmill Intervals',
              exercise_template_id: 'tpl-treadmill-intervals',
              sets: makeCardioSets([
                { distanceMeters: 800, durationSeconds: 210, rpe: 8 },
                { distanceMeters: 800, durationSeconds: 205, rpe: 8.5 },
              ]),
            },
          ]
        : lowerPlan.cardioMode === 'row_swim'
          ? [
              {
                index: 4,
                title: 'Concept2 Rowing Erg',
                exercise_template_id: 'tpl-concept2-row',
                superset_id: 1,
                sets: makeCardioSets([
                  { distanceMeters: 1000, durationSeconds: 226, rpe: 8 },
                  { distanceMeters: 1000, durationSeconds: 230, rpe: 8.5 },
                ]),
              },
              {
                index: 5,
                title: '25m Freestyle Swim',
                exercise_template_id: 'tpl-swim-freestyle',
                sets: makeCardioSets([
                  { distanceMeters: 200, durationSeconds: 240, rpe: 7 },
                  { distanceMeters: 200, durationSeconds: 245, rpe: 7.5 },
                ]),
              },
            ]
          : [
              {
                index: 4,
                title: 'Assault Bike',
                exercise_template_id: 'tpl-assault-bike',
                superset_id: 1,
                sets: makeCardioSets([
                  { distanceMeters: null, durationSeconds: 180, rpe: 8.5 },
                  { distanceMeters: null, durationSeconds: 180, rpe: 9 },
                ]),
              },
              {
                index: 5,
                title: '25m Freestyle Swim',
                exercise_template_id: 'tpl-swim-freestyle',
                sets: makeCardioSets([
                  { distanceMeters: 250, durationSeconds: 300, rpe: 7 },
                ]),
              },
            ];

    workouts.push({
      id: `demo-wk-${week + 1}-lower`,
      title: 'Lower Power & Conditioning B',
      description: lowerPlan.note,
      start_time: lowerStart.toISOString(),
      end_time: lowerEnd.toISOString(),
      exercises: [
        {
          index: 0,
          title: 'Squat (Barbell)',
          exercise_template_id: 'tpl-squat-barbell',
          sets: makeSets(lowerPlan.squatKg, [5, 5, 5], [7.5, 8, 8.5], true),
        },
        {
          index: 1,
          title: 'Romanian Deadlift (Barbell)',
          exercise_template_id: 'tpl-rdl-barbell',
          sets: makeSets(lowerPlan.rdlKg, [8, 8, 8], [7.5, 8, 8.5], true),
        },
        {
          index: 2,
          title: 'Leg Press',
          exercise_template_id: 'tpl-leg-press',
          superset_id: 1,
          sets: makeSets(lowerPlan.legPressKg, [10, 10, 10], [8, 8.5, 9]),
        },
        {
          index: 3,
          title: 'Bulgarian Split Squat (Dumbbell)',
          exercise_template_id: 'tpl-split-squat',
          sets: makeSets(lowerPlan.splitSquatKg, [10, 10, 9], [8, 8.5, 9]),
        },
        ...conditioningExercises,
      ],
    });

    // Week 7 bonus: Rushed 22-minute express session between meetings (still stuck at 92.5 kg!)
    if (week === 6) {
      const expressStart = new Date(baseMs - 1 * dayMs - 5 * 60 * 60 * 1000);
      const expressEnd = new Date(expressStart.getTime() + 22 * 60_000);
      workouts.push({
        id: 'demo-wk-7-express',
        title: 'Express Lunch Push-Pull (22 min)',
        description:
          'Rushed 22-minute lunchtime session between meetings; supersetted bench and lat pulldown across zones. Still pinned at 92.5 kg. @gym:preset-foundry-london',
        start_time: expressStart.toISOString(),
        end_time: expressEnd.toISOString(),
        exercises: [
          {
            index: 0,
            title: 'Bench Press (Barbell)',
            exercise_template_id: 'tpl-bench-barbell',
            superset_id: 1,
            sets: makeSets(92.5, [5, 4], [9, 9.5], true),
          },
          {
            index: 1,
            title: 'Lat Pulldown',
            exercise_template_id: 'tpl-lat-pulldown',
            superset_id: 1,
            sets: makeSets(67.5, [10, 10, 9], [8, 8.5, 9]),
          },
          {
            index: 2,
            title: 'Cable Crossover',
            exercise_template_id: 'tpl-cable-crossover',
            sets: makeSets(22.5, [12, 12], [8.5, 9]),
          },
        ],
      });
    }

    // Session 3: Home Studio — Kettlebell & Pull Anchor
    const homeStart = new Date(baseMs - homeOffsetDays * dayMs);
    const homeEnd = new Date(homeStart.getTime() + (38 - Math.min(week, 4)) * 60_000);
    workouts.push({
      id: `demo-wk-${week + 1}-home`,
      title: 'Home Anchor — Kettlebell & Pull',
      description:
        'Lunchtime WFH density session on fixed 24 kg kettlebell + doorway pull-up bar. @gym:preset-wfh-studio-london',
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
          sets: makeSets(
            24,
            [10 + Math.floor(week / 2), 10 + Math.floor(week / 2), 10 + Math.floor(week / 2)],
            [7.5, 8, 8.5],
          ),
        },
        {
          index: 2,
          title: 'Pull Up',
          exercise_template_id: 'tpl-pullup',
          superset_id: 1,
          sets: makeSets(
            null,
            [7 + Math.floor(week / 3), 7 + Math.floor(week / 3), 6 + Math.floor(week / 3)],
            [8, 8.5, 9],
          ),
        },
        {
          index: 3,
          title: 'Ab Wheel Rollout',
          exercise_template_id: 'tpl-ab-wheel',
          superset_id: 1,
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
    notes:
      'Primary horizontal press + row focus. Intentional cross-zone superset between Bench Press and Seated Cable Row for Superset Risk Audit. @gym:preset-foundry-london',
    exercises: [
      {
        index: 0,
        title: 'Bench Press (Barbell)',
        exercise_template_id: 'tpl-bench-barbell',
        superset_id: 1,
        rest_seconds: 150,
        sets: [
          { index: 0, type: 'warmup', weight_kg: 52.5, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 95, reps: 5, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 95, reps: 5, distance_meters: null, duration_seconds: null },
          { index: 3, type: 'normal', weight_kg: 95, reps: 5, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 1,
        title: 'Seated Cable Row',
        exercise_template_id: 'tpl-row-cable',
        superset_id: 1,
        rest_seconds: 120,
        sets: [
          { index: 0, type: 'normal', weight_kg: 67.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 67.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 67.5, reps: 10, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 2,
        title: 'Incline Dumbbell Press',
        exercise_template_id: 'tpl-incline-db',
        superset_id: 2,
        rest_seconds: 90,
        sets: [
          { index: 0, type: 'normal', weight_kg: 22.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 22.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 22.5, reps: 10, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 3,
        title: 'Preacher Curl',
        exercise_template_id: 'tpl-preacher-curl',
        superset_id: 2,
        rest_seconds: 75,
        sets: [
          { index: 0, type: 'normal', weight_kg: 22.5, reps: 12, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 22.5, reps: 12, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 22.5, reps: 10, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 4,
        title: 'Overhead Press (Barbell)',
        exercise_template_id: 'tpl-ohp-barbell',
        rest_seconds: 120,
        sets: [
          { index: 0, type: 'normal', weight_kg: 52.5, reps: 7, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 52.5, reps: 7, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 52.5, reps: 7, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 5,
        title: 'Cable Crossover',
        exercise_template_id: 'tpl-cable-crossover',
        rest_seconds: 60,
        sets: [
          { index: 0, type: 'normal', weight_kg: 22.5, reps: 14, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 22.5, reps: 14, distance_meters: null, duration_seconds: null },
        ],
      },
    ],
  },
  {
    id: 'demo-rtn-lower-b',
    title: 'Lower Power & Conditioning B',
    notes: 'Barbell squat, hip hinge, leg press, and erg conditioning finisher. @gym:preset-foundry-london',
    exercises: [
      {
        index: 0,
        title: 'Squat (Barbell)',
        exercise_template_id: 'tpl-squat-barbell',
        rest_seconds: 180,
        sets: [
          { index: 0, type: 'warmup', weight_kg: 67.5, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 125, reps: 5, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 125, reps: 5, distance_meters: null, duration_seconds: null },
          { index: 3, type: 'normal', weight_kg: 125, reps: 5, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 1,
        title: 'Romanian Deadlift (Barbell)',
        exercise_template_id: 'tpl-rdl-barbell',
        rest_seconds: 150,
        sets: [
          { index: 0, type: 'normal', weight_kg: 105, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 105, reps: 8, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 105, reps: 8, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 2,
        title: 'Leg Press',
        exercise_template_id: 'tpl-leg-press',
        superset_id: 1,
        rest_seconds: 120,
        sets: [
          { index: 0, type: 'normal', weight_kg: 142.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: 142.5, reps: 10, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: 142.5, reps: 10, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 3,
        title: 'Concept2 Rowing Erg',
        exercise_template_id: 'tpl-concept2-row',
        superset_id: 1,
        rest_seconds: 90,
        sets: [
          { index: 0, type: 'normal', weight_kg: null, reps: null, distance_meters: 500, duration_seconds: 110 },
          { index: 1, type: 'normal', weight_kg: null, reps: null, distance_meters: 500, duration_seconds: 110 },
        ],
      },
    ],
  },
  {
    id: 'demo-rtn-home-kb',
    title: 'Home Anchor — Kettlebell & Pull',
    notes: 'Fixed 24 kg kettlebell + pull-up bar density progression. @gym:preset-wfh-studio-london',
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
      {
        index: 2,
        title: 'Pull Up',
        exercise_template_id: 'tpl-pullup',
        superset_id: 1,
        rest_seconds: 90,
        sets: [
          { index: 0, type: 'normal', weight_kg: null, reps: 9, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: null, reps: 9, distance_meters: null, duration_seconds: null },
          { index: 2, type: 'normal', weight_kg: null, reps: 8, distance_meters: null, duration_seconds: null },
        ],
      },
      {
        index: 3,
        title: 'Ab Wheel Rollout',
        exercise_template_id: 'tpl-ab-wheel',
        superset_id: 1,
        rest_seconds: 60,
        sets: [
          { index: 0, type: 'normal', weight_kg: null, reps: 12, distance_meters: null, duration_seconds: null },
          { index: 1, type: 'normal', weight_kg: null, reps: 12, distance_meters: null, duration_seconds: null },
        ],
      },
    ],
  },
  {
    id: 'demo-rtn-conditioning',
    title: 'Multi-Floor Conditioning & Swim',
    notes: 'Upper cardio deck erg + treadmill intervals, then lower-level lap pool flush. @gym:preset-foundry-london',
    exercises: [
      {
        index: 0,
        title: 'Concept2 Rowing Erg',
        exercise_template_id: 'tpl-concept2-row',
        rest_seconds: 90,
        sets: [
          { index: 0, type: 'normal', weight_kg: null, reps: null, distance_meters: 1000, duration_seconds: 225 },
          { index: 1, type: 'normal', weight_kg: null, reps: null, distance_meters: 1000, duration_seconds: 228 },
        ],
      },
      {
        index: 1,
        title: 'Treadmill Intervals',
        exercise_template_id: 'tpl-treadmill-intervals',
        rest_seconds: 90,
        sets: [
          { index: 0, type: 'normal', weight_kg: null, reps: null, distance_meters: 800, duration_seconds: 205 },
          { index: 1, type: 'normal', weight_kg: null, reps: null, distance_meters: 800, duration_seconds: 205 },
        ],
      },
      {
        index: 2,
        title: '25m Freestyle Swim',
        exercise_template_id: 'tpl-swim-freestyle',
        rest_seconds: 60,
        sets: [
          { index: 0, type: 'normal', weight_kg: null, reps: null, distance_meters: 250, duration_seconds: 295 },
          { index: 1, type: 'normal', weight_kg: null, reps: null, distance_meters: 250, duration_seconds: 300 },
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
