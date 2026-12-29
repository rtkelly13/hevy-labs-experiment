import type {
  CreateRoutineInput,
  HevyExerciseTemplate,
  HevyRoutine,
  HevyRoutineExercise,
  HevyWorkout,
  HevyWorkoutExercise,
} from '@/lib/hevy/types';
import { STATION_BY_KIND } from './catalog';
import {
  findMultiFloorRoute,
  findStationStandTile,
  isTileWalkable,
  type LevelPoint,
} from './pathfinding';
import {
  getAllStations,
  getDefaultLevel,
  type GymLevel,
  type GymSpec,
  type GymStation,
  type StationKind,
} from './schema';

export type CompatibilityMatchKind =
  | 'exact_binding'
  | 'keyword'
  | 'equipment_fallback'
  | 'swap_available'
  | 'missing';

export const COMPATIBILITY_WEIGHTS: Readonly<Record<CompatibilityMatchKind, number>> = {
  exact_binding: 1.0,
  keyword: 0.95,
  equipment_fallback: 0.8,
  swap_available: 0.55,
  missing: 0,
};

export interface ExerciseSwapSuggestion {
  template: HevyExerciseTemplate;
  station: GymStation;
  levelId: string;
  levelCode: string;
  matchKind: Exclude<CompatibilityMatchKind, 'swap_available' | 'missing'>;
  reason: string;
  score: number;
}

export interface ExerciseCompatibilityEntry {
  index: number;
  exerciseTemplateId: string;
  title: string;
  primaryMuscleGroup: string | null;
  matchKind: CompatibilityMatchKind;
  weight: number;
  stationId: string | null;
  stationLabel: string | null;
  levelId: string | null;
  levelCode: string | null;
  swaps: ExerciseSwapSuggestion[];
}

export interface CompatibilityReport {
  gymId: string;
  gymName: string;
  score: number;
  directCoverage: number;
  effectiveCoverage: number;
  directCount: number;
  swapCount: number;
  missingCount: number;
  totalCount: number;
  entries: ExerciseCompatibilityEntry[];
}

export interface GymRankingEntry {
  gym: GymSpec;
  score: number;
  directCoverage: number;
  effectiveCoverage: number;
  matchedCount: number;
  swappedCount: number;
  missingCount: number;
  totalExercises: number;
  workoutScores: Array<{ workoutId: string; workoutTitle: string; score: number }>;
}

export interface AdaptedTravelSwap {
  index: number;
  originalTemplateId: string;
  originalTitle: string;
  swappedTemplateId: string;
  swappedTitle: string;
  stationLabel: string;
  levelCode: string;
  reason: string;
}

export interface AdaptedTravelRoutineResult {
  gymId: string;
  gymName: string;
  originalMeters: number;
  adaptedMeters: number;
  savedMeters: number;
  originalFloorTransitions: number;
  adaptedFloorTransitions: number;
  swaps: AdaptedTravelSwap[];
  unmatchedExercises: Array<{ index: number; templateId: string; title: string }>;
  compatibility: CompatibilityReport;
  createInput: CreateRoutineInput;
}

export type CongestionDayKind = 'weekday' | 'weekend';
export type CongestionLevel = 'quiet' | 'moderate' | 'busy' | 'peak';

export interface StationCongestionEstimate {
  stationId: string;
  kind: StationKind;
  label: string;
  levelId: string;
  levelCode: string;
  occupancy: number;
  estimatedWaitMinutes: number;
  inWorkout: boolean;
}

export interface GymCongestionEstimate {
  gymId: string;
  dayKind: CongestionDayKind;
  hour: number;
  overallLoad: number;
  congestionLevel: CongestionLevel;
  estimatedWaitMinutes: number;
  byStationId: Record<string, StationCongestionEstimate>;
  bottleneckStations: StationCongestionEstimate[];
}

export interface TrainingWindowRecommendation {
  dayKind: CongestionDayKind;
  hour: number;
  windowLabel: string;
  overallLoad: number;
  congestionLevel: CongestionLevel;
  estimatedWaitMinutes: number;
  reason: string;
}

type ExerciseLike = Pick<
  HevyWorkoutExercise | HevyRoutineExercise,
  'index' | 'title' | 'exercise_template_id' | 'superset_id'
>;

