import type {
  CreateRoutineInput,
  HevyExerciseTemplate,
  HevyRoutine,
  HevyRoutineExercise,
  HevyWorkoutExercise,
} from '@/lib/hevy/types';
import { STATION_BY_KIND } from './catalog';
import { matchExerciseToStation } from './mapper';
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

export interface RoutineOptimizationResult {
  routineId: string;
  routineTitle: string;
  gymId: string;
  originalMeters: number;
  optimizedMeters: number;
  savedMeters: number;
  originalFloorTransitions: number;
  optimizedFloorTransitions: number;
  savedFloorTransitions: number;
  originalOrder: string[];
  optimizedOrder: string[];
  optimizedExercises: HevyRoutineExercise[];
  createInput: CreateRoutineInput;
}

export interface StationPathRoutineStep {
  index: number;
  stationId: string;
  stationLabel: string;
  stationKind: StationKind;
  levelId: string;
  levelCode: string;
  templateId: string;
  templateTitle: string;
  supersetId: number | null;
  metersFromPrevious: number;
  crossFloorFromPrevious: boolean;
}

export interface StationPathRoutineResult {
  gymId: string;
  createInput: CreateRoutineInput;
  steps: StationPathRoutineStep[];
  skippedStationIds: string[];
  unmatchedStationIds: string[];
  totalMeters: number;
  floorTransitions: number;
  floorsClimbed: number;
  supersetCount: number;
}

const HEAVY_COMPOUND_STATIONS = new Set<StationKind>([
  'power_rack',
  'deadlift_platform',
  'bench_press',
]);

const COMPOUND_MUSCLE_GROUPS = new Set<string>([
  'quadriceps',
  'hamstrings',
  'glutes',
  'chest',
  'upper_back',
  'lats',
  'shoulders',
]);

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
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

interface ResolvedRoutineNode {
  originalIndex: number;
  exercise: HevyRoutineExercise;
  station: GymStation | null;
  level: GymLevel | null;
  point: LevelPoint | null;
  isHeavyCompound: boolean;
}

function isHeavyBarbellCompound(
  exercise: HevyRoutineExercise,
  station: GymStation | null,
  template: HevyExerciseTemplate | undefined,
): boolean {
  if (station && HEAVY_COMPOUND_STATIONS.has(station.kind)) {
    return true;
  }
  const eq = normalize(template?.equipment);
  const primary = normalize(template?.primary_muscle_group);
  const titleLower = normalize(exercise.title);
  if (eq === 'barbell' && COMPOUND_MUSCLE_GROUPS.has(primary) && !titleLower.includes('curl')) {
    return true;
  }
  return false;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [items.slice()];
  const result: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const head = items[i];
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest)) {
      result.push([head, ...tail]);
    }
  }
  return result;
}

function buildRouteCache(gym: GymSpec) {
  const cache = new Map<string, { meters: number; transitions: number }>();
  const keyOf = (a: LevelPoint, b: LevelPoint) =>
    `${a.levelId}:${a.x},${a.y}->${b.levelId}:${b.x},${b.y}`;

  return (a: LevelPoint, b: LevelPoint) => {
    const key = keyOf(a, b);
    const hit = cache.get(key);
    if (hit) return hit;
    const route = findMultiFloorRoute(gym, a, b);
    const val = { meters: route.estimatedMeters, transitions: route.transitions.length };
    cache.set(key, val);
    return val;
  };
}

function evaluateOrder(
  nodes: readonly ResolvedRoutineNode[],
  entryPoint: LevelPoint,
  getRoute: (a: LevelPoint, b: LevelPoint) => { meters: number; transitions: number },
): { meters: number; transitions: number } {
  let cursor = entryPoint;
  let meters = 0;
  let transitions = 0;

  for (const node of nodes) {
    if (!node.point) continue;
    const leg = getRoute(cursor, node.point);
    meters += leg.meters;
    transitions += leg.transitions;
    cursor = node.point;
  }

  return { meters, transitions };
}

