import type { HevyExerciseTemplate, HevyWorkout, HevyWorkoutExercise } from '@/lib/hevy/types';
import { matchExerciseToStation } from './mapper';
import {
  findMultiFloorRoute,
  findStationStandTile,
  isTileWalkable,
  METERS_PER_FLOOR_CLIMB,
  METERS_PER_TILE,
  type FloorTransition,
  type GridPoint,
  type LevelPoint,
  type MultiFloorRoute,
} from './pathfinding';
import {
  getAllStations,
  getDefaultLevel,
  type GymLevel,
  type GymSpec,
  type GymStation,
  type LevelConnectorKind,
} from './schema';

export interface ReplayStep {
  index: number;
  levelId: string;
  station: GymStation;
  standTile: GridPoint;
  exercise: HevyWorkoutExercise;
  routeFromPrevious: MultiFloorRoute;
  pathFromPrevious: GridPoint[];
  summaryText: string;
  weightUnits: number;
}

export interface ReplaySegment {
  kind: 'walk' | 'transfer' | 'train';
  levelId: string;
  toLevelId?: string;
  connectorKind?: LevelConnectorKind;
  startT: number;
  endT: number;
  stepIndex: number;
  stationId: string;
  path: GridPoint[];
  label: string;
}

export interface WorkoutReplay {
  workoutId: string;
  workoutTitle: string;
  steps: ReplayStep[];
  segments: ReplaySegment[];
  totalTilesWalked: number;
  floorsClimbed: number;
  floorTransitions: FloorTransition[];
  estimatedMetersWalked: number;
}

export interface AvatarFrameState {
  levelId: string;
  x: number;
  y: number;
  mode: 'idle' | 'walk' | 'transfer' | 'train';
  activeStationId: string | null;
  speechBubble: string | null;
  stepIndex: number;
  facingLeft: boolean;
}

function summarizeExercise(exercise: HevyWorkoutExercise): string {
  const working = exercise.sets.filter((s) => s.type !== 'warmup');
  const sets = working.length > 0 ? working : exercise.sets;
  if (sets.length === 0) return exercise.title;
  const heaviest = sets.reduce((best, s) =>
    (s.weight_kg ?? 0) > (best.weight_kg ?? 0) ? s : best,
  );
  const weightPart = heaviest.weight_kg ? `${heaviest.weight_kg}kg` : 'BW';
  const repPart = heaviest.reps ? `×${heaviest.reps}` : '';
  return `${exercise.title} · ${sets.length}s ${weightPart}${repPart}`;
}

function resolveEntryPoint(level: GymLevel): LevelPoint {
  const gate = level.stations.find((s) => s.kind === 'turnstile_gate');
  if (gate && isTileWalkable(level, gate.x, gate.y)) {
    return { levelId: level.id, x: gate.x, y: gate.y };
  }

  const desk = level.stations.find((s) => s.kind === 'front_desk');
  if (desk) {
    const stand = findStationStandTile(level, desk);
    return { levelId: level.id, x: stand.x, y: stand.y };
  }

  const defaultX = Math.min(level.grid.width - 1, Math.max(0, Math.floor(level.grid.width / 2)));
  const defaultY = level.grid.height - 1;
  if (isTileWalkable(level, defaultX, defaultY)) {
    return { levelId: level.id, x: defaultX, y: defaultY };
  }

  for (let y = level.grid.height - 1; y >= 0; y--) {
    for (let x = 0; x < level.grid.width; x++) {
      if (isTileWalkable(level, x, y)) {
        return { levelId: level.id, x, y };
      }
    }
  }

  return { levelId: level.id, x: defaultX, y: defaultY };
}

