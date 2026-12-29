import type {
  HevyExerciseTemplate,
  HevyRoutineExercise,
  HevyWorkout,
  HevyWorkoutExercise,
} from '@/lib/hevy/types';
import { STATION_BY_KIND, type StationCategory } from './catalog';
import { matchExerciseToStation } from './mapper';
import {
  findMultiFloorRoute,
  findStationStandTile,
  getFloorKindAt,
} from './pathfinding';
import { buildWorkoutReplay } from './replay';
import {
  getAllStations,
  type FloorKind,
  type GymSpec,
  type StationKind,
} from './schema';

export type SupersetRiskLevel = 'tight' | 'moderate' | 'cross_floor_risk';

export interface SupersetAuditPair {
  supersetId: number;
  fromExerciseTitle: string;
  toExerciseTitle: string;
  fromStationId: string;
  fromStationLabel: string;
  fromLevelId: string;
  fromLevelCode: string;
  toStationId: string;
  toStationLabel: string;
  toLevelId: string;
  toLevelCode: string;
  estimatedMeters: number;
  crossFloor: boolean;
  floorsDelta: number;
  risk: SupersetRiskLevel;
  recommendation: string;
}

export interface SupersetAuditReport {
  pairs: SupersetAuditPair[];
  tightCount: number;
  moderateCount: number;
  crossFloorRiskCount: number;
  hasRisk: boolean;
}

export interface SpatialStepMetric {
  index: number;
  exerciseTemplateId: string;
  exerciseTitle: string;
  stationId: string;
  stationKind: StationKind;
  stationLabel: string;
  levelId: string;
  levelCode: string;
  floorKind: FloorKind;
  stationCategory: StationCategory;
  sets: number;
  workingSets: number;
  tonnageKg: number;
  metersFromPrevious: number;
  floorsFromPrevious: number;
  crossFloorFromPrevious: boolean;
}

export interface SpatialTransitionMetric {
  fromStationId: string;
  fromLabel: string;
  fromLevelCode: string;
  toStationId: string;
  toLabel: string;
  toLevelCode: string;
  meters: number;
  crossFloor: boolean;
}

export interface FloorZoneDwellEntry {
  floorKind: FloorKind;
  visits: number;
  sets: number;
  workingSets: number;
  tonnageKg: number;
  share: number;
}

export interface CategoryZoneDwellEntry {
  category: StationCategory;
  visits: number;
  sets: number;
  workingSets: number;
  tonnageKg: number;
  share: number;
}

export interface SpatialZoneDwellBreakdown {
  byFloorKind: FloorZoneDwellEntry[];
  byCategory: CategoryZoneDwellEntry[];
}

export interface WorkoutSpatialMetrics {
  workoutId: string;
  workoutTitle: string;
  totalMeters: number;
  totalHorizontalTiles: number;
  floorsClimbed: number;
  floorsDescended: number;
  totalFloorDelta: number;
  crossFloorTransitions: number;
  longestLeg: SpatialTransitionMetric | null;
  steps: SpatialStepMetric[];
  transitions: SpatialTransitionMetric[];
  zoneDwell: SpatialZoneDwellBreakdown;
  supersetAudit: SupersetAuditReport;
  unmappedExerciseCount: number;
}

export interface AggregatedTransitionPair {
  fromStationId: string;
  fromLabel: string;
  fromLevelCode: string;
  toStationId: string;
  toLabel: string;
  toLevelCode: string;
  count: number;
  totalMeters: number;
  averageMeters: number;
  crossFloor: boolean;
}

export interface SeriesSpatialSummary {
  gymId: string;
  sessionCount: number;
  totalMeters: number;
  averageMetersPerSession: number;
  totalFloorsClimbed: number;
  totalFloorsDescended: number;
  totalCrossFloorTransitions: number;
  topTransitions: AggregatedTransitionPair[];
  zoneDwell: SpatialZoneDwellBreakdown;
  supersetRiskSessions: number;
  totalSupersetRiskPairs: number;
  perWorkout: WorkoutSpatialMetrics[];
}

type SupersetExerciseInput = Pick<
  HevyWorkoutExercise | HevyRoutineExercise,
  'index' | 'title' | 'exercise_template_id' | 'superset_id'
>;