function runTwoOpt(
  sequence: ResolvedRoutineNode[],
  startCursor: LevelPoint,
  getRoute: (a: LevelPoint, b: LevelPoint) => { meters: number; transitions: number },
): ResolvedRoutineNode[] {
  if (sequence.length <= 2) return sequence;
  let best = [...sequence];
  let bestEval = evaluateOrder(best, startCursor, getRoute);
  let improved = true;

  while (improved) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const candEval = evaluateOrder(candidate, startCursor, getRoute);
        const better =
          candEval.transitions < bestEval.transitions ||
          (candEval.transitions === bestEval.transitions && candEval.meters < bestEval.meters);
        if (better) {
          best = candidate;
          bestEval = candEval;
          improved = true;
        }
      }
    }
  }
  return best;
}

function optimizePartition(
  nodes: readonly ResolvedRoutineNode[],
  startCursor: LevelPoint,
  getRoute: (a: LevelPoint, b: LevelPoint) => { meters: number; transitions: number },
): ResolvedRoutineNode[] {
  const mapped = nodes.filter((n) => n.point !== null);
  const unmapped = nodes.filter((n) => n.point === null);
  if (mapped.length <= 1) return [...mapped, ...unmapped];

  const byLevel = new Map<string, ResolvedRoutineNode[]>();
  for (const node of mapped) {
    const lid = node.point!.levelId;
    const list = byLevel.get(lid) ?? [];
    list.push(node);
    byLevel.set(lid, list);
  }

  const levelIds = Array.from(byLevel.keys());
  const floorOrders = levelIds.length <= 4 ? permutations(levelIds) : [levelIds];

  let bestOrder: ResolvedRoutineNode[] = [...mapped];
  let bestEval = evaluateOrder(bestOrder, startCursor, getRoute);

  for (const levelOrder of floorOrders) {
    const assembled: ResolvedRoutineNode[] = [];
    let cursor = startCursor;

    for (const lid of levelOrder) {
      const remaining = [...(byLevel.get(lid) ?? [])];
      const floorSeq: ResolvedRoutineNode[] = [];

      while (remaining.length > 0) {
        let bestIdx = 0;
        let bestMeters = Number.POSITIVE_INFINITY;
        for (let i = 0; i < remaining.length; i++) {
          const leg = getRoute(cursor, remaining[i].point!);
          if (leg.meters < bestMeters) {
            bestMeters = leg.meters;
            bestIdx = i;
          }
        }
        const picked = remaining.splice(bestIdx, 1)[0];
        floorSeq.push(picked);
        cursor = picked.point!;
      }

      const startOfFloor = assembled.length > 0 ? assembled[assembled.length - 1].point! : startCursor;
      const polished = runTwoOpt(floorSeq, startOfFloor, getRoute);
      assembled.push(...polished);
      cursor = polished[polished.length - 1]?.point ?? cursor;
    }

    const candEval = evaluateOrder(assembled, startCursor, getRoute);
    const better =
      candEval.meters < bestEval.meters ||
      (candEval.meters === bestEval.meters && candEval.transitions < bestEval.transitions);
    if (better) {
      bestOrder = assembled;
      bestEval = candEval;
    }
  }

  // Also test global 2-opt polish on best floor-clustered sequence
  const globalPolished = runTwoOpt(bestOrder, startCursor, getRoute);
  const globalEval = evaluateOrder(globalPolished, startCursor, getRoute);
  if (
    globalEval.meters < bestEval.meters ||
    (globalEval.meters === bestEval.meters && globalEval.transitions < bestEval.transitions)
  ) {
    bestOrder = globalPolished;
  }

  return [...bestOrder, ...unmapped];
}