interface DirectStationMatch {
  station: GymStation;
  level: GymLevel;
  matchKind: Exclude<CompatibilityMatchKind, 'swap_available' | 'missing'>;
}

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function formatStationLocation(level: GymLevel, station: GymStation): string {
  const label = station.label ?? STATION_BY_KIND[station.kind].name;
  return `${level.code} · ${label}`;
}

function matchExerciseWithTier(
  exercise: { exercise_template_id: string; title: string },
  allEntries: ReadonlyArray<{ level: GymLevel; station: GymStation }>,
  templatesById: ReadonlyMap<string, HevyExerciseTemplate>,
): DirectStationMatch | null {
  const equipmentEntries = allEntries.filter((entry) => STATION_BY_KIND[entry.station.kind].isEquipment);
  if (equipmentEntries.length === 0) return null;

  const templateId = exercise.exercise_template_id;
  const titleLower = normalize(exercise.title);
  const template = templatesById.get(templateId);
  const equipmentLower = normalize(template?.equipment);

  // Tier 1: Explicit templateId binding
  for (const entry of equipmentEntries) {
    if (entry.station.hevyBinding?.templateIds?.includes(templateId)) {
      return { station: entry.station, level: entry.level, matchKind: 'exact_binding' };
    }
  }

  // Tier 2: Custom keywords then catalog keywords (longest wins)
  let bestEntry: { level: GymLevel; station: GymStation } | null = null;
  let bestKeywordLen = 0;

  for (const entry of equipmentEntries) {
    const customKeywords = entry.station.hevyBinding?.keywords ?? [];
    for (const kw of customKeywords) {
      const k = normalize(kw);
      if (k && titleLower.includes(k) && k.length + 100 > bestKeywordLen) {
        bestKeywordLen = k.length + 100;
        bestEntry = entry;
      }
    }

    const defaults = STATION_BY_KIND[entry.station.kind].defaultKeywords;
    for (const kw of defaults) {
      const k = normalize(kw);
      if (k && titleLower.includes(k) && k.length > bestKeywordLen) {
        bestKeywordLen = k.length;
        bestEntry = entry;
      }
    }
  }

  if (bestEntry) {
    return { station: bestEntry.station, level: bestEntry.level, matchKind: 'keyword' };
  }

  // Tier 3: Equipment fallback
  const inferredEquipment =
    equipmentLower ||
    (titleLower.includes('kettlebell')
      ? 'kettlebell'
      : titleLower.includes('dumbbell')
        ? 'dumbbell'
        : titleLower.includes('barbell')
          ? 'barbell'
          : titleLower.includes('cable')
            ? 'cable'
            : titleLower.includes('machine')
              ? 'machine'
              : '');

  if (inferredEquipment) {
    for (const entry of equipmentEntries) {
      const customEq = entry.station.hevyBinding?.equipment?.map(normalize) ?? [];
      if (customEq.includes(inferredEquipment)) {
        return { station: entry.station, level: entry.level, matchKind: 'equipment_fallback' };
      }
    }
    for (const entry of equipmentEntries) {
      if (STATION_BY_KIND[entry.station.kind].defaultEquipment.includes(inferredEquipment)) {
        return { station: entry.station, level: entry.level, matchKind: 'equipment_fallback' };
      }
    }
  }

  return null;
}

