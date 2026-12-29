import type { HevyExerciseTemplate, HevyWorkout, HevyWorkoutExercise } from '@/lib/hevy/types';
import { matchExerciseToStation } from './mapper';
import { findGridPath, findStationStandTile, type GridPoint } from './pathfinding';
import type { GymSpec, GymStation } from './schema';

export interface ReplayStep {
  index: number;
  station: GymStation;
  standTile: GridPoint;
  exercise: HevyWorkoutExercise;
  pathFromPrevious: GridPoint[];
  summaryText: string;
  weightUnits: number;
}

export interface ReplaySegment {
  kind: 'walk' | 'train';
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
  estimatedMetersWalked: number;
}

export interface AvatarFrameState {
  x: number;
  y: number;
  mode: 'idle' | 'walk' | 'train';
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

export function buildWorkoutReplay(params: {
  gym: GymSpec;
  workout: HevyWorkout;
  templates: readonly HevyExerciseTemplate[];
}): WorkoutReplay {
  const { gym, workout, templates } = params;
  const templatesById = new Map(templates.map((t) => [t.id, t]));

  const entryPoint: GridPoint = {
    x: Math.min(gym.grid.width - 1, Math.max(0, Math.floor(gym.grid.width / 2))),
    y: gym.grid.height - 1,
  };

  const steps: ReplayStep[] = [];
  let cursor = entryPoint;
  let totalTilesWalked = 0;

  for (const exercise of workout.exercises) {
    const station = matchExerciseToStation(exercise, gym.stations, templatesById);
    if (!station) continue;
    const standTile = findStationStandTile(gym, station);
    const path = findGridPath(gym, cursor, standTile);
    const walked = Math.max(0, path.length - 1);
    totalTilesWalked += walked;

    steps.push({
      index: steps.length,
      station,
      standTile,
      exercise,
      pathFromPrevious: path,
      summaryText: summarizeExercise(exercise),
      weightUnits: Math.max(2, exercise.sets.length),
    });

    cursor = standTile;
  }

  // Allocate normalized timeline duration [0..1] across walk and train segments.
  const rawSegments: Array<Omit<ReplaySegment, 'startT' | 'endT'> & { duration: number }> = [];
  for (const step of steps) {
    if (step.pathFromPrevious.length > 1) {
      rawSegments.push({
        kind: 'walk',
        stepIndex: step.index,
        stationId: step.station.id,
        path: step.pathFromPrevious,
        label: `Walking to ${step.station.label ?? step.exercise.title}`,
        duration: Math.max(1.5, (step.pathFromPrevious.length - 1) * 0.65),
      });
    }
    rawSegments.push({
      kind: 'train',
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
    return {
      kind: seg.kind,
      startT,
      endT,
      stepIndex: seg.stepIndex,
      stationId: seg.stationId,
      path: seg.path,
      label: seg.label,
    };
  });

  return {
    workoutId: workout.id,
    workoutTitle: workout.title,
    steps,
    segments,
    totalTilesWalked,
    estimatedMetersWalked: Math.round(totalTilesWalked * 1.4),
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

  if (segment.kind === 'train' || segment.path.length <= 1) {
    const point = segment.path[0] ?? { x: 0, y: 0 };
    return {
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
    x: a.x + dx * edgeT,
    y: a.y + dy * edgeT,
    mode: 'walk',
    activeStationId: segment.stationId,
    speechBubble: segment.label,
    stepIndex: segment.stepIndex,
    facingLeft,
  };
}