function cleanSplitSupersetIds(exercises: HevyRoutineExercise[]): HevyRoutineExercise[] {
  return exercises.map((ex, idx) => {
    if (typeof ex.superset_id !== 'number') {
      return { ...ex, index: idx };
    }
    const prevSame = idx > 0 && exercises[idx - 1].superset_id === ex.superset_id;
    const nextSame = idx < exercises.length - 1 && exercises[idx + 1].superset_id === ex.superset_id;
    return {
      ...ex,
      index: idx,
      superset_id: prevSame || nextSame ? ex.superset_id : null,
    };
  });
}

export function optimizeRoutineOrderForGym(params: {
  routine: HevyRoutine;
  gym: GymSpec;
  templates: readonly HevyExerciseTemplate[];
  keepCompoundsFirst?: boolean;
}): RoutineOptimizationResult {
  const { routine, gym, templates, keepCompoundsFirst = false } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const allEntries = getAllStations(gym);
  const allStations = allEntries.map((entry) => entry.station);
  const levelByStationId = new Map(allEntries.map((entry) => [entry.station.id, entry.level]));

  const entryPoint = resolveEntryPoint(gym);
  const getRoute = buildRouteCache(gym);

  const nodes: ResolvedRoutineNode[] = routine.exercises.map((exercise, idx) => {
    const station = matchExerciseToStation(
      exercise as unknown as HevyWorkoutExercise,
      allStations,
      templatesById,
    );
    const level = station ? (levelByStationId.get(station.id) ?? null) : null;
    const point: LevelPoint | null =
      station && level
        ? { levelId: level.id, ...findStationStandTile(level, station) }
        : null;
    return {
      originalIndex: idx,
      exercise,
      station,
      level,
      point,
      isHeavyCompound: isHeavyBarbellCompound(
        exercise,
        station,
        templatesById.get(exercise.exercise_template_id),
      ),
    };
  });

  const originalEval = evaluateOrder(nodes, entryPoint, getRoute);

  let candidateNodes: ResolvedRoutineNode[];
  if (keepCompoundsFirst) {
    const compounds = nodes.filter((n) => n.isHeavyCompound);
    const accessories = nodes.filter((n) => !n.isHeavyCompound);
    const optCompounds = optimizePartition(compounds, entryPoint, getRoute);
    const midCursor =
      [...optCompounds].reverse().find((n) => n.point !== null)?.point ?? entryPoint;
    const optAccessories = optimizePartition(accessories, midCursor, getRoute);
    candidateNodes = [...optCompounds, ...optAccessories];
  } else {
    candidateNodes = optimizePartition(nodes, entryPoint, getRoute);
  }

  const candidateEval = evaluateOrder(candidateNodes, entryPoint, getRoute);
  const shouldAdopt =
    candidateEval.meters < originalEval.meters ||
    (candidateEval.meters === originalEval.meters &&
      candidateEval.transitions < originalEval.transitions);

  const finalNodes = shouldAdopt ? candidateNodes : nodes;
  const finalEval = shouldAdopt ? candidateEval : originalEval;

  const optimizedExercises = cleanSplitSupersetIds(finalNodes.map((n) => n.exercise));

  const createInput: CreateRoutineInput = {
    title: routine.title,
    folder_id: routine.folder_id ?? null,
    notes: routine.notes ?? null,
    exercises: optimizedExercises.map((ex) => ({
      exercise_template_id: ex.exercise_template_id,
      superset_id: ex.superset_id ?? null,
      rest_seconds: ex.rest_seconds ?? null,
      notes: ex.notes ?? null,
      sets: ex.sets.map((s) => ({
        type: s.type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        distance_meters: s.distance_meters,
        duration_seconds: s.duration_seconds,
        rpe: s.rpe ?? null,
      })),
    })),
  };

  return {
    routineId: routine.id,
    routineTitle: routine.title,
    gymId: gym.id,
    originalMeters: originalEval.meters,
    optimizedMeters: finalEval.meters,
    savedMeters: Math.max(0, originalEval.meters - finalEval.meters),
    originalFloorTransitions: originalEval.transitions,
    optimizedFloorTransitions: finalEval.transitions,
    savedFloorTransitions: Math.max(0, originalEval.transitions - finalEval.transitions),
    originalOrder: routine.exercises.map((ex) => ex.exercise_template_id),
    optimizedOrder: optimizedExercises.map((ex) => ex.exercise_template_id),
    optimizedExercises,
    createInput,
  };
}