export function suggestStationSwaps(params: {
  exercise: Pick<ExerciseLike, 'exercise_template_id' | 'title'>;
  gym: GymSpec;
  templates: readonly HevyExerciseTemplate[];
  maxSuggestions?: number;
}): ExerciseSwapSuggestion[] {
  const { exercise, gym, templates, maxSuggestions = 3 } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const allEntries = getAllStations(gym);
  const sourceTemplate = templatesById.get(exercise.exercise_template_id);
  const targetPrimary = normalize(sourceTemplate?.primary_muscle_group);
  const targetSecondary = new Set((sourceTemplate?.secondary_muscle_groups ?? []).map(normalize));
  const targetType = normalize(sourceTemplate?.type);

  const candidates: ExerciseSwapSuggestion[] = [];

  for (const tpl of templates) {
    if (tpl.id === exercise.exercise_template_id) continue;
    const match = matchExerciseWithTier(
      { exercise_template_id: tpl.id, title: tpl.title },
      allEntries,
      templatesById,
    );
    if (!match) continue;

    const candPrimary = normalize(tpl.primary_muscle_group);
    const candSecondary = new Set(tpl.secondary_muscle_groups.map(normalize));

    let muscleScore = 0;
    let reason = '';

    if (targetPrimary && candPrimary === targetPrimary) {
      muscleScore = 100;
      reason = `Matches ${tpl.primary_muscle_group} on ${formatStationLocation(match.level, match.station)}`;
    } else if (targetPrimary && candSecondary.has(targetPrimary)) {
      muscleScore = 62;
      reason = `Secondary ${sourceTemplate?.primary_muscle_group ?? targetPrimary} stimulus on ${formatStationLocation(match.level, match.station)}`;
    } else if (candPrimary && targetSecondary.has(candPrimary)) {
      muscleScore = 48;
      reason = `Covers ${tpl.primary_muscle_group} synergy on ${formatStationLocation(match.level, match.station)}`;
    } else {
      continue;
    }

    const typeBonus = targetType && normalize(tpl.type) === targetType ? 12 : 0;
    const tierBonus = Math.round(COMPATIBILITY_WEIGHTS[match.matchKind] * 10);
    const score = muscleScore + typeBonus + tierBonus;

    candidates.push({
      template: tpl,
      station: match.station,
      levelId: match.level.id,
      levelCode: match.level.code,
      matchKind: match.matchKind,
      reason,
      score,
    });
  }

  return candidates
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.template.title.localeCompare(b.template.title) ||
        a.template.id.localeCompare(b.template.id),
    )
    .slice(0, maxSuggestions);
}

function scoreExerciseListCompatibility(params: {
  gym: GymSpec;
  exercises: readonly ExerciseLike[];
  templates: readonly HevyExerciseTemplate[];
}): CompatibilityReport {
  const { gym, exercises, templates } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const allEntries = getAllStations(gym);

  const entries: ExerciseCompatibilityEntry[] = [];
  let weightSum = 0;
  let directCount = 0;
  let swapCount = 0;
  let missingCount = 0;

  for (const exercise of exercises) {
    const template = templatesById.get(exercise.exercise_template_id);
    const direct = matchExerciseWithTier(exercise, allEntries, templatesById);

    if (direct) {
      const weight = COMPATIBILITY_WEIGHTS[direct.matchKind];
      weightSum += weight;
      directCount += 1;
      entries.push({
        index: exercise.index,
        exerciseTemplateId: exercise.exercise_template_id,
        title: exercise.title,
        primaryMuscleGroup: template?.primary_muscle_group ?? null,
        matchKind: direct.matchKind,
        weight,
        stationId: direct.station.id,
        stationLabel: direct.station.label ?? STATION_BY_KIND[direct.station.kind].name,
        levelId: direct.level.id,
        levelCode: direct.level.code,
        swaps: [],
      });
      continue;
    }

    const swaps = suggestStationSwaps({ exercise, gym, templates });
    if (swaps.length > 0) {
      const weight = COMPATIBILITY_WEIGHTS.swap_available;
      weightSum += weight;
      swapCount += 1;
      entries.push({
        index: exercise.index,
        exerciseTemplateId: exercise.exercise_template_id,
        title: exercise.title,
        primaryMuscleGroup: template?.primary_muscle_group ?? null,
        matchKind: 'swap_available',
        weight,
        stationId: null,
        stationLabel: null,
        levelId: null,
        levelCode: null,
        swaps,
      });
      continue;
    }

    missingCount += 1;
    entries.push({
      index: exercise.index,
      exerciseTemplateId: exercise.exercise_template_id,
      title: exercise.title,
      primaryMuscleGroup: template?.primary_muscle_group ?? null,
      matchKind: 'missing',
      weight: 0,
      stationId: null,
      stationLabel: null,
      levelId: null,
      levelCode: null,
      swaps: [],
    });
  }

  const totalCount = exercises.length;
  const score = totalCount === 0 ? 100 : Math.round((weightSum / totalCount) * 100);
  const directCoverage = totalCount === 0 ? 1 : directCount / totalCount;
  const effectiveCoverage = totalCount === 0 ? 1 : (directCount + swapCount) / totalCount;

  return {
    gymId: gym.id,
    gymName: gym.name,
    score,
    directCoverage,
    effectiveCoverage,
    directCount,
    swapCount,
    missingCount,
    totalCount,
    entries,
  };
}