export function auditSupersets(params: {
  gym: GymSpec;
  exercises: readonly SupersetExerciseInput[];
  templates: readonly HevyExerciseTemplate[];
}): SupersetAuditReport {
  const { gym, exercises, templates } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const allEntries = getAllStations(gym);
  const allStations = allEntries.map((entry) => entry.station);
  const levelByStationId = new Map(allEntries.map((entry) => [entry.station.id, entry.level]));

  const groups = new Map<number, SupersetExerciseInput[]>();
  for (const ex of exercises) {
    if (typeof ex.superset_id !== 'number') continue;
    const bucket = groups.get(ex.superset_id) ?? [];
    bucket.push(ex);
    groups.set(ex.superset_id, bucket);
  }

  const pairs: SupersetAuditPair[] = [];
  let tightCount = 0;
  let moderateCount = 0;
  let crossFloorRiskCount = 0;

  for (const [supersetId, group] of groups.entries()) {
    if (group.length < 2) continue;

    for (let i = 0; i < group.length - 1; i++) {
      const fromEx = group[i];
      const toEx = group[i + 1];

      // matchExerciseToStation only inspects exercise_template_id and title
      const fromStation = matchExerciseToStation(
        fromEx as HevyWorkoutExercise,
        allStations,
        templatesById,
      );
      const toStation = matchExerciseToStation(
        toEx as HevyWorkoutExercise,
        allStations,
        templatesById,
      );

      if (!fromStation || !toStation) continue;
      const fromLevel = levelByStationId.get(fromStation.id);
      const toLevel = levelByStationId.get(toStation.id);
      if (!fromLevel || !toLevel) continue;

      const fromStand = findStationStandTile(fromLevel, fromStation);
      const toStand = findStationStandTile(toLevel, toStation);
      const route = findMultiFloorRoute(
        gym,
        { levelId: fromLevel.id, x: fromStand.x, y: fromStand.y },
        { levelId: toLevel.id, x: toStand.x, y: toStand.y },
      );

      const crossFloor = fromLevel.id !== toLevel.id;
      const risk: SupersetRiskLevel =
        crossFloor || route.estimatedMeters > 14
          ? 'cross_floor_risk'
          : route.estimatedMeters <= 6
            ? 'tight'
            : 'moderate';

      if (risk === 'tight') tightCount += 1;
      else if (risk === 'moderate') moderateCount += 1;
      else crossFloorRiskCount += 1;

      const fromLabel = fromStation.label ?? STATION_BY_KIND[fromStation.kind].name;
      const toLabel = toStation.label ?? STATION_BY_KIND[toStation.kind].name;

      const recommendation =
        risk === 'cross_floor_risk'
          ? crossFloor
            ? `Split superset across ${fromLevel.code} and ${toLevel.code} (${route.estimatedMeters}m) — high risk of losing ${fromLabel} during peak hours.`
            : `Long ${route.estimatedMeters}m shuttle between ${fromLabel} and ${toLabel} — risk of losing your bench/rack during peak hours.`
          : risk === 'moderate'
            ? `Manageable ${route.estimatedMeters}m walk on ${fromLevel.code}; keep a towel/bottle visible during busy hours.`
            : `Compact ${route.estimatedMeters}m pairing on ${fromLevel.code} — ideal zero-friction superset.`;

      pairs.push({
        supersetId,
        fromExerciseTitle: fromEx.title,
        toExerciseTitle: toEx.title,
        fromStationId: fromStation.id,
        fromStationLabel: fromLabel,
        fromLevelId: fromLevel.id,
        fromLevelCode: fromLevel.code,
        toStationId: toStation.id,
        toStationLabel: toLabel,
        toLevelId: toLevel.id,
        toLevelCode: toLevel.code,
        estimatedMeters: route.estimatedMeters,
        crossFloor,
        floorsDelta: Math.abs(toLevel.elevation - fromLevel.elevation),
        risk,
        recommendation,
      });
    }
  }

  return {
    pairs,
    tightCount,
    moderateCount,
    crossFloorRiskCount,
    hasRisk: crossFloorRiskCount > 0,
  };
}

function finalizeZoneDwell(
  floorMap: ReadonlyMap<FloorKind, { visits: number; sets: number; workingSets: number; tonnageKg: number }>,
  catMap: ReadonlyMap<StationCategory, { visits: number; sets: number; workingSets: number; tonnageKg: number }>,
): SpatialZoneDwellBreakdown {
  const totalFloorSets = Array.from(floorMap.values()).reduce((sum, v) => sum + v.sets, 0) || 1;
  const totalCatSets = Array.from(catMap.values()).reduce((sum, v) => sum + v.sets, 0) || 1;

  const byFloorKind: FloorZoneDwellEntry[] = Array.from(floorMap.entries())
    .map(([floorKind, data]) => ({
      floorKind,
      visits: data.visits,
      sets: data.sets,
      workingSets: data.workingSets,
      tonnageKg: data.tonnageKg,
      share: Math.round((data.sets / totalFloorSets) * 1000) / 1000,
    }))
    .sort((a, b) => b.sets - a.sets || b.tonnageKg - a.tonnageKg || a.floorKind.localeCompare(b.floorKind));

  const byCategory: CategoryZoneDwellEntry[] = Array.from(catMap.entries())
    .map(([category, data]) => ({
      category,
      visits: data.visits,
      sets: data.sets,
      workingSets: data.workingSets,
      tonnageKg: data.tonnageKg,
      share: Math.round((data.sets / totalCatSets) * 1000) / 1000,
    }))
    .sort((a, b) => b.sets - a.sets || b.tonnageKg - a.tonnageKg || a.category.localeCompare(b.category));

  return { byFloorKind, byCategory };
}

