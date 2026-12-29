import {
  computeSingleLevelTransform,
  type DesirePathFlowRibbon,
  type MuscleTerritoryOverlay,
  type StationCongestionOverlay,
  type SupersetArc,
  type TopDownTheme,
} from '@/components/gym/topdown/renderer';
import { RECIPES, BASE_LIGHT, type LightingMix } from '@/components/gym/voxel/lighting';
import type { ArtDirection } from '@/components/gym/voxel/materials';
import { estimateGymCongestion } from '@/lib/gym/compatibility';
import { projectWorkoutsOntoGym, type GymHevyProjection, type HeatmapMetric } from '@/lib/gym/mapper';
import { computeSimsStatus, DEFAULT_LIFTER_APPEARANCE, type LifterAppearance, type SimsStatusReport } from '@/lib/gym/motives';
import { createAmbientNpcs, type AmbientNpc } from '@/lib/gym/npcSim';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildWorkoutReplay, type WorkoutReplay } from '@/lib/gym/replay';
import { getDefaultLevel, getLevelById, toGymScene, type GymLevel, type GymSpec } from '@/lib/gym/schema';
import { auditSupersets, computeSeriesSpatialSummary } from '@/lib/gym/spatialMetrics';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import type { LabSnapshot } from '@/lib/hevy/types';

export type RenderProbeView = 'plan' | 'cutaway';
export type RenderProbeOverlay = 'desire' | 'muscle' | 'superset' | 'congestion' | 'greyscale' | 'replay';

export interface RenderProbeConfig {
  presetId: string;
  view: RenderProbeView;
  floorId: string;
  allFloors: boolean;
  planTheme: TopDownTheme;
  cutawayDirection: ArtDirection;
  lightingRecipe: string;
  heatmapMetric: HeatmapMetric;
  overlays: readonly RenderProbeOverlay[];
  selectedStationId: string | null;
  focus: string | null;
  zoom: number;
  panX: number | null;
  panY: number | null;
  width: number;
  height: number;
  dpr: number;
  timeSec: number;
  replayProgress: number;
  yawDeg: number;
  npcs: boolean;
}

export interface DeterministicProbeState {
  config: RenderProbeConfig;
  snapshot: LabSnapshot;
  gym: GymSpec;
  level: GymLevel;
  projection: GymHevyProjection;
  desirePathRibbons: DesirePathFlowRibbon[];
  muscleTerritories: MuscleTerritoryOverlay | null;
  supersetArcs: SupersetArc[];
  congestionOverlay: StationCongestionOverlay | null;
  replay: WorkoutReplay | null;
  simsStatus: SimsStatusReport;
  playerAppearance: LifterAppearance;
  ambientNpcs: AmbientNpc[];
  lightingMix: LightingMix;
  resolvedPan: { panX: number; panY: number };
  focusTile: { x: number; y: number } | null;
  stateHash: string;
}