function pickBestTemplateForStation(
  station: GymStation,
  templates: readonly HevyExerciseTemplate[],
  usedTemplateIds: ReadonlySet<string>,
): HevyExerciseTemplate | null {
  const def = STATION_BY_KIND[station.kind];
  const explicitIds = new Set(station.hevyBinding?.templateIds ?? []);
  const customKeywords = (station.hevyBinding?.keywords ?? []).map(normalize).filter(Boolean);
  const defaultKeywords = def.defaultKeywords.map(normalize).filter(Boolean);
  const customEq = (station.hevyBinding?.equipment ?? []).map(normalize).filter(Boolean);
  const defaultEq = def.defaultEquipment.map(normalize).filter(Boolean);

  let bestTemplate: HevyExerciseTemplate | null = null;
  let bestScore = 0;

  for (const tpl of templates) {
    const titleLower = normalize(tpl.title);
    const eqLower = normalize(tpl.equipment);
    let score = 0;

    if (explicitIds.has(tpl.id)) {
      score = 1000;
    } else {
      for (const kw of customKeywords) {
        if (titleLower.includes(kw)) {
          score = Math.max(score, 600 + kw.length);
        }
      }
      if (score === 0) {
        for (const kw of defaultKeywords) {
          if (titleLower.includes(kw)) {
            score = Math.max(score, 400 + kw.length);
          }
        }
      }
      if (score === 0 && eqLower) {
        if (customEq.includes(eqLower)) {
          score = 220;
        } else if (defaultEq.includes(eqLower)) {
          score = 150;
        }
      }
    }

    if (score === 0) continue;

    // Slightly prefer unused templates so clicking two similar stations adds variety
    const adjustedScore = usedTemplateIds.has(tpl.id) ? score - 25 : score;
    if (
      adjustedScore > bestScore ||
      (adjustedScore === bestScore &&
        bestTemplate !== null &&
        tpl.title.localeCompare(bestTemplate.title) < 0)
    ) {
      bestScore = adjustedScore;
      bestTemplate = tpl;
    }
  }

  return bestTemplate;
}

function defaultSetsForTemplate(
  template: HevyExerciseTemplate,
): CreateRoutineInput['exercises'][number]['sets'] {
  if (template.type === 'distance_duration') {
    return [
      { type: 'normal', weight_kg: null, reps: null, distance_meters: 500, duration_seconds: 120 },
      { type: 'normal', weight_kg: null, reps: null, distance_meters: 500, duration_seconds: 120 },
    ];
  }
  if (template.type === 'duration') {
    return [
      { type: 'normal', weight_kg: null, reps: null, distance_meters: null, duration_seconds: 180 },
      { type: 'normal', weight_kg: null, reps: null, distance_meters: null, duration_seconds: 180 },
    ];
  }
  if (template.type === 'bodyweight_reps') {
    return [
      { type: 'normal', weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null },
      { type: 'normal', weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null },
      { type: 'normal', weight_kg: null, reps: 10, distance_meters: null, duration_seconds: null },
    ];
  }
  return [
    { type: 'normal', weight_kg: null, reps: 8, distance_meters: null, duration_seconds: null },
    { type: 'normal', weight_kg: null, reps: 8, distance_meters: null, duration_seconds: null },
    { type: 'normal', weight_kg: null, reps: 8, distance_meters: null, duration_seconds: null },
  ];
}