export function computeWorkoutSpatialMetrics(params: {
  gym: GymSpec;
  workout: HevyWorkout;
  templates: readonly HevyExerciseTemplate[];
}): WorkoutSpatialMetrics {
  const { gym, workout, templates } = params;
  const replay = buildWorkoutReplay({ gym, workout, templates });
  const levelsById = new Map(gym.levels.map((l) => [l.id, l]));

  let floorsClimbed = 0;
  let floorsDescended = 0;
  for (const tr of replay.floorTransitions) {
    const fromEl = levelsById.get(tr.fromLevelId)?.elevation ?? 0;
    const toEl = levelsById.get(tr.toLevelId)?.elevation ?? 0;
    const delta = toEl - fromEl;
    if (delta > 0) floorsClimbed += delta;
    else if (delta < 0) floorsDescended += Math.abs(delta);
  }

  const floorDwellMap = new Map<
    FloorKind,
    { visits: number; sets: number; workingSets: number; tonnageKg: number }
  >();
  const categoryDwellMap = new Map<
    StationCategory,
    { visits: number; sets: number; workingSets: number; tonnageKg: number }
  >();

  const steps: SpatialStepMetric[] = [];
  const transitions: SpatialTransitionMetric[] = [];

  for (let i = 0; i < replay.steps.length; i++) {
    const step = replay.steps[i];
    const level = levelsById.get(step.levelId);
    const floorKind: FloorKind = level
      ? getFloorKindAt(level, step.station.x, step.station.y)
      : 'rubber';
    const stationDef = STATION_BY_KIND[step.station.kind];
    const stationLabel = step.station.label ?? stationDef.name;
    const levelCode = level?.code ?? step.levelId.toUpperCase();

    let workingSets = 0;
    let tonnageKg = 0;
    for (const set of step.exercise.sets) {
      if (set.type !== 'warmup') {
        workingSets += 1;
        const w = set.weight_kg ?? 0;
        const r = set.reps ?? 0;
        if (w > 0 && r > 0) tonnageKg += w * r;
      }
    }
    const roundedTonnage = Math.round(tonnageKg);

    const fPrev = floorDwellMap.get(floorKind) ?? {
      visits: 0,
      sets: 0,
      workingSets: 0,
      tonnageKg: 0,
    };
    fPrev.visits += 1;
    fPrev.sets += step.exercise.sets.length;
    fPrev.workingSets += workingSets;
    fPrev.tonnageKg += roundedTonnage;
    floorDwellMap.set(floorKind, fPrev);

    const cPrev = categoryDwellMap.get(stationDef.category) ?? {
      visits: 0,
      sets: 0,
      workingSets: 0,
      tonnageKg: 0,
    };
    cPrev.visits += 1;
    cPrev.sets += step.exercise.sets.length;
    cPrev.workingSets += workingSets;
    cPrev.tonnageKg += roundedTonnage;
    categoryDwellMap.set(stationDef.category, cPrev);

    const route = step.routeFromPrevious;
    const crossFloorFromPrevious = route.transitions.length > 0;

    steps.push({
      index: step.index,
      exerciseTemplateId: step.exercise.exercise_template_id,
      exerciseTitle: step.exercise.title,
      stationId: step.station.id,
      stationKind: step.station.kind,
      stationLabel,
      levelId: step.levelId,
      levelCode,
      floorKind,
      stationCategory: stationDef.category,
      sets: step.exercise.sets.length,
      workingSets,
      tonnageKg: roundedTonnage,
      metersFromPrevious: route.estimatedMeters,
      floorsFromPrevious: route.floorsClimbed,
      crossFloorFromPrevious,
    });

    if (i > 0) {
      const prevStep = steps[i - 1];
      transitions.push({
        fromStationId: prevStep.stationId,
        fromLabel: prevStep.stationLabel,
        fromLevelCode: prevStep.levelCode,
        toStationId: step.station.id,
        toLabel: stationLabel,
        toLevelCode: levelCode,
        meters: route.estimatedMeters,
        crossFloor: prevStep.levelId !== step.levelId,
      });
    }
  }

  let longestLeg: SpatialTransitionMetric | null = null;
  for (const leg of transitions) {
    if (!longestLeg || leg.meters > longestLeg.meters) {
      longestLeg = leg;
    }
  }

  const supersetAudit = auditSupersets({
    gym,
    exercises: workout.exercises,
    templates,
  });

  return {
    workoutId: workout.id,
    workoutTitle: workout.title,
    totalMeters: replay.estimatedMetersWalked,
    totalHorizontalTiles: replay.totalTilesWalked,
    floorsClimbed,
    floorsDescended,
    totalFloorDelta: replay.floorsClimbed,
    crossFloorTransitions: replay.floorTransitions.length,
    longestLeg,
    steps,
    transitions,
    zoneDwell: finalizeZoneDwell(floorDwellMap, categoryDwellMap),
    supersetAudit,
    unmappedExerciseCount: Math.max(0, workout.exercises.length - replay.steps.length),
  };
}

