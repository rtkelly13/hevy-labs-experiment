import type { HevyExerciseTemplate, HevyWorkout, HevyWorkoutExercise } from '@/lib/hevy/types';
import { STATION_BY_KIND } from './catalog';
import type { GymSpec, GymStation } from './schema';

export type HeatmapMetric = 'off' | 'visits' | 'tonnage' | 'sets' | 'recency';

export interface StationHeatStats {
  stationId: string;
  visits: number;
  totalSets: number;
  workingSets: number;
  tonnageKg: number;
  maxWeightKg: number;
  lastUsedAt: string | null;
  recencyScore: number;
  topExercises: Array<{
    templateId: string;
    title: string;
    sets: number;
    tonnageKg: number;
  }>;
}

export interface UnmappedExerciseInfo {
  templateId: string;
  title: string;
  occurrences: number;
  equipment?: string | null;
}

export interface GymHevyProjection {
  byStationId: Record<string, StationHeatStats>;
  exerciseToStationId: Record<string, string>;
  unmappedExercises: UnmappedExerciseInfo[];
  maxVisits: number;
  maxTonnageKg: number;
  maxSets: number;
  matchedExercisesCount: number;
  totalExerciseEntries: number;
}

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function matchExerciseToStation(
  exercise: HevyWorkoutExercise,
  stations: readonly GymStation[],
  templatesById: ReadonlyMap<string, HevyExerciseTemplate>,
): GymStation | null {
  const equipmentStations = stations.filter((s) => STATION_BY_KIND[s.kind].isEquipment);
  if (equipmentStations.length === 0) return null;

  const templateId = exercise.exercise_template_id;
  const titleLower = normalize(exercise.title);
  const template = templatesById.get(templateId);
  const equipmentLower = normalize(template?.equipment);

  // Tier 1: Explicit Hevy exercise_template_id binding on a station.
  for (const station of equipmentStations) {
    if (station.hevyBinding?.templateIds?.includes(templateId)) {
      return station;
    }
  }

  // Tier 2: Custom keywords on station, then catalog movement keywords (longest match wins).
  let bestKeywordStation: GymStation | null = null;
  let bestKeywordLen = 0;

  for (const station of equipmentStations) {
    const customKeywords = station.hevyBinding?.keywords ?? [];
    for (const kw of customKeywords) {
      const k = normalize(kw);
      if (k && titleLower.includes(k) && k.length + 100 > bestKeywordLen) {
        bestKeywordLen = k.length + 100;
        bestKeywordStation = station;
      }
    }

    const defaults = STATION_BY_KIND[station.kind].defaultKeywords;
    for (const kw of defaults) {
      const k = normalize(kw);
      if (k && titleLower.includes(k) && k.length > bestKeywordLen) {
        bestKeywordLen = k.length;
        bestKeywordStation = station;
      }
    }
  }

  if (bestKeywordStation) {
    return bestKeywordStation;
  }

  // Tier 3: Equipment fallback from exercise template metadata or title hints.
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
    for (const station of equipmentStations) {
      const customEq = station.hevyBinding?.equipment?.map(normalize) ?? [];
      if (customEq.includes(inferredEquipment)) {
        return station;
      }
    }
    for (const station of equipmentStations) {
      if (STATION_BY_KIND[station.kind].defaultEquipment.includes(inferredEquipment)) {
        return station;
      }
    }
  }

  return null;
}

export function computeRecencyScore(lastUsedAt: string | null, referenceMs: number): number {
  if (!lastUsedAt) return 0;
  const ts = Date.parse(lastUsedAt);
  if (!Number.isFinite(ts)) return 0;
  const ageDays = Math.max(0, (referenceMs - ts) / (24 * 60 * 60 * 1000));
  // Smooth half-life of 7 days so recent workouts pulse brightly.
  return Math.exp((-Math.LN2 * ageDays) / 7);
}