export function scoreWorkoutCompatibility(params: {
  gym: GymSpec;
  workout: HevyWorkout;
  templates: readonly HevyExerciseTemplate[];
}): CompatibilityReport {
  return scoreExerciseListCompatibility({
    gym: params.gym,
    exercises: params.workout.exercises,
    templates: params.templates,
  });
}

export function scoreRoutineCompatibility(params: {
  gym: GymSpec;
  routine: HevyRoutine;
  templates: readonly HevyExerciseTemplate[];
}): CompatibilityReport {
  return scoreExerciseListCompatibility({
    gym: params.gym,
    exercises: params.routine.exercises,
    templates: params.templates,
  });
}

export function rankGymsForWorkouts(params: {
  gyms: readonly GymSpec[];
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
}): GymRankingEntry[] {
  const { gyms, workouts, templates } = params;

  return gyms
    .map((gym) => {
      let matchedCount = 0;
      let swappedCount = 0;
      let missingCount = 0;
      let totalExercises = 0;
      let weightedSum = 0;
      const workoutScores: Array<{ workoutId: string; workoutTitle: string; score: number }> = [];

      for (const workout of workouts) {
        const report = scoreWorkoutCompatibility({ gym, workout, templates });
        workoutScores.push({
          workoutId: workout.id,
          workoutTitle: workout.title,
          score: report.score,
        });
        matchedCount += report.directCount;
        swappedCount += report.swapCount;
        missingCount += report.missingCount;
        totalExercises += report.totalCount;
        for (const entry of report.entries) {
          weightedSum += entry.weight;
        }
      }

      const exactScore = totalExercises === 0 ? 100 : (weightedSum / totalExercises) * 100;
      const score = Math.round(exactScore);
      const directCoverage = totalExercises === 0 ? 1 : matchedCount / totalExercises;
      const effectiveCoverage =
        totalExercises === 0 ? 1 : (matchedCount + swappedCount) / totalExercises;

      return {
        exactScore,
        entry: {
          gym,
          score,
          directCoverage,
          effectiveCoverage,
          matchedCount,
          swappedCount,
          missingCount,
          totalExercises,
          workoutScores,
        },
      };
    })
    .sort(
      (a, b) =>
        b.exactScore - a.exactScore ||
        b.entry.directCoverage - a.entry.directCoverage ||
        b.entry.effectiveCoverage - a.entry.effectiveCoverage ||
        a.entry.gym.name.localeCompare(b.entry.gym.name),
    )
    .map((item) => item.entry);
}

function resolveEntryPoint(gym: GymSpec): LevelPoint {
  const level = getDefaultLevel(gym);
  const gate = level.stations.find((s) => s.kind === 'turnstile_gate');
  if (gate && isTileWalkable(level, gate.x, gate.y)) {
    return { levelId: level.id, x: gate.x, y: gate.y };
  }
  const desk = level.stations.find((s) => s.kind === 'front_desk');
  if (desk) {
    const stand = findStationStandTile(level, desk);
    return { levelId: level.id, x: stand.x, y: stand.y };
  }
  return {
    levelId: level.id,
    x: Math.min(level.grid.width - 1, Math.floor(level.grid.width / 2)),
    y: level.grid.height - 1,
  };
}

function measureSequenceTravel(
  gym: GymSpec,
  entry: LevelPoint,
  points: readonly (LevelPoint | null)[],
): { meters: number; floorTransitions: number } {
  let cursor = entry;
  let meters = 0;
  let floorTransitions = 0;

  for (const pt of points) {
    if (!pt) continue;
    const route = findMultiFloorRoute(gym, cursor, pt);
    meters += route.estimatedMeters;
    floorTransitions += route.transitions.length;
    cursor = pt;
  }

  return { meters, floorTransitions };
}