export function computeSeriesSpatialSummary(params: {
  gym: GymSpec;
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
}): SeriesSpatialSummary {
  const { gym, workouts, templates } = params;
  const perWorkout = workouts.map((workout) =>
    computeWorkoutSpatialMetrics({ gym, workout, templates }),
  );

  let totalMeters = 0;
  let totalFloorsClimbed = 0;
  let totalFloorsDescended = 0;
  let totalCrossFloorTransitions = 0;
  let supersetRiskSessions = 0;
  let totalSupersetRiskPairs = 0;

  const transitionAgg = new Map<
    string,
    {
      fromStationId: string;
      fromLabel: string;
      fromLevelCode: string;
      toStationId: string;
      toLabel: string;
      toLevelCode: string;
      count: number;
      totalMeters: number;
      crossFloor: boolean;
    }
  >();

  const floorDwellMap = new Map<
    FloorKind,
    { visits: number; sets: number; workingSets: number; tonnageKg: number }
  >();
  const categoryDwellMap = new Map<
    StationCategory,
    { visits: number; sets: number; workingSets: number; tonnageKg: number }
  >();

  for (const metrics of perWorkout) {
    totalMeters += metrics.totalMeters;
    totalFloorsClimbed += metrics.floorsClimbed;
    totalFloorsDescended += metrics.floorsDescended;
    totalCrossFloorTransitions += metrics.crossFloorTransitions;
    if (metrics.supersetAudit.hasRisk) {
      supersetRiskSessions += 1;
      totalSupersetRiskPairs += metrics.supersetAudit.crossFloorRiskCount;
    }

    for (const tr of metrics.transitions) {
      const key = `${tr.fromStationId}->${tr.toStationId}`;
      const existing = transitionAgg.get(key) ?? {
        ...tr,
        count: 0,
        totalMeters: 0,
      };
      existing.count += 1;
      existing.totalMeters += tr.meters;
      transitionAgg.set(key, existing);
    }

    for (const f of metrics.zoneDwell.byFloorKind) {
      const prev = floorDwellMap.get(f.floorKind) ?? {
        visits: 0,
        sets: 0,
        workingSets: 0,
        tonnageKg: 0,
      };
      prev.visits += f.visits;
      prev.sets += f.sets;
      prev.workingSets += f.workingSets;
      prev.tonnageKg += f.tonnageKg;
      floorDwellMap.set(f.floorKind, prev);
    }

    for (const c of metrics.zoneDwell.byCategory) {
      const prev = categoryDwellMap.get(c.category) ?? {
        visits: 0,
        sets: 0,
        workingSets: 0,
        tonnageKg: 0,
      };
      prev.visits += c.visits;
      prev.sets += c.sets;
      prev.workingSets += c.workingSets;
      prev.tonnageKg += c.tonnageKg;
      categoryDwellMap.set(c.category, prev);
    }
  }

  const topTransitions: AggregatedTransitionPair[] = Array.from(transitionAgg.values())
    .map((item) => ({
      ...item,
      averageMeters: Math.round((item.totalMeters / item.count) * 10) / 10,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.totalMeters - a.totalMeters ||
        a.fromStationId.localeCompare(b.fromStationId),
    )
    .slice(0, 10);

  const sessionCount = perWorkout.length;
  const averageMetersPerSession =
    sessionCount === 0 ? 0 : Math.round((totalMeters / sessionCount) * 10) / 10;

  return {
    gymId: gym.id,
    sessionCount,
    totalMeters,
    averageMetersPerSession,
    totalFloorsClimbed,
    totalFloorsDescended,
    totalCrossFloorTransitions,
    topTransitions,
    zoneDwell: finalizeZoneDwell(floorDwellMap, categoryDwellMap),
    supersetRiskSessions,
    totalSupersetRiskPairs,
    perWorkout,
  };
}