export function buildWorkoutReplay(params: {
  gym: GymSpec;
  workout: HevyWorkout;
  templates: readonly HevyExerciseTemplate[];
}): WorkoutReplay {
  const { gym, workout, templates } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const levelsById = new Map(gym.levels.map((l) => [l.id, l]));

  const allEntries = getAllStations(gym);
  const allStations = allEntries.map((entry) => entry.station);
  const levelByStationId = new Map(allEntries.map((entry) => [entry.station.id, entry.level]));

  const defaultLevel = getDefaultLevel(gym);
  let cursor: LevelPoint = resolveEntryPoint(defaultLevel);

  const steps: ReplayStep[] = [];
  const floorTransitions: FloorTransition[] = [];
  let totalTilesWalked = 0;
  let floorsClimbed = 0;

  for (const exercise of workout.exercises) {
    const station = matchExerciseToStation(exercise, allStations, templatesById);
    if (!station) continue;
    const targetLevel = levelByStationId.get(station.id);
    if (!targetLevel) continue;

    const standTile = findStationStandTile(targetLevel, station);
    const route = findMultiFloorRoute(gym, cursor, {
      levelId: targetLevel.id,
      x: standTile.x,
      y: standTile.y,
    });

    totalTilesWalked += route.totalHorizontalTiles;
    floorsClimbed += route.floorsClimbed;
    floorTransitions.push(...route.transitions);

    const lastLegPath = route.legs[route.legs.length - 1]?.path ?? [standTile];

    steps.push({
      index: steps.length,
      levelId: targetLevel.id,
      station,
      standTile,
      exercise,
      routeFromPrevious: route,
      pathFromPrevious: lastLegPath,
      summaryText: summarizeExercise(exercise),
      weightUnits: Math.max(2, exercise.sets.length),
    });

    cursor = { levelId: targetLevel.id, x: standTile.x, y: standTile.y };
  }

  // Allocate normalized timeline duration [0..1] across walk, transfer, and train segments.
  const rawSegments: Array<Omit<ReplaySegment, 'startT' | 'endT'> & { duration: number }> = [];
  for (const step of steps) {
    const { legs, transitions } = step.routeFromPrevious;
    for (let legIdx = 0; legIdx < legs.length; legIdx++) {
      const leg = legs[legIdx];
      const nextTransition = transitions[legIdx];

      if (leg.path.length > 1) {
        const destLabel = nextTransition
          ? `Heading to ${nextTransition.connector.kind === 'elevator' ? 'lift' : 'stairs'}`
          : `Walking to ${step.station.label ?? step.exercise.title}`;
        rawSegments.push({
          kind: 'walk',
          levelId: leg.levelId,
          stepIndex: step.index,
          stationId: step.station.id,
          path: leg.path,
          label: destLabel,
          duration: Math.max(1.5, (leg.path.length - 1) * 0.65),
        });
      }

      if (nextTransition) {
        const targetCode =
          levelsById.get(nextTransition.toLevelId)?.code ?? nextTransition.toLevelId;
        const connLabel = nextTransition.connector.kind === 'elevator' ? 'Elevator' : 'Stairs';
        rawSegments.push({
          kind: 'transfer',
          levelId: nextTransition.fromLevelId,
          toLevelId: nextTransition.toLevelId,
          connectorKind: nextTransition.connector.kind,
          stepIndex: step.index,
          stationId: step.station.id,
          path: [
            { x: nextTransition.connector.x, y: nextTransition.connector.y },
            { x: nextTransition.arrivalConnector.x, y: nextTransition.arrivalConnector.y },
          ],
          label: `${connLabel} → ${targetCode}`,
          duration: Math.max(1.8, nextTransition.floorsDelta * 1.6),
        });
      }
    }

    rawSegments.push({
      kind: 'train',
      levelId: step.levelId,
      stepIndex: step.index,
      stationId: step.station.id,
      path: [step.standTile],
      label: step.summaryText,
      duration: Math.max(3, step.weightUnits * 1.15),
    });
  }

  const totalDuration = rawSegments.reduce((sum, seg) => sum + seg.duration, 0) || 1;
  let elapsed = 0;
  const segments: ReplaySegment[] = rawSegments.map((seg) => {
    const startT = elapsed / totalDuration;
    elapsed += seg.duration;
    const endT = elapsed / totalDuration;
    const built: ReplaySegment = {
      kind: seg.kind,
      levelId: seg.levelId,
      startT,
      endT,
      stepIndex: seg.stepIndex,
      stationId: seg.stationId,
      path: seg.path,
      label: seg.label,
    };
    if (seg.toLevelId !== undefined) built.toLevelId = seg.toLevelId;
    if (seg.connectorKind !== undefined) built.connectorKind = seg.connectorKind;
    return built;
  });

  return {
    workoutId: workout.id,
    workoutTitle: workout.title,
    steps,
    segments,
    totalTilesWalked,
    floorsClimbed,
    floorTransitions,
    estimatedMetersWalked: Math.round(
      totalTilesWalked * METERS_PER_TILE + floorsClimbed * METERS_PER_FLOOR_CLIMB,
    ),
  };
}

export function sampleReplayAt(replay: WorkoutReplay, progress: number): AvatarFrameState | null {
  if (replay.segments.length === 0) {
    return null;
  }

  const clamped = Math.min(1, Math.max(0, progress));
  const segment =
    replay.segments.find((seg) => clamped >= seg.startT && clamped <= seg.endT) ??
    replay.segments[replay.segments.length - 1];

  const span = Math.max(0.0001, segment.endT - segment.startT);
  const localT = Math.min(1, Math.max(0, (clamped - segment.startT) / span));

  if (segment.kind === 'transfer') {
    const arrived = localT >= 0.5;
    const point = (arrived ? segment.path[1] : segment.path[0]) ?? segment.path[0] ?? { x: 0, y: 0 };
    return {
      levelId: arrived ? (segment.toLevelId ?? segment.levelId) : segment.levelId,
      x: point.x,
      y: point.y,
      mode: 'transfer',
      activeStationId: segment.stationId,
      speechBubble: segment.label,
      stepIndex: segment.stepIndex,
      facingLeft: false,
    };
  }

  if (segment.kind === 'train' || segment.path.length <= 1) {
    const point = segment.path[0] ?? { x: 0, y: 0 };
    return {
      levelId: segment.levelId,
      x: point.x,
      y: point.y,
      mode: 'train',
      activeStationId: segment.stationId,
      speechBubble: segment.label,
      stepIndex: segment.stepIndex,
      facingLeft: false,
    };
  }

  const maxEdge = segment.path.length - 1;
  const scaled = localT * maxEdge;
  const edgeIdx = Math.min(maxEdge - 1, Math.floor(scaled));
  const edgeT = scaled - edgeIdx;
  const a = segment.path[edgeIdx];
  const b = segment.path[edgeIdx + 1];

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // In isometric projection, moving left on screen corresponds to dx - dy < 0.
  const facingLeft = dx - dy < 0;

  return {
    levelId: segment.levelId,
    x: a.x + dx * edgeT,
    y: a.y + dy * edgeT,
    mode: 'walk',
    activeStationId: segment.stationId,
    speechBubble: segment.label,
    stepIndex: segment.stepIndex,
    facingLeft,
  };
}