export function buildAdaptedTravelRoutine(params: {
  routine: HevyRoutine;
  gym: GymSpec;
  templates: readonly HevyExerciseTemplate[];
  titlePrefix?: string;
}): AdaptedTravelRoutineResult {
  const { routine, gym, templates, titlePrefix } = params;
  const compatibility = scoreRoutineCompatibility({ gym, routine, templates });
  const allEntries = getAllStations(gym);
  const entryByStationId = new Map(allEntries.map((e) => [e.station.id, e]));
  const entryPoint = resolveEntryPoint(gym);

  const swaps: AdaptedTravelSwap[] = [];
  const unmatchedExercises: Array<{ index: number; templateId: string; title: string }> = [];

  interface WorkingItem {
    originalIndex: number;
    exerciseTemplateId: string;
    supersetId: number | null;
    restSeconds: number | null;
    notes: string;
    sets: CreateRoutineInput['exercises'][number]['sets'];
    point: LevelPoint | null;
    levelElevation: number;
  }

  const workingItems: WorkingItem[] = [];

  for (let i = 0; i < routine.exercises.length; i++) {
    const ex = routine.exercises[i];
    const compat = compatibility.entries[i];

    let templateId = ex.exercise_template_id;
    let resolvedStationId = compat.stationId;
    let locationNote = '';
    let swapPrefix = '';
    let sets: CreateRoutineInput['exercises'][number]['sets'] = ex.sets.map((s) => ({
      type: s.type,
      weight_kg: s.weight_kg,
      reps: s.reps,
      distance_meters: s.distance_meters,
      duration_seconds: s.duration_seconds,
      rpe: s.rpe ?? null,
    }));

    if (compat.matchKind === 'swap_available' && compat.swaps.length > 0) {
      const bestSwap = compat.swaps[0];
      templateId = bestSwap.template.id;
      resolvedStationId = bestSwap.station.id;
      const stLabel = bestSwap.station.label ?? STATION_BY_KIND[bestSwap.station.kind].name;
      locationNote = `${bestSwap.levelCode} · ${stLabel}`;
      swapPrefix = `Swapped from ${ex.title}`;

      if (bestSwap.template.type === 'bodyweight_reps') {
        sets = sets.map((s) => ({ ...s, weight_kg: null, reps: s.reps ?? 10 }));
      } else if (bestSwap.template.type === 'distance_duration') {
        sets = sets.map((s) => ({
          ...s,
          weight_kg: null,
          reps: null,
          distance_meters: s.distance_meters ?? 500,
          duration_seconds: s.duration_seconds ?? 120,
        }));
      }

      swaps.push({
        index: ex.index,
        originalTemplateId: ex.exercise_template_id,
        originalTitle: ex.title,
        swappedTemplateId: bestSwap.template.id,
        swappedTitle: bestSwap.template.title,
        stationLabel: stLabel,
        levelCode: bestSwap.levelCode,
        reason: bestSwap.reason,
      });
    } else if (resolvedStationId) {
      const found = entryByStationId.get(resolvedStationId);
      if (found) {
        locationNote = formatStationLocation(found.level, found.station);
      }
    } else {
      unmatchedExercises.push({
        index: ex.index,
        templateId: ex.exercise_template_id,
        title: ex.title,
      });
      locationNote = `Unavailable at ${gym.name}`;
    }

    const foundEntry = resolvedStationId ? entryByStationId.get(resolvedStationId) : undefined;
    const point: LevelPoint | null = foundEntry
      ? {
          levelId: foundEntry.level.id,
          ...findStationStandTile(foundEntry.level, foundEntry.station),
        }
      : null;

    const noteParts = [locationNote, swapPrefix, ex.notes?.trim() ?? ''].filter(
      (part) => part.length > 0,
    );

    workingItems.push({
      originalIndex: i,
      exerciseTemplateId: templateId,
      supersetId: ex.superset_id ?? null,
      restSeconds: ex.rest_seconds ?? null,
      notes: noteParts.join(' | '),
      sets,
      point,
      levelElevation: foundEntry?.level.elevation ?? 99,
    });
  }

  const originalMetrics = measureSequenceTravel(
    gym,
    entryPoint,
    workingItems.map((item) => item.point),
  );

  // Order for minimal multi-floor walking: floor-clustered greedy nearest-neighbor from entry.
  const mapped = workingItems.filter((item) => item.point !== null);
  const unmapped = workingItems.filter((item) => item.point === null);
  const remaining = [...mapped];
  const ordered: WorkingItem[] = [];
  let cursor = entryPoint;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const route = findMultiFloorRoute(gym, cursor, candidate.point!);
      const floorPenalty = route.transitions.length * 100;
      const cost = floorPenalty + route.estimatedMeters;
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    ordered.push(chosen);
    cursor = chosen.point!;
  }
  ordered.push(...unmapped);

  const candidateMetrics = measureSequenceTravel(
    gym,
    entryPoint,
    ordered.map((item) => item.point),
  );

  const useOrdered =
    candidateMetrics.meters < originalMetrics.meters ||
    (candidateMetrics.meters === originalMetrics.meters &&
      candidateMetrics.floorTransitions < originalMetrics.floorTransitions);

  const finalItems = useOrdered ? ordered : workingItems;
  const finalMetrics = useOrdered ? candidateMetrics : originalMetrics;

  const prefix = titlePrefix?.trim() || `${gym.name} Travel`;
  const createInput: CreateRoutineInput = {
    title: `${routine.title} (${prefix})`,
    folder_id: routine.folder_id ?? null,
    notes: [
      `Adapted for ${gym.name} (${compatibility.score}% compatibility, ${swaps.length} swap${swaps.length === 1 ? '' : 's'})`,
      routine.notes?.trim() ?? '',
    ]
      .filter(Boolean)
      .join(' · '),
    exercises: finalItems.map((item) => ({
      exercise_template_id: item.exerciseTemplateId,
      superset_id: item.supersetId,
      rest_seconds: item.restSeconds,
      notes: item.notes,
      sets: item.sets,
    })),
  };

  return {
    gymId: gym.id,
    gymName: gym.name,
    originalMeters: originalMetrics.meters,
    adaptedMeters: finalMetrics.meters,
    savedMeters: Math.max(0, originalMetrics.meters - finalMetrics.meters),
    originalFloorTransitions: originalMetrics.floorTransitions,
    adaptedFloorTransitions: finalMetrics.floorTransitions,
    swaps,
    unmatchedExercises,
    compatibility,
    createInput,
  };
}