const VALID_ART_DIRECTIONS = new Set<ArtDirection>(['club', 'storybook', 'print', 'toy', 'dusk']);
const VALID_HEATMAPS = new Set<HeatmapMetric>(['tonnage', 'sets', 'visits', 'recency', 'off']);
const VALID_OVERLAYS = new Set<RenderProbeOverlay>([
  'desire',
  'muscle',
  'superset',
  'congestion',
  'greyscale',
  'replay',
]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function parseNumber(raw: string | null | undefined, fallback: number, min: number, max: number): number {
  if (raw == null || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback;
}

function parseOptionalNumber(raw: string | null | undefined): number | null {
  if (raw == null || raw === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function fnv1aHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hi = (h2 >>> 0).toString(16).padStart(8, '0');
  const lo = (h1 >>> 0).toString(16).padStart(8, '0');
  return `${hi}${lo}`;
}

export function parseRenderProbeConfig(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): RenderProbeConfig {
  const get = (key: string): string | null => {
    if (input instanceof URLSearchParams) {
      return input.get(key);
    }
    const raw = input[key];
    if (Array.isArray(raw)) return raw[0] ?? null;
    return raw ?? null;
  };

  const presetId = get('preset') || PRESET_GYMS[0].id;
  const viewRaw = get('view');
  const view: RenderProbeView = viewRaw === 'cutaway' ? 'cutaway' : 'plan';
  const floorParam = get('floor') || 'gf';
  const allFloors = floorParam === 'all' || get('allFloors') === '1';
  const floorId = floorParam === 'all' ? 'gf' : floorParam;

  const themeParam = get('theme');
  const planTheme: TopDownTheme = themeParam === 'blueprint' ? 'blueprint' : 'print';

  const dirParam = (get('direction') || themeParam || 'club') as ArtDirection;
  const cutawayDirection: ArtDirection = VALID_ART_DIRECTIONS.has(dirParam) ? dirParam : 'club';

  const lightingRecipe = get('fx') || 'original';

  const heatmapRaw = (get('heatmap') || 'tonnage') as HeatmapMetric;
  const heatmapMetric: HeatmapMetric = VALID_HEATMAPS.has(heatmapRaw) ? heatmapRaw : 'tonnage';

  const overlayRaw = get('overlays') || '';
  const overlays = overlayRaw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is RenderProbeOverlay => VALID_OVERLAYS.has(s as RenderProbeOverlay));

  const selectedStationId = get('station') || null;
  const focus = get('focus') || null;
  const zoom = parseNumber(get('zoom'), 1.0, 0.4, 5.0);
  const panX = parseOptionalNumber(get('panX'));
  const panY = parseOptionalNumber(get('panY'));
  const width = Math.round(parseNumber(get('width'), 1280, 320, 2560));
  const height = Math.round(parseNumber(get('height'), 820, 240, 2048));
  const dpr = parseNumber(get('dpr'), 2, 1, 2);
  const timeSec = parseNumber(get('t'), 0, 0, 3600);
  const replayProgress = parseNumber(get('replayProgress'), 0.42, 0, 1);
  const yawDeg = parseNumber(get('yaw'), 45, -360, 360);
  const npcs = get('npcs') !== '0';

  return {
    presetId,
    view,
    floorId,
    allFloors,
    planTheme,
    cutawayDirection,
    lightingRecipe,
    heatmapMetric,
    overlays,
    selectedStationId,
    focus,
    zoom,
    panX,
    panY,
    width,
    height,
    dpr,
    timeSec,
    replayProgress,
    yawDeg,
    npcs,
  };
}

export function resolveFocusTile(level: GymLevel, focus: string | null): { x: number; y: number } | null {
  if (!focus) return null;

  // Direct numeric tile coordinates: "tile:3.5,2.0"
  if (focus.startsWith('tile:')) {
    const parts = focus.slice(5).split(',').map(Number);
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return { x: parts[0], y: parts[1] };
    }
  }

  // Exact station ID match
  const byId = level.stations.find((s) => s.id === focus);
  if (byId) return { x: byId.x + 0.5, y: byId.y + 0.5 };

  // Semantic architectural focus shortcuts for repeatable pixel-peeping
  switch (focus) {
    case 'rack-1': {
      const rack = level.stations.find((s) => s.kind === 'power_rack');
      return rack ? { x: rack.x + 0.5, y: rack.y + 0.5 } : { x: 2, y: 1.5 };
    }
    case 'pool': {
      const pool = level.stations.find((s) => s.kind === 'lap_pool');
      return pool ? { x: pool.x + 0.5, y: pool.y - 0.5 } : { x: 4.5, y: 2.8 };
    }
    case 'sauna': {
      const sauna = level.stations.find((s) => s.kind === 'sauna_bench');
      return sauna ? { x: sauna.x + 1, y: sauna.y + 1 } : { x: 11, y: 2 };
    }
    case 'reception': {
      const desk = level.stations.find((s) => s.kind === 'front_desk' || s.kind === 'espresso_bar');
      return desk ? { x: desk.x + 1.5, y: desk.y + 0.5 } : { x: 4.5, y: 8.2 };
    }
    case 'turf': {
      return { x: Math.max(0, level.grid.width - 2.5), y: 2.5 };
    }
    case 'exterior-tree': {
      return { x: -0.6, y: -0.5 };
    }
    case 'car-park': {
      return { x: 4.5, y: -1.1 };
    }
    case 'changing': {
      return { x: 4.5, y: 8.2 };
    }
    case 'center': {
      return { x: level.grid.width * 0.5, y: level.grid.height * 0.5 };
    }
    default:
      return null;
  }
}

export function resolvePlanFocusPan(params: {
  gym: GymSpec;
  level: GymLevel;
  focusTile: { x: number; y: number } | null;
  zoom: number;
  width: number;
  height: number;
  explicitPanX: number | null;
  explicitPanY: number | null;
}): { panX: number; panY: number } {
  if (params.explicitPanX !== null || params.explicitPanY !== null) {
    return {
      panX: params.explicitPanX ?? 0,
      panY: params.explicitPanY ?? 0,
    };
  }
  if (!params.focusTile || params.zoom <= 1.001) {
    return { panX: 0, panY: 0 };
  }

  const hasSiteApron =
    params.level.elevation === 0 && (params.gym.theme?.surroundings ?? 'retail_carpark') !== 'minimal';

  const base = computeSingleLevelTransform({
    width: params.width,
    height: params.height,
    gridWidth: params.level.grid.width,
    gridHeight: params.level.grid.height,
    levelId: params.level.id,
    hasSiteApron,
    zoom: params.zoom,
    panX: 0,
    panY: 0,
  });

  const targetScreenX = base.originX + params.focusTile.x * base.tilePx;
  const targetScreenY = base.originY + params.focusTile.y * base.tilePx;

  return {
    panX: Math.round((params.width * 0.5 - targetScreenX) * 100) / 100,
    panY: Math.round((params.height * 0.5 - targetScreenY) * 100) / 100,
  };
}

export function buildDeterministicProbeState(config: RenderProbeConfig): DeterministicProbeState {
  const snapshot = buildDemoSnapshot();
  const gym = PRESET_GYMS.find((g) => g.id === config.presetId) ?? PRESET_GYMS[0];
  const level = gym.levels.some((l) => l.id === config.floorId)
    ? getLevelById(gym, config.floorId)
    : getDefaultLevel(gym);

  const projection = projectWorkoutsOntoGym({
    gym,
    workouts: snapshot.workouts,
    templates: snapshot.exerciseTemplates,
  });

  const overlaySet = new Set(config.overlays);

  const desirePathRibbons: DesirePathFlowRibbon[] = overlaySet.has('desire')
    ? computeSeriesSpatialSummary({
        gym,
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
      }).topTransitions.map((tr) => ({
        fromStationId: tr.fromStationId,
        toStationId: tr.toStationId,
        occurrences: tr.count,
        crossFloor: tr.crossFloor,
      }))
    : [];

  let muscleTerritories: MuscleTerritoryOverlay | null = null;
  if (overlaySet.has('muscle')) {
    const templatesById = new Map(snapshot.exerciseTemplates.map((t) => [t.id, t]));
    const map: MuscleTerritoryOverlay = {};
    for (const [stationId, stats] of Object.entries(projection.byStationId)) {
      const counts = new Map<string, number>();
      for (const ex of stats.topExercises) {
        const muscle = templatesById.get(ex.templateId)?.primary_muscle_group?.trim();
        if (muscle) counts.set(muscle, (counts.get(muscle) ?? 0) + ex.sets);
      }
      let bestMuscle = '';
      let bestSets = 0;
      for (const [muscle, sets] of counts.entries()) {
        if (sets > bestSets) {
          bestMuscle = muscle;
          bestSets = sets;
        }
      }
      if (bestMuscle && bestSets > 0) {
        map[stationId] = { muscleGroup: bestMuscle, sets: bestSets };
      }
    }
    muscleTerritories = map;
  }

  const supersetArcs: SupersetArc[] = overlaySet.has('superset')
    ? (() => {
        const primary = auditSupersets({
          gym,
          exercises: snapshot.routines[0]?.exercises ?? [],
          templates: snapshot.exerciseTemplates,
        });
        const fallback =
          primary.pairs.length > 0
            ? primary
            : auditSupersets({
                gym,
                exercises: snapshot.workouts[0]?.exercises ?? [],
                templates: snapshot.exerciseTemplates,
              });
        return fallback.pairs.map((p) => ({
          fromStationId: p.fromStationId,
          toStationId: p.toStationId,
          supersetId: p.supersetId,
          crossFloor: p.crossFloor,
          walkMeters: p.estimatedMeters,
        }));
      })()
    : [];

  let congestionOverlay: StationCongestionOverlay | null = null;
  if (overlaySet.has('congestion')) {
    const estimate = estimateGymCongestion({ gym, dayKind: 'weekday', hour: 18 });
    const map: StationCongestionOverlay = {};
    for (const [stationId, entry] of Object.entries(estimate.byStationId)) {
      const band =
        entry.occupancy >= 0.78
          ? 'peak'
          : entry.occupancy >= 0.56
            ? 'busy'
            : entry.occupancy >= 0.34
              ? 'moderate'
              : 'quiet';
      map[stationId] = {
        occupancyProbability: entry.occupancy,
        band,
      };
    }
    congestionOverlay = map;
  }

  const replay = overlaySet.has('replay') && snapshot.workouts[0]
    ? buildWorkoutReplay({
        gym,
        workout: snapshot.workouts[0],
        templates: snapshot.exerciseTemplates,
      })
    : null;

  const simsStatus = computeSimsStatus(snapshot);
  const scene = toGymScene(gym, level.id);
  const ambientNpcs = config.npcs ? createAmbientNpcs(scene) : [];

  const recipe = RECIPES.find(
    (r) => r.name.toLowerCase().replace(/\s+/g, '-') === config.lightingRecipe.toLowerCase(),
  );
  const lightingMix = recipe ? recipe.mix : BASE_LIGHT;

  const focusTile = resolveFocusTile(level, config.focus);
  const resolvedPan = resolvePlanFocusPan({
    gym,
    level,
    focusTile,
    zoom: config.zoom,
    width: config.width,
    height: config.height,
    explicitPanX: config.panX,
    explicitPanY: config.panY,
  });

  const hashPayload = JSON.stringify({
    gymId: gym.id,
    schemaVersion: gym.schemaVersion,
    levelId: level.id,
    stationCount: level.stations.length,
    workoutCount: snapshot.workouts.length,
    matchedExercisesCount: projection.matchedExercisesCount,
    maxTonnageKg: projection.maxTonnageKg,
    config,
    resolvedPan,
  });

  return {
    config,
    snapshot,
    gym,
    level,
    projection,
    desirePathRibbons,
    muscleTerritories,
    supersetArcs,
    congestionOverlay,
    replay,
    simsStatus,
    playerAppearance: DEFAULT_LIFTER_APPEARANCE,
    ambientNpcs,
    lightingMix,
    resolvedPan,
    focusTile,
    stateHash: fnv1aHex(hashPayload),
  };
}