export function projectWorkoutsOntoGym(params: {
  gym: GymSpec;
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  referenceTimeMs?: number;
}): GymHevyProjection {
  const { gym, workouts, templates } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));

  const latestWorkoutMs = workouts.reduce((max, w) => {
    const t = Date.parse(w.end_time || w.start_time);
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const referenceMs = params.referenceTimeMs ?? (latestWorkoutMs || Date.now());

  const byStationId: Record<string, StationHeatStats> = {};
  const stationExerciseMap = new Map<
    string,
    Map<string, { templateId: string; title: string; sets: number; tonnageKg: number }>
  >();

  for (const station of gym.stations) {
    byStationId[station.id] = {
      stationId: station.id,
      visits: 0,
      totalSets: 0,
      workingSets: 0,
      tonnageKg: 0,
      maxWeightKg: 0,
      lastUsedAt: null,
      recencyScore: 0,
      topExercises: [],
    };
    stationExerciseMap.set(station.id, new Map());
  }

  const exerciseToStationId: Record<string, string> = {};
  const unmappedMap = new Map<string, UnmappedExerciseInfo>();
  let matchedExercisesCount = 0;
  let totalExerciseEntries = 0;

  for (const workout of workouts) {
    const workoutTs = workout.updated_at ?? workout.end_time ?? workout.start_time;
    const visitedInThisWorkout = new Set<string>();

    for (const exercise of workout.exercises) {
      totalExerciseEntries += 1;
      const key = exercise.exercise_template_id || exercise.title;
      const station = matchExerciseToStation(exercise, gym.stations, templatesById);

      if (!station) {
        const existing = unmappedMap.get(key);
        if (existing) {
          existing.occurrences += 1;
        } else {
          unmappedMap.set(key, {
            templateId: exercise.exercise_template_id,
            title: exercise.title,
            occurrences: 1,
            equipment: templatesById.get(exercise.exercise_template_id)?.equipment ?? null,
          });
        }
        continue;
      }

      matchedExercisesCount += 1;
      exerciseToStationId[key] = station.id;

      const stats = byStationId[station.id];
      if (!visitedInThisWorkout.has(station.id)) {
        visitedInThisWorkout.add(station.id);
        stats.visits += 1;
      }

      let exerciseTonnage = 0;
      for (const set of exercise.sets) {
        stats.totalSets += 1;
        if (set.type !== 'warmup') {
          stats.workingSets += 1;
          const weight = set.weight_kg ?? 0;
          const reps = set.reps ?? 0;
          if (weight > stats.maxWeightKg) {
            stats.maxWeightKg = weight;
          }
          if (weight > 0 && reps > 0) {
            exerciseTonnage += weight * reps;
          }
        }
      }
      stats.tonnageKg += Math.round(exerciseTonnage);

      if (!stats.lastUsedAt || Date.parse(workoutTs) > Date.parse(stats.lastUsedAt)) {
        stats.lastUsedAt = workoutTs;
      }

      const perStationEx = stationExerciseMap.get(station.id);
      if (perStationEx) {
        const prev = perStationEx.get(key);
        if (prev) {
          prev.sets += exercise.sets.length;
          prev.tonnageKg += Math.round(exerciseTonnage);
        } else {
          perStationEx.set(key, {
            templateId: exercise.exercise_template_id,
            title: exercise.title,
            sets: exercise.sets.length,
            tonnageKg: Math.round(exerciseTonnage),
          });
        }
      }
    }
  }

  let maxVisits = 0;
  let maxTonnageKg = 0;
  let maxSets = 0;

  for (const station of gym.stations) {
    const stats = byStationId[station.id];
    stats.recencyScore = computeRecencyScore(stats.lastUsedAt, referenceMs);
    stats.topExercises = Array.from(stationExerciseMap.get(station.id)?.values() ?? []).sort(
      (a, b) => b.sets - a.sets,
    );
    if (stats.visits > maxVisits) maxVisits = stats.visits;
    if (stats.tonnageKg > maxTonnageKg) maxTonnageKg = stats.tonnageKg;
    if (stats.workingSets > maxSets) maxSets = stats.workingSets;
  }

  return {
    byStationId,
    exerciseToStationId,
    unmappedExercises: Array.from(unmappedMap.values()).sort(
      (a, b) => b.occurrences - a.occurrences,
    ),
    maxVisits,
    maxTonnageKg,
    maxSets,
    matchedExercisesCount,
    totalExerciseEntries,
  };
}

export function getStationIntensity(
  stats: StationHeatStats | undefined,
  projection: GymHevyProjection,
  metric: HeatmapMetric,
): number {
  if (!stats || metric === 'off') return 0;
  switch (metric) {
    case 'visits':
      return projection.maxVisits > 0 ? stats.visits / projection.maxVisits : 0;
    case 'tonnage':
      return projection.maxTonnageKg > 0 ? stats.tonnageKg / projection.maxTonnageKg : 0;
    case 'sets':
      return projection.maxSets > 0 ? stats.workingSets / projection.maxSets : 0;
    case 'recency':
      return stats.recencyScore;
  }
}