// Hourly baseline occupancy curves (0..23)
const WEEKDAY_CURVE: readonly number[] = [
  0.08, 0.06, 0.06, 0.07, 0.1, 0.22, 0.34, 0.68, 0.74, 0.42, 0.34, 0.38,
  0.64, 0.62, 0.3, 0.33, 0.56, 0.84, 0.94, 0.86, 0.6, 0.3, 0.18, 0.12,
];

const WEEKEND_CURVE: readonly number[] = [
  0.06, 0.05, 0.05, 0.05, 0.06, 0.1, 0.18, 0.34, 0.54, 0.76, 0.82, 0.74,
  0.58, 0.48, 0.42, 0.38, 0.42, 0.44, 0.34, 0.24, 0.16, 0.12, 0.09, 0.07,
];

const STATION_CONTENTION_MULTIPLIER: Partial<Record<StationKind, number>> = {
  bench_press: 1.2,
  power_rack: 1.18,
  incline_bench: 1.12,
  cable_crossover: 1.12,
  cable_tower: 1.1,
  lat_pulldown: 1.08,
  deadlift_platform: 1.06,
  dumbbell_rack: 1.04,
  leg_press: 1.02,
  smith_machine: 1.04,
  preacher_curl: 0.96,
  treadmill: 0.92,
  rowing_machine: 0.78,
  bike_erg: 0.76,
  ski_erg: 0.72,
  kettlebell_zone: 0.74,
  pullup_rig: 0.8,
  ab_mat: 0.68,
  lap_pool: 0.76,
};

function classifyCongestion(load: number): CongestionLevel {
  if (load < 0.35) return 'quiet';
  if (load < 0.6) return 'moderate';
  if (load < 0.8) return 'busy';
  return 'peak';
}

function clampHour(hour: number): number {
  const rounded = Math.floor(hour);
  return ((rounded % 24) + 24) % 24;
}