export function buildRoutineFromStationPath(params: {
  title: string;
  stationIds: readonly string[];
  gym: GymSpec;
  templates: readonly HevyExerciseTemplate[];
  autoSupersetMaxMeters?: number;
}): StationPathRoutineResult {
  const { title, stationIds, gym, templates, autoSupersetMaxMeters = 6 } = params;
  const allEntries = getAllStations(gym);
  const entryById = new Map(allEntries.map((entry) => [entry.station.id, entry]));

  const skippedStationIds: string[] = [];
  const unmatchedStationIds: string[] = [];
  const usedTemplateIds = new Set<string>();

  const selected: Array<{
    level: GymLevel;
    station: GymStation;
    template: HevyExerciseTemplate;
    standPoint: LevelPoint;
  }> = [];

  for (const stationId of stationIds) {
    const found = entryById.get(stationId);
    if (!found || !STATION_BY_KIND[found.station.kind].isEquipment) {
      skippedStationIds.push(stationId);
      continue;
    }

    const template = pickBestTemplateForStation(found.station, templates, usedTemplateIds);
    if (!template) {
      unmatchedStationIds.push(stationId);
      continue;
    }

    usedTemplateIds.add(template.id);
    const stand = findStationStandTile(found.level, found.station);
    selected.push({
      level: found.level,
      station: found.station,
      template,
      standPoint: { levelId: found.level.id, x: stand.x, y: stand.y },
    });
  }

  const steps: StationPathRoutineStep[] = [];
  const exercises: CreateRoutineInput['exercises'] = [];
  let totalMeters = 0;
  let floorTransitions = 0;
  let floorsClimbed = 0;
  let nextSupersetId = 1;
  let supersetCount = 0;

  // Compute routes between consecutive selected stations (and from entry to first station)
  let cursor = resolveEntryPoint(gym);

  for (let i = 0; i < selected.length; i++) {
    const curr = selected[i];
    const route = findMultiFloorRoute(gym, cursor, curr.standPoint);
    totalMeters += route.estimatedMeters;
    floorTransitions += route.transitions.length;
    floorsClimbed += route.floorsClimbed;

    const stationLabel = curr.station.label ?? STATION_BY_KIND[curr.station.kind].name;
    steps.push({
      index: i,
      stationId: curr.station.id,
      stationLabel,
      stationKind: curr.station.kind,
      levelId: curr.level.id,
      levelCode: curr.level.code,
      templateId: curr.template.id,
      templateTitle: curr.template.title,
      supersetId: null,
      metersFromPrevious: route.estimatedMeters,
      crossFloorFromPrevious: route.transitions.length > 0,
    });

    exercises.push({
      exercise_template_id: curr.template.id,
      superset_id: null,
      rest_seconds: curr.template.type === 'weight_reps' ? 120 : 90,
      notes: `${curr.level.code} · ${stationLabel}`,
      sets: defaultSetsForTemplate(curr.template),
    });

    cursor = curr.standPoint;
  }

  // Auto-pair adjacent stations within autoSupersetMaxMeters on the same floor into tidy 2-exercise supersets.
  for (let i = 1; i < selected.length; i++) {
    const prev = selected[i - 1];
    const curr = selected[i];
    if (steps[i - 1].supersetId !== null) continue;
    if (prev.level.id !== curr.level.id) continue;
    if (prev.station.id === curr.station.id) continue;

    if (steps[i].metersFromPrevious <= autoSupersetMaxMeters) {
      const sid = nextSupersetId++;
      steps[i - 1].supersetId = sid;
      steps[i].supersetId = sid;
      exercises[i - 1].superset_id = sid;
      exercises[i].superset_id = sid;
      supersetCount += 1;
    }
  }

  const createInput: CreateRoutineInput = {
    title: title.trim() || `${gym.name} Floorplan Route`,
    folder_id: null,
    notes: `Built from ${gym.name} floorplan path (${steps.length} stations · ${totalMeters}m · ${floorTransitions} floor transition${floorTransitions === 1 ? '' : 's'})`,
    exercises,
  };

  return {
    gymId: gym.id,
    createInput,
    steps,
    skippedStationIds,
    unmatchedStationIds,
    totalMeters,
    floorTransitions,
    floorsClimbed,
    supersetCount,
  };
}