export function estimateGymCongestion(params: {
  gym: GymSpec;
  dayKind: CongestionDayKind;
  hour: number;
  workout?: HevyWorkout;
  templates?: readonly HevyExerciseTemplate[];
}): GymCongestionEstimate {
  const { gym, dayKind, workout, templates = [] } = params;
  const hour = clampHour(params.hour);
  const baseLoad = dayKind === 'weekday' ? WEEKDAY_CURVE[hour] : WEEKEND_CURVE[hour];

  const allEntries = getAllStations(gym);
  const equipmentEntries = allEntries.filter((e) => STATION_BY_KIND[e.station.kind].isEquipment);

  const countByKind = new Map<StationKind, number>();
  for (const { station } of equipmentEntries) {
    countByKind.set(station.kind, (countByKind.get(station.kind) ?? 0) + 1);
  }

  const workoutStationIds = new Set<string>();
  if (workout) {
    const compat = scoreWorkoutCompatibility({ gym, workout, templates });
    for (const entry of compat.entries) {
      if (entry.stationId) {
        workoutStationIds.add(entry.stationId);
      }
    }
  }

  const byStationId: Record<string, StationCongestionEstimate> = {};
  const estimates: StationCongestionEstimate[] = [];

  for (const { level, station } of equipmentEntries) {
    const mult = STATION_CONTENTION_MULTIPLIER[station.kind] ?? 0.9;
    const copies = countByKind.get(station.kind) ?? 1;
    // Extra stations of the same kind alleviate queuing pressure.
    const redundancyFactor = 1 / (1 + (copies - 1) * 0.22);
    const rawOccupancy = baseLoad * mult * redundancyFactor;
    const occupancy = Math.round(Math.min(1, Math.max(0.03, rawOccupancy)) * 100) / 100;
    const estimatedWaitMinutes =
      occupancy < 0.45 ? 0 : Math.round(Math.pow((occupancy - 0.4) / 0.6, 1.6) * 14 * 10) / 10;

    const est: StationCongestionEstimate = {
      stationId: station.id,
      kind: station.kind,
      label: station.label ?? STATION_BY_KIND[station.kind].name,
      levelId: level.id,
      levelCode: level.code,
      occupancy,
      estimatedWaitMinutes,
      inWorkout: workoutStationIds.has(station.id),
    };
    byStationId[station.id] = est;
    estimates.push(est);
  }

  const focusStations =
    workoutStationIds.size > 0 ? estimates.filter((e) => e.inWorkout) : estimates;
  const overallLoad =
    focusStations.length > 0
      ? Math.round(
          (focusStations.reduce((sum, s) => sum + s.occupancy, 0) / focusStations.length) * 100,
        ) / 100
      : baseLoad;

  const estimatedWaitMinutes =
    focusStations.length > 0
      ? Math.round(
          focusStations.reduce((sum, s) => sum + s.estimatedWaitMinutes, 0) * 10,
        ) / 10
      : 0;

  const bottleneckStations = [...focusStations]
    .sort((a, b) => b.occupancy - a.occupancy || a.stationId.localeCompare(b.stationId))
    .slice(0, 3);

  return {
    gymId: gym.id,
    dayKind,
    hour,
    overallLoad,
    congestionLevel: classifyCongestion(overallLoad),
    estimatedWaitMinutes,
    byStationId,
    bottleneckStations,
  };
}

function formatHourWindow(hour: number): string {
  const start = String(hour).padStart(2, '0');
  const end = String((hour + 1) % 24).padStart(2, '0');
  return `${start}:00–${end}:00`;
}

export function findBestTrainingWindows(params: {
  gym: GymSpec;
  dayKind: CongestionDayKind;
  workout?: HevyWorkout;
  templates?: readonly HevyExerciseTemplate[];
  topN?: number;
  openHour?: number;
  closeHour?: number;
}): TrainingWindowRecommendation[] {
  const {
    gym,
    dayKind,
    workout,
    templates = [],
    topN = 3,
    openHour = 6,
    closeHour = 22,
  } = params;

  const start = Math.max(0, Math.min(23, Math.floor(openHour)));
  const end = Math.max(start, Math.min(23, Math.floor(closeHour)));

  const windows: TrainingWindowRecommendation[] = [];
  for (let hour = start; hour <= end; hour++) {
    const est = estimateGymCongestion({ gym, dayKind, hour, workout, templates });
    const topBottleneck = est.bottleneckStations[0];
    const reason =
      est.congestionLevel === 'quiet'
        ? `Open floor (~${Math.round(est.overallLoad * 100)}% load${topBottleneck ? `, ${topBottleneck.label} readily free` : ''})`
        : `Low wait (~${est.estimatedWaitMinutes} min total est. wait)`;

    windows.push({
      dayKind,
      hour,
      windowLabel: formatHourWindow(hour),
      overallLoad: est.overallLoad,
      congestionLevel: est.congestionLevel,
      estimatedWaitMinutes: est.estimatedWaitMinutes,
      reason,
    });
  }

  return windows
    .sort(
      (a, b) =>
        a.overallLoad - b.overallLoad ||
        a.estimatedWaitMinutes - b.estimatedWaitMinutes ||
        a.hour - b.hour,
    )
    .slice(0, Math.max(1, topN));
}
