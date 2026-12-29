import type { HevyExerciseTemplate, HevyWorkout, HevyWorkoutExercise } from '@/lib/hevy/types';
import { FLOOR_BY_KIND, STATION_BY_KIND, STATION_CATALOG } from './catalog';
import { matchExerciseToStation } from './mapper';
import { findGridPath, findStationStandTile } from './pathfinding';
import {
  DEFAULT_GYM_THEME,
  GYM_SPEC_VERSION,
  parseGymSpec,
  type FloorKind,
  type GymDoor,
  type GymFloorTile,
  type GymLevel,
  type GymLevelConnector,
  type GymLocation,
  type GymRoom,
  type GymSpec,
  type GymStation,
  type GymTheme,
  type GymWallSegment,
  type StationKind,
  type StationVariant,
} from './schema';

const DEFAULT_SOLVER_TIMESTAMP = '2026-12-29T00:00:00.000Z';

export interface EquipmentDemandEntry {
  kind: StationKind;
  name: string;
  category: (typeof STATION_BY_KIND)[StationKind]['category'];
  visits: number;
  totalSets: number;
  workingSets: number;
  tonnageKg: number;
  recommendedCount: number;
  exerciseTitles: string[];
}

export interface EquipmentCoOccurrence {
  fromKind: StationKind;
  toKind: StationKind;
  transitions: number;
  supersetPairs: number;
  weight: number;
}

export interface UnmatchedDemandExercise {
  templateId: string;
  title: string;
  occurrences: number;
  equipment: string | null;
}

export interface WorkoutEquipmentDemandReport {
  demands: EquipmentDemandEntry[];
  coOccurrences: EquipmentCoOccurrence[];
  unmatchedExercises: UnmatchedDemandExercise[];
  totalWorkouts: number;
  totalSets: number;
  totalTonnageKg: number;
}

export interface GymLayoutSolverOptions {
  id?: string;
  name?: string;
  description?: string;
  author?: string;
  floors?: 1 | 2 | 3;
  includeWellness?: boolean;
  theme?: Partial<GymTheme>;
  location?: GymLocation;
  gridWidth?: number;
  gridHeight?: number;
  stationCounts?: Partial<Record<StationKind, number>>;
  floorOverrides?: Partial<Record<'b1' | 'gf' | 'l1', StationKind[]>>;
  createdAt?: string;
  updatedAt?: string;
}

export interface GymTopologyPromptOptions {
  gymName?: string;
  floorsHint?: number;
  walkthroughNotes?: string;
  includeExampleJson?: boolean;
}

export interface GymTopologyPromptBundle {
  systemPrompt: string;
  userPrompt: string;
  outputSchemaSummary: string;
  supportedStationKinds: StationKind[];
  supportedFloorKinds: FloorKind[];
}

export type ParseTopologyProposalResult =
  | { ok: true; source: 'json' | 'shorthand'; gym: GymSpec; warnings: string[] }
  | { ok: false; errors: string[] };

const VIRTUAL_EQUIPMENT_STATIONS: readonly GymStation[] = STATION_CATALOG.filter(
  (def) => def.isEquipment,
).map((def, idx) => ({
  id: `virtual-${def.kind}-${idx}`,
  kind: def.kind,
  x: idx % 10,
  y: Math.floor(idx / 10),
  rotation: 0,
  label: def.name,
}));

function pairKey(a: StationKind, b: StationKind): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function slugifyId(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'solved-gym';
}

function clampGridSize(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(8, Math.min(24, Math.round(value)));
}

function fillRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  kind: FloorKind,
): GymFloorTile[] {
  const tiles: GymFloorTile[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      tiles.push({ x, y, kind });
    }
  }
  return tiles;
}

export function analyzeWorkoutEquipmentDemand(
  workouts: readonly HevyWorkout[],
  templates: readonly HevyExerciseTemplate[],
): WorkoutEquipmentDemandReport {
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const demandMap = new Map<
    StationKind,
    {
      visits: number;
      totalSets: number;
      workingSets: number;
      tonnageKg: number;
      titles: Set<string>;
    }
  >();
  const coMap = new Map<
    string,
    { fromKind: StationKind; toKind: StationKind; transitions: number; supersetPairs: number }
  >();
  const unmatchedMap = new Map<string, UnmatchedDemandExercise>();

  let totalSets = 0;
  let totalTonnageKg = 0;

  const recordEdge = (a: StationKind, b: StationKind, isSuperset: boolean) => {
    if (a === b) return;
    const [fromKind, toKind] = a < b ? [a, b] : [b, a];
    const key = pairKey(fromKind, toKind);
    const existing = coMap.get(key) ?? {
      fromKind,
      toKind,
      transitions: 0,
      supersetPairs: 0,
    };
    if (isSuperset) {
      existing.supersetPairs += 1;
    } else {
      existing.transitions += 1;
    }
    coMap.set(key, existing);
  };

  for (const workout of workouts) {
    const visitedKinds = new Set<StationKind>();
    const resolvedSequence: Array<{ exercise: HevyWorkoutExercise; kind: StationKind }> = [];

    for (const exercise of workout.exercises) {
      const virtualMatch = matchExerciseToStation(
        exercise,
        VIRTUAL_EQUIPMENT_STATIONS,
        templatesById,
      );

      if (!virtualMatch) {
        const key = exercise.exercise_template_id || exercise.title;
        const prev = unmatchedMap.get(key);
        if (prev) {
          prev.occurrences += 1;
        } else {
          unmatchedMap.set(key, {
            templateId: exercise.exercise_template_id,
            title: exercise.title,
            occurrences: 1,
            equipment: templatesById.get(exercise.exercise_template_id)?.equipment ?? null,
          });
        }
        continue;
      }

      const kind = virtualMatch.kind;
      resolvedSequence.push({ exercise, kind });

      const entry = demandMap.get(kind) ?? {
        visits: 0,
        totalSets: 0,
        workingSets: 0,
        tonnageKg: 0,
        titles: new Set<string>(),
      };

      if (!visitedKinds.has(kind)) {
        visitedKinds.add(kind);
        entry.visits += 1;
      }
      entry.titles.add(exercise.title);

      let exTonnage = 0;
      for (const set of exercise.sets) {
        entry.totalSets += 1;
        totalSets += 1;
        if (set.type !== 'warmup') {
          entry.workingSets += 1;
          const weight = set.weight_kg ?? 0;
          const reps = set.reps ?? 0;
          if (weight > 0 && reps > 0) {
            exTonnage += weight * reps;
          }
        }
      }
      const roundedExTonnage = Math.round(exTonnage);
      entry.tonnageKg += roundedExTonnage;
      totalTonnageKg += roundedExTonnage;
      demandMap.set(kind, entry);
    }

    for (let i = 0; i < resolvedSequence.length - 1; i++) {
      const current = resolvedSequence[i];
      const next = resolvedSequence[i + 1];
      recordEdge(current.kind, next.kind, false);
    }

    const supersetBuckets = new Map<number, StationKind[]>();
    for (const item of resolvedSequence) {
      if (typeof item.exercise.superset_id === 'number') {
        const bucket = supersetBuckets.get(item.exercise.superset_id) ?? [];
        bucket.push(item.kind);
        supersetBuckets.set(item.exercise.superset_id, bucket);
      }
    }
    for (const bucket of supersetBuckets.values()) {
      for (let i = 0; i < bucket.length; i++) {
        for (let j = i + 1; j < bucket.length; j++) {
          recordEdge(bucket[i], bucket[j], true);
        }
      }
    }
  }

  const demands: EquipmentDemandEntry[] = Array.from(demandMap.entries())
    .map(([kind, entry]) => {
      const def = STATION_BY_KIND[kind];
      const multiUnitEligible =
        kind === 'power_rack' ||
        kind === 'bench_press' ||
        kind === 'treadmill' ||
        kind === 'rowing_machine';
      const recommendedCount =
        multiUnitEligible && (entry.workingSets >= 24 || entry.visits >= 6) ? 2 : 1;
      return {
        kind,
        name: def.name,
        category: def.category,
        visits: entry.visits,
        totalSets: entry.totalSets,
        workingSets: entry.workingSets,
        tonnageKg: entry.tonnageKg,
        recommendedCount,
        exerciseTitles: Array.from(entry.titles).sort(),
      };
    })
    .sort(
      (a, b) =>
        b.workingSets - a.workingSets ||
        b.visits - a.visits ||
        b.tonnageKg - a.tonnageKg ||
        a.kind.localeCompare(b.kind),
    );

  const coOccurrences: EquipmentCoOccurrence[] = Array.from(coMap.values())
    .map((edge) => ({
      ...edge,
      weight: edge.transitions + edge.supersetPairs * 2,
    }))
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        b.supersetPairs - a.supersetPairs ||
        a.fromKind.localeCompare(b.fromKind) ||
        a.toKind.localeCompare(b.toKind),
    );

  const unmatchedExercises = Array.from(unmatchedMap.values()).sort(
    (a, b) => b.occurrences - a.occurrences || a.title.localeCompare(b.title),
  );

  return {
    demands,
    coOccurrences,
    unmatchedExercises,
    totalWorkouts: workouts.length,
    totalSets,
    totalTonnageKg,
  };
}

const OAK_LIFTING_KINDS = new Set<StationKind>([
  'power_rack',
  'deadlift_platform',
  'bench_press',
  'incline_bench',
  'smith_machine',
  'leg_press',
]);

const CABLE_ACCESSORY_KINDS = new Set<StationKind>([
  'cable_tower',
  'cable_crossover',
  'lat_pulldown',
  'dumbbell_rack',
  'preacher_curl',
]);

const TURF_KINDS = new Set<StationKind>(['kettlebell_zone', 'pullup_rig']);
const CARDIO_KINDS = new Set<StationKind>(['treadmill', 'rowing_machine', 'bike_erg', 'ski_erg']);

interface SlotCandidate {
  x: number;
  y: number;
  zone: 'oak' | 'cable' | 'turf' | 'cardio' | 'studio' | 'wet';
  rotation: 0 | 1 | 2 | 3;
}

function buildAdjacencyLookup(
  coOccurrences: readonly EquipmentCoOccurrence[],
): Map<StationKind, Map<StationKind, number>> {
  const map = new Map<StationKind, Map<StationKind, number>>();
  for (const edge of coOccurrences) {
    if (!map.has(edge.fromKind)) map.set(edge.fromKind, new Map());
    if (!map.has(edge.toKind)) map.set(edge.toKind, new Map());
    map.get(edge.fromKind)!.set(edge.toKind, edge.weight);
    map.get(edge.toKind)!.set(edge.fromKind, edge.weight);
  }
  return map;
}

function orderByCoOccurrence(
  kinds: readonly StationKind[],
  demandByKind: ReadonlyMap<StationKind, EquipmentDemandEntry>,
  coAdj: ReadonlyMap<StationKind, ReadonlyMap<StationKind, number>>,
): StationKind[] {
  if (kinds.length <= 1) return [...kinds];

  const remaining = [...kinds];
  remaining.sort((a, b) => {
    const da = demandByKind.get(a)?.workingSets ?? 0;
    const db = demandByKind.get(b)?.workingSets ?? 0;
    return db - da || a.localeCompare(b);
  });

  const ordered: StationKind[] = [remaining.shift()!];
  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    const neighbors = coAdj.get(prev);
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const sameKindBonus = candidate === prev ? 1000 : 0;
      const coWeight = neighbors?.get(candidate) ?? 0;
      const demandScore = (demandByKind.get(candidate)?.workingSets ?? 0) * 0.01;
      const total = sameKindBonus + coWeight * 10 + demandScore;
      if (total > bestScore) {
        bestScore = total;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

function preferredZoneForKind(kind: StationKind, levelId: 'b1' | 'gf' | 'l1'): SlotCandidate['zone'] {
  if (levelId === 'b1') return 'wet';
  if (levelId === 'l1') {
    return CARDIO_KINDS.has(kind) ? 'cardio' : 'studio';
  }
  if (OAK_LIFTING_KINDS.has(kind)) return 'oak';
  if (TURF_KINDS.has(kind)) return 'turf';
  if (CABLE_ACCESSORY_KINDS.has(kind)) return 'cable';
  if (CARDIO_KINDS.has(kind)) return 'turf';
  return 'cable';
}

function variantForKind(kind: StationKind): StationVariant {
  if (kind === 'lap_pool' || kind === 'shower_stall' || kind === 'ab_mat') return 'boutique_teal';
  if (kind === 'sauna_bench' || kind === 'changing_bench' || kind === 'espresso_bar' || kind === 'front_desk') {
    return 'wood_craft';
  }
  if (CARDIO_KINDS.has(kind) || kind === 'pullup_rig' || kind === 'kettlebell_zone') {
    return 'stealth_black';
  }
  if (CABLE_ACCESSORY_KINDS.has(kind) || kind === 'leg_press' || kind === 'smith_machine') {
    return 'pro_steel';
  }
  return 'standard';
}

function placeStationsInSlots(params: {
  levelId: 'b1' | 'gf' | 'l1';
  kinds: readonly StationKind[];
  slots: readonly SlotCandidate[];
  occupied: Set<string>;
  demandByKind: ReadonlyMap<StationKind, EquipmentDemandEntry>;
  coAdj: ReadonlyMap<StationKind, ReadonlyMap<StationKind, number>>;
  idPrefix: string;
}): GymStation[] {
  const { levelId, kinds, slots, occupied, demandByKind, coAdj, idPrefix } = params;
  const orderedKinds = orderByCoOccurrence(kinds, demandByKind, coAdj);
  const placed: GymStation[] = [];
  const kindCounters = new Map<StationKind, number>();
  const lastPlacedByKind = new Map<StationKind, { x: number; y: number }>();

  for (const kind of orderedKinds) {
    const preferredZone = preferredZoneForKind(kind, levelId);
    const availableSlots = slots.filter((slot) => !occupied.has(`${slot.x},${slot.y}`));
    if (availableSlots.length === 0) break;

    const sameZoneSlots = availableSlots.filter((slot) => slot.zone === preferredZone);
    const pool = sameZoneSlots.length > 0 ? sameZoneSlots : availableSlots;

    // Choose slot closest to strongest already-placed co-occurring partner on this level.
    let anchor: { x: number; y: number } | null = lastPlacedByKind.get(kind) ?? null;
    if (!anchor) {
      const neighbors = coAdj.get(kind);
      let bestWeight = 0;
      if (neighbors) {
        for (const [partnerKind, weight] of neighbors.entries()) {
          const partnerPos = lastPlacedByKind.get(partnerKind);
          if (partnerPos && weight > bestWeight) {
            bestWeight = weight;
            anchor = partnerPos;
          }
        }
      }
    }

    let chosen = pool[0];
    if (anchor) {
      let bestDist = Number.POSITIVE_INFINITY;
      for (const slot of pool) {
        const dist = Math.abs(slot.x - anchor.x) + Math.abs(slot.y - anchor.y);
        if (dist < bestDist) {
          bestDist = dist;
          chosen = slot;
        }
      }
    }

    occupied.add(`${chosen.x},${chosen.y}`);
    const nextNum = (kindCounters.get(kind) ?? 0) + 1;
    kindCounters.set(kind, nextNum);

    const def = STATION_BY_KIND[kind];
    const totalOfKind = orderedKinds.filter((k) => k === kind).length;
    const label = totalOfKind > 1 ? `${def.name} #${nextNum}` : def.name;

    placed.push({
      id: `${idPrefix}-${levelId}-${kind.replace(/_/g, '-')}-${nextNum}`,
      kind,
      x: chosen.x,
      y: chosen.y,
      rotation: chosen.rotation,
      label,
      variant: variantForKind(kind),
    });
    lastPlacedByKind.set(kind, { x: chosen.x, y: chosen.y });
  }

  return placed;
}

function generateGridSlots(
  xMin: number,
  xMax: number,
  yRows: readonly number[],
  zone: SlotCandidate['zone'],
  rotation: 0 | 1 | 2 | 3 = 0,
): SlotCandidate[] {
  const slots: SlotCandidate[] = [];
  for (const y of yRows) {
    for (let x = xMin; x <= xMax; x += 2) {
      slots.push({ x, y, zone, rotation });
    }
  }
  return slots;
}

function buildB1Level(params: {
  width: number;
  height: number;
  idPrefix: string;
  extraKinds: readonly StationKind[];
  hasPool: boolean;
  hasSauna: boolean;
  demandByKind: ReadonlyMap<StationKind, EquipmentDemandEntry>;
  coAdj: ReadonlyMap<StationKind, ReadonlyMap<StationKind, number>>;
}): GymLevel {
  const { width, height, idPrefix, extraKinds, hasPool, hasSauna, demandByKind, coAdj } = params;
  const splitX = Math.max(6, Math.min(width - 4, width - 5));
  const splitY = Math.max(5, height - 4);
  const saunaBottomY = Math.max(3, Math.min(splitY - 1, 3));
  const stairX = Math.min(width - 3, splitX + 1);
  const liftX = Math.min(width - 1, stairX + 2);
  const coreY = height - 2;

  const floors: GymFloorTile[] = [];
  if (hasPool) {
    floors.push(...fillRect(1, 1, Math.max(2, splitX - 2), Math.max(2, splitY - 2), 'pool_water'));
  }
  floors.push(...fillRect(splitX, 0, width - 1, saunaBottomY, 'sauna_wood'));
  floors.push(...fillRect(splitX, saunaBottomY + 1, width - 1, splitY, 'wet_tile'));
  floors.push(...fillRect(0, splitY, splitX - 1, height - 1, 'tile'));
  floors.push(...fillRect(splitX, splitY + 1, width - 1, height - 1, 'tile'));

  const rooms: GymRoom[] = [
    { id: 'b1-pool', name: '25m Lap Pool', kind: 'pool', x: 0, y: 0, width: splitX, height: splitY },
    {
      id: 'b1-sauna',
      name: 'Cedar Sauna',
      kind: 'sauna',
      x: splitX,
      y: 0,
      width: width - splitX,
      height: saunaBottomY + 1,
    },
    {
      id: 'b1-showers',
      name: 'Shower Suite',
      kind: 'showers',
      x: splitX,
      y: saunaBottomY + 1,
      width: width - splitX,
      height: Math.max(1, splitY - saunaBottomY),
    },
    {
      id: 'b1-changing',
      name: 'Changing Lockers',
      kind: 'changing',
      x: 0,
      y: splitY,
      width: splitX,
      height: height - splitY,
    },
    {
      id: 'b1-core',
      name: 'Wellness Core',
      kind: 'lobby',
      x: splitX,
      y: splitY + 1,
      width: width - splitX,
      height: Math.max(1, height - splitY - 1),
    },
  ];

  const walls: GymWallSegment[] = [
    { id: 'b1-w-v', x1: splitX, y1: 0, x2: splitX, y2: height, kind: 'wet' },
    { id: 'b1-w-pool', x1: 0, y1: splitY, x2: splitX, y2: splitY, kind: 'glass' },
    { id: 'b1-w-sauna', x1: splitX, y1: saunaBottomY + 1, x2: width, y2: saunaBottomY + 1, kind: 'wet' },
    { id: 'b1-w-core', x1: splitX, y1: splitY + 1, x2: width, y2: splitY + 1, kind: 'solid' },
  ];

  const doors: GymDoor[] = [
    { id: 'b1-d-sauna', x: splitX, y: Math.min(2, saunaBottomY), orientation: 'v', kind: 'swing', swingDir: 1 },
    { id: 'b1-d-shower', x: splitX, y: Math.min(splitY - 1, saunaBottomY + 1), orientation: 'v', kind: 'open' },
    { id: 'b1-d-pool', x: Math.max(1, Math.floor(splitX / 2)), y: splitY, orientation: 'h', kind: 'double' },
    { id: 'b1-d-changing', x: splitX, y: coreY, orientation: 'v', kind: 'double' },
    { id: 'b1-d-core', x: stairX, y: splitY + 1, orientation: 'h', kind: 'swing', swingDir: -1 },
  ];

  const connectors: GymLevelConnector[] = [
    { id: 'b1-stairs', kind: 'stairs', x: stairX, y: coreY, connectsLevels: ['gf'], label: 'Main Stair' },
    { id: 'b1-lift', kind: 'elevator', x: liftX, y: coreY, connectsLevels: ['gf'], label: 'Club Lift' },
  ];

  const occupied = new Set<string>([
    `${stairX},${coreY}`,
    `${liftX},${coreY}`,
    `${stairX},${splitY + 1}`,
  ]);

  const stations: GymStation[] = [];
  const addStatic = (station: GymStation) => {
    const key = `${station.x},${station.y}`;
    if (occupied.has(key)) return;
    occupied.add(key);
    stations.push(station);
  };

  if (hasPool) {
    addStatic({
      id: `${idPrefix}-b1-lap-pool-1`,
      kind: 'lap_pool',
      x: Math.max(2, Math.floor(splitX / 2)),
      y: Math.max(2, splitY - 2),
      rotation: 0,
      label: '25m Lap Pool',
      variant: 'boutique_teal',
    });
  }

  if (hasSauna) {
    addStatic({
      id: `${idPrefix}-b1-sauna-1`,
      kind: 'sauna_bench',
      x: Math.min(width - 2, splitX + 1),
      y: 1,
      rotation: 0,
      label: 'Cedar Sauna Bench #1',
      variant: 'wood_craft',
    });
    if (splitX + 3 < width) {
      addStatic({
        id: `${idPrefix}-b1-sauna-2`,
        kind: 'sauna_bench',
        x: splitX + 3,
        y: 1,
        rotation: 0,
        label: 'Cedar Sauna Bench #2',
        variant: 'wood_craft',
      });
    }
  }

  addStatic({
    id: `${idPrefix}-b1-shower-1`,
    kind: 'shower_stall',
    x: Math.min(width - 1, splitX + 2),
    y: Math.min(splitY - 1, saunaBottomY + 1),
    rotation: 0,
    label: 'Rain Shower #1',
    variant: 'boutique_teal',
  });
  addStatic({
    id: `${idPrefix}-b1-locker-1`,
    kind: 'locker_bank',
    x: 1,
    y: height - 1,
    rotation: 2,
    label: 'Changing Lockers A',
    variant: 'pro_steel',
  });
  addStatic({
    id: `${idPrefix}-b1-locker-2`,
    kind: 'locker_bank',
    x: 3,
    y: height - 1,
    rotation: 2,
    label: 'Changing Lockers B',
    variant: 'pro_steel',
  });
  addStatic({
    id: `${idPrefix}-b1-change-1`,
    kind: 'changing_bench',
    x: Math.min(splitX - 2, 5),
    y: Math.min(height - 2, splitY + 2),
    rotation: 0,
    label: 'Oak Changing Bench',
    variant: 'wood_craft',
  });

  const nonPoolExtra = extraKinds.filter((k) => k !== 'lap_pool');
  if (nonPoolExtra.length > 0) {
    const wetSlots = generateGridSlots(1, splitX - 2, [splitY + 1], 'wet', 0);
    stations.push(
      ...placeStationsInSlots({
        levelId: 'b1',
        kinds: nonPoolExtra,
        slots: wetSlots,
        occupied,
        demandByKind,
        coAdj,
        idPrefix,
      }),
    );
  }

  return {
    id: 'b1',
    code: 'B1',
    name: 'Pool & Wellness',
    elevation: -1,
    grid: { width, height, defaultFloor: 'pool_deck' },
    floors,
    rooms,
    walls,
    doors,
    connectors,
    stations,
  };
}

function buildGFLevel(params: {
  width: number;
  height: number;
  idPrefix: string;
  kinds: readonly StationKind[];
  hasB1: boolean;
  hasL1: boolean;
  isCompactHome: boolean;
  demandByKind: ReadonlyMap<StationKind, EquipmentDemandEntry>;
  coAdj: ReadonlyMap<StationKind, ReadonlyMap<StationKind, number>>;
}): GymLevel {
  const { width, height, idPrefix, kinds, hasB1, hasL1, isCompactHome, demandByKind, coAdj } =
    params;

  const hasVerticalCore = hasB1 || hasL1;
  const splitX = isCompactHome
    ? Math.max(5, Math.floor(width * 0.55))
    : Math.max(7, Math.min(width - 4, width - 5));
  const lobbyY = isCompactHome ? height : Math.max(6, height - 3);
  const stairX = Math.min(width - 3, splitX + 1);
  const liftX = Math.min(width - 1, stairX + 2);
  const coreY = height - 2;

  const floors: GymFloorTile[] = [];
  const oakEndX = Math.max(3, splitX - 2);
  const oakEndY = Math.min(2, lobbyY - 2);
  floors.push(...fillRect(0, 0, oakEndX, oakEndY, 'wood'));
  floors.push(...fillRect(splitX, 0, width - 1, Math.max(0, lobbyY - 1), 'turf'));
  if (!isCompactHome) {
    floors.push(...fillRect(0, lobbyY, width - 1, height - 1, 'tile'));
  }

  const rooms: GymRoom[] = isCompactHome
    ? [
        { id: 'gf-strength', name: 'Strength & Lifting Bay', kind: 'strength', x: 0, y: 0, width: splitX, height },
        { id: 'gf-turf', name: 'Functional Turf', kind: 'turf', x: splitX, y: 0, width: width - splitX, height },
      ]
    : [
        {
          id: 'gf-strength',
          name: 'Oak Lifting & Cable Hall',
          kind: 'strength',
          x: 0,
          y: 0,
          width: splitX,
          height: lobbyY,
        },
        {
          id: 'gf-turf',
          name: 'Sprint Turf & Rig',
          kind: 'turf',
          x: splitX,
          y: 0,
          width: width - splitX,
          height: lobbyY,
        },
        {
          id: 'gf-reception',
          name: 'Reception & Turnstiles',
          kind: 'reception',
          x: 0,
          y: lobbyY,
          width: splitX,
          height: height - lobbyY,
        },
        {
          id: 'gf-core',
          name: 'Vertical Core',
          kind: 'lobby',
          x: splitX,
          y: lobbyY,
          width: width - splitX,
          height: height - lobbyY,
        },
      ];

  const walls: GymWallSegment[] = isCompactHome
    ? []
    : [
        { id: 'gf-w-lobby', x1: 0, y1: lobbyY, x2: splitX, y2: lobbyY, kind: 'glass' },
        { id: 'gf-w-core-v', x1: splitX, y1: lobbyY, x2: splitX, y2: height, kind: 'glass' },
        { id: 'gf-w-core-h', x1: splitX, y1: lobbyY, x2: width, y2: lobbyY, kind: 'solid' },
      ];

  const gateX = Math.max(3, Math.min(splitX - 2, Math.floor(splitX * 0.6)));
  const doors: GymDoor[] = isCompactHome
    ? []
    : [
        { id: 'gf-d-gate', x: gateX, y: lobbyY, orientation: 'h', kind: 'turnstile' },
        { id: 'gf-d-core-v', x: splitX, y: coreY, orientation: 'v', kind: 'double' },
        { id: 'gf-d-core-h', x: stairX, y: lobbyY, orientation: 'h', kind: 'double' },
      ];

  const connectsLevels: string[] = [];
  if (hasB1) connectsLevels.push('b1');
  if (hasL1) connectsLevels.push('l1');

  const connectors: GymLevelConnector[] | undefined = hasVerticalCore
    ? [
        { id: 'gf-stairs', kind: 'stairs', x: stairX, y: coreY, connectsLevels, label: 'Main Stair' },
        { id: 'gf-lift', kind: 'elevator', x: liftX, y: coreY, connectsLevels, label: 'Club Lift' },
      ]
    : undefined;

  const occupied = new Set<string>();
  if (hasVerticalCore) {
    occupied.add(`${stairX},${coreY}`);
    occupied.add(`${liftX},${coreY}`);
    occupied.add(`${stairX},${lobbyY}`);
  }
  if (!isCompactHome) {
    occupied.add(`${gateX},${lobbyY}`);
    occupied.add(`${gateX},${lobbyY - 1}`);
  }

  const stations: GymStation[] = [];
  if (!isCompactHome) {
    const deskX = Math.max(1, gateX - 3);
    const deskY = Math.min(height - 1, lobbyY + 1);
    occupied.add(`${deskX},${deskY}`);
    stations.push({
      id: `${idPrefix}-gf-front-desk-1`,
      kind: 'front_desk',
      x: deskX,
      y: deskY,
      rotation: 2,
      label: 'Check-In Reception',
      variant: 'wood_craft',
    });

    stations.push({
      id: `${idPrefix}-gf-turnstile-1`,
      kind: 'turnstile_gate',
      x: gateX,
      y: lobbyY,
      rotation: 2,
      label: 'Entry Turnstile',
      variant: 'pro_steel',
    });

    const coolerX = Math.max(0, splitX - 1);
    const coolerY = Math.max(0, lobbyY - 1);
    if (!occupied.has(`${coolerX},${coolerY}`)) {
      occupied.add(`${coolerX},${coolerY}`);
      stations.push({
        id: `${idPrefix}-gf-water-1`,
        kind: 'water_cooler',
        x: coolerX,
        y: coolerY,
        rotation: 3,
        label: 'Hydration Station',
      });
    }
  }

  // Build spacious training slots with guaranteed 1-tile walking aisles between rows & columns.
  const oakRows: number[] = [1];
  const cableRows: number[] = [];
  const maxTrainY = isCompactHome ? height - 2 : lobbyY - 2;
  for (let y = 3; y <= maxTrainY; y += 2) {
    cableRows.push(y);
  }
  if (cableRows.length === 0 && maxTrainY >= 2) {
    cableRows.push(maxTrainY);
  }
  const turfRows: number[] = [];
  for (let y = 1; y <= maxTrainY; y += 2) {
    turfRows.push(y);
  }

  const slots: SlotCandidate[] = [
    ...generateGridSlots(1, splitX - 2, oakRows, 'oak', 0),
    ...generateGridSlots(1, splitX - 2, cableRows, 'cable', 0),
    ...generateGridSlots(splitX + 1, width - 2, turfRows, 'turf', 0),
    // Overflow edge slots with aisle clearance if many stations are requested
    ...generateGridSlots(0, splitX - 1, [maxTrainY], 'cable', 0),
  ];

  // Ensure every station requested fits without overlap.
  const placedEquipment = placeStationsInSlots({
    levelId: 'gf',
    kinds,
    slots,
    occupied,
    demandByKind,
    coAdj,
    idPrefix,
  });
  stations.push(...placedEquipment);

  const level: GymLevel = {
    id: 'gf',
    code: 'GF',
    name: isCompactHome ? 'Studio Floor' : 'Reception & Strength Hall',
    elevation: 0,
    grid: { width, height, defaultFloor: 'rubber' },
    floors,
    rooms,
    stations,
  };
  if (walls.length > 0) level.walls = walls;
  if (doors.length > 0) level.doors = doors;
  if (connectors) level.connectors = connectors;
  return level;
}

function buildL1Level(params: {
  width: number;
  height: number;
  idPrefix: string;
  kinds: readonly StationKind[];
  demandByKind: ReadonlyMap<StationKind, EquipmentDemandEntry>;
  coAdj: ReadonlyMap<StationKind, ReadonlyMap<StationKind, number>>;
}): GymLevel {
  const { width, height, idPrefix, kinds, demandByKind, coAdj } = params;
  const splitX = Math.max(7, Math.min(width - 4, width - 5));
  const coreYBoundary = Math.max(5, height - 4);
  const stairX = Math.min(width - 3, splitX + 1);
  const liftX = Math.min(width - 1, stairX + 2);
  const coreY = height - 2;
  const atriumEndX = Math.min(3, Math.floor(width / 4));
  const atriumEndY = Math.min(3, coreYBoundary - 2);

  const floors: GymFloorTile[] = [
    ...fillRect(0, 0, atriumEndX, atriumEndY, 'void'),
    ...fillRect(0, atriumEndY + 1, splitX - 1, height - 1, 'wood'),
    ...fillRect(1, atriumEndY + 2, Math.min(3, splitX - 2), Math.min(height - 2, atriumEndY + 4), 'mat'),
    ...fillRect(splitX, coreYBoundary, width - 1, height - 1, 'tile'),
  ];

  const rooms: GymRoom[] = [
    {
      id: 'l1-cardio',
      name: 'Cardio Mezzanine',
      kind: 'cardio',
      x: atriumEndX + 1,
      y: 0,
      width: width - (atriumEndX + 1),
      height: coreYBoundary,
    },
    {
      id: 'l1-studio',
      name: 'Mobility Studio',
      kind: 'studio',
      x: 0,
      y: atriumEndY + 1,
      width: splitX,
      height: height - (atriumEndY + 1),
    },
    {
      id: 'l1-core',
      name: 'Mezzanine Landing',
      kind: 'lobby',
      x: splitX,
      y: coreYBoundary,
      width: width - splitX,
      height: height - coreYBoundary,
    },
  ];

  const walls: GymWallSegment[] = [
    { id: 'l1-w-atrium-v', x1: atriumEndX + 1, y1: 0, x2: atriumEndX + 1, y2: atriumEndY + 1, kind: 'glass' },
    { id: 'l1-w-atrium-h', x1: 0, y1: atriumEndY + 1, x2: atriumEndX + 1, y2: atriumEndY + 1, kind: 'glass' },
    { id: 'l1-w-core-v', x1: splitX, y1: coreYBoundary, x2: splitX, y2: height, kind: 'glass' },
    { id: 'l1-w-core-h', x1: splitX, y1: coreYBoundary, x2: width, y2: coreYBoundary, kind: 'solid' },
  ];

  const doors: GymDoor[] = [
    { id: 'l1-d-core-v', x: splitX, y: Math.min(height - 1, coreYBoundary + 1), orientation: 'v', kind: 'double' },
    { id: 'l1-d-core-h', x: stairX, y: coreYBoundary, orientation: 'h', kind: 'double' },
  ];

  const connectors: GymLevelConnector[] = [
    { id: 'l1-stairs', kind: 'stairs', x: stairX, y: coreY, connectsLevels: ['gf'], label: 'Main Stair' },
    { id: 'l1-lift', kind: 'elevator', x: liftX, y: coreY, connectsLevels: ['gf'], label: 'Club Lift' },
  ];

  const occupied = new Set<string>([
    `${stairX},${coreY}`,
    `${liftX},${coreY}`,
    `${stairX},${coreYBoundary}`,
  ]);

  const cardioRows: number[] = [];
  for (let y = 1; y <= coreYBoundary - 2; y += 2) {
    cardioRows.push(y);
  }
  if (cardioRows.length === 0) cardioRows.push(1);

  const studioRows: number[] = [];
  for (let y = atriumEndY + 2; y <= height - 2; y += 2) {
    studioRows.push(y);
  }
  if (studioRows.length === 0) studioRows.push(Math.min(height - 2, atriumEndY + 1));

  const slots: SlotCandidate[] = [
    ...generateGridSlots(atriumEndX + 2, width - 2, cardioRows, 'cardio', 0),
    ...generateGridSlots(1, splitX - 2, studioRows, 'studio', 0),
  ];

  const stations = placeStationsInSlots({
    levelId: 'l1',
    kinds,
    slots,
    occupied,
    demandByKind,
    coAdj,
    idPrefix,
  });

  return {
    id: 'l1',
    code: 'L1',
    name: 'Cardio Mezzanine & Studio',
    elevation: 1,
    grid: { width, height, defaultFloor: 'rubber' },
    floors,
    rooms,
    walls,
    doors,
    connectors,
    stations,
  };
}

function ensureReachableWalkways(gym: GymSpec): void {
  // Verify that every equipment station stand tile on every level is reachable from the level's anchor.
  for (const level of gym.levels) {
    const anchor = level.connectors?.[0]
      ? { x: level.connectors[0].x, y: level.connectors[0].y }
      : { x: Math.floor(level.grid.width / 2), y: level.grid.height - 1 };

    for (const station of level.stations) {
      const stand = findStationStandTile(level, station);
      const path = findGridPath(level, anchor, stand);
      if (path.length === 2) {
        const dist = Math.abs(anchor.x - stand.x) + Math.abs(anchor.y - stand.y);
        if (dist > 1) {
          // Clear any blocking floor tile around stand tile if needed (defensive safeguard).
          const floorIdx = level.floors.findIndex(
            (f) => f.x === stand.x && f.y === stand.y && !FLOOR_BY_KIND[f.kind].walkable,
          );
          if (floorIdx >= 0) {
            level.floors.splice(floorIdx, 1);
          }
        }
      }
    }
  }
}

export function solveGymLayoutFromWorkouts(params: {
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  options?: GymLayoutSolverOptions;
}): GymSpec {
  const { workouts, templates, options = {} } = params;
  const demandReport = analyzeWorkoutEquipmentDemand(workouts, templates);
  const demandByKind = new Map(demandReport.demands.map((d) => [d.kind, d]));
  const coAdj = buildAdjacencyLookup(demandReport.coOccurrences);

  // Build equipment list from workout demand + explicit stationCounts overrides.
  const counts = new Map<StationKind, number>();
  if (options.stationCounts && Object.keys(options.stationCounts).length > 0) {
    for (const [k, v] of Object.entries(options.stationCounts)) {
      const kind = k as StationKind;
      if (typeof v === 'number' && v > 0 && STATION_BY_KIND[kind]) {
        counts.set(kind, Math.min(6, Math.round(v)));
      }
    }
  } else if (demandReport.demands.length > 0) {
    for (const d of demandReport.demands) {
      counts.set(d.kind, d.recommendedCount);
    }
  } else {
    // Minimal starter home kit when no workouts are provided
    counts.set('power_rack', 1);
    counts.set('bench_press', 1);
    counts.set('dumbbell_rack', 1);
    counts.set('ab_mat', 1);
  }

  const distinctKinds = counts.size;
  const hasPoolDemand = (counts.get('lap_pool') ?? 0) > 0 || Boolean(options.includeWellness);
  const hasCardioDemand = Array.from(counts.keys()).some((k) => CARDIO_KINDS.has(k));

  const resolvedFloors: 1 | 2 | 3 =
    options.floors ??
    (hasPoolDemand && (hasCardioDemand || distinctKinds >= 6)
      ? 3
      : distinctKinds >= 6 || hasPoolDemand
        ? 2
        : 1);

  const hasB1 =
    resolvedFloors === 3 ||
    (resolvedFloors === 2 && (hasPoolDemand || Boolean(options.floorOverrides?.b1?.length)));
  const hasL1 =
    resolvedFloors === 3 ||
    (resolvedFloors === 2 && !hasB1);

  const isCompactHome = resolvedFloors === 1 && distinctKinds <= 5;
  const width = clampGridSize(options.gridWidth, isCompactHome ? 10 : 14);
  const height = clampGridSize(options.gridHeight, 10);

  const b1Kinds: StationKind[] = [];
  const gfKinds: StationKind[] = [];
  const l1Kinds: StationKind[] = [];

  if (options.floorOverrides) {
    if (options.floorOverrides.b1) b1Kinds.push(...options.floorOverrides.b1);
    if (options.floorOverrides.gf) gfKinds.push(...options.floorOverrides.gf);
    if (options.floorOverrides.l1) l1Kinds.push(...options.floorOverrides.l1);
  } else {
    for (const [kind, count] of counts.entries()) {
      for (let i = 0; i < count; i++) {
        if (kind === 'lap_pool' && hasB1) {
          b1Kinds.push(kind);
        } else if ((CARDIO_KINDS.has(kind) || kind === 'ab_mat') && hasL1) {
          l1Kinds.push(kind);
        } else {
          gfKinds.push(kind);
        }
      }
    }
    // If L1 exists and is empty, add a mobility mat + treadmill so mezzanine isn't bare.
    if (hasL1 && l1Kinds.length === 0) {
      l1Kinds.push('treadmill', 'ab_mat');
    }
  }

  const name =
    options.name?.trim() ||
    (resolvedFloors === 1
      ? 'Solved Home Strength Studio'
      : resolvedFloors === 2
        ? 'Solved Two-Floor Athletic Club'
        : 'Solved Three-Floor Athletic Club');
  const id = options.id?.trim() || `solved-${slugifyId(name)}`;
  const idPrefix = slugifyId(id).slice(0, 12);

  const levels: GymLevel[] = [];
  if (hasB1) {
    levels.push(
      buildB1Level({
        width,
        height,
        idPrefix,
        extraKinds: b1Kinds,
        hasPool: hasPoolDemand || b1Kinds.includes('lap_pool') || resolvedFloors === 3,
        hasSauna: true,
        demandByKind,
        coAdj,
      }),
    );
  }

  levels.push(
    buildGFLevel({
      width,
      height,
      idPrefix,
      kinds: gfKinds,
      hasB1,
      hasL1,
      isCompactHome,
      demandByKind,
      coAdj,
    }),
  );

  if (hasL1) {
    levels.push(
      buildL1Level({
        width,
        height,
        idPrefix,
        kinds: l1Kinds,
        demandByKind,
        coAdj,
      }),
    );
  }

  const theme: GymTheme = {
    ...DEFAULT_GYM_THEME,
    ...(isCompactHome
      ? { wallStyle: 'wood_panel' as const, surroundings: 'suburban_garden' as const }
      : {}),
    ...options.theme,
  };

  const amenities: string[] = [];
  if (hasB1) amenities.push('25m Lap Pool', 'Cedar Sauna', 'Showers & Lockers');
  amenities.push('Oak Lifting Zone', 'Sprint Turf');
  if (hasL1) amenities.push('Cardio Mezzanine', 'Mobility Studio');

  const createdAt = options.createdAt ?? DEFAULT_SOLVER_TIMESTAMP;
  const updatedAt = options.updatedAt ?? createdAt;

  const candidate: GymSpec = {
    schemaVersion: GYM_SPEC_VERSION,
    id,
    name,
    description:
      options.description?.trim() ||
      `Auto-solved ${levels.length}-floor gym layout generated from ${workouts.length} Hevy workouts (${demandReport.demands.length} active equipment types).`,
    author: options.author?.trim() || 'hevy-labs-layout-solver',
    createdAt,
    updatedAt,
    ...(options.location ? { location: options.location } : {}),
    theme,
    amenities,
    levels,
  };

  ensureReachableWalkways(candidate);

  const validated = parseGymSpec(candidate);
  if (!validated.ok) {
    throw new Error(`Layout solver produced invalid GymSpec: ${validated.errors.join('; ')}`);
  }

  return validated.gym;
}

export function buildGymTopologyPrompt(
  options: GymTopologyPromptOptions = {},
): GymTopologyPromptBundle {
  const supportedStationKinds = STATION_CATALOG.map((d) => d.kind);
  const supportedFloorKinds = Object.keys(FLOOR_BY_KIND) as FloorKind[];
  const gymName = options.gymName?.trim() || 'My Athletic Club';
  const floorsHint = options.floorsHint ?? 2;

  const outputSchemaSummary = [
    `schemaVersion: "${GYM_SPEC_VERSION}"`,
    'id: string (kebab-case slug), name: string, createdAt/updatedAt: ISO-8601 strings',
    'levels: non-empty array of { id, code ("B1"|"GF"|"L1"), name, elevation (-1|0|1), grid: { width: 4..24, height: 4..24, defaultFloor }, floors: [{ x, y, kind }], rooms?: [...], walls?: [{ x1, y1, x2, y2, kind: "solid"|"glass"|"wet" }], doors?: [{ x, y, orientation: "h"|"v", kind: "swing"|"double"|"turnstile"|"open" }], connectors?: [{ id, kind: "stairs"|"elevator", x, y, connectsLevels: string[] }], stations: [{ id, kind, x, y, rotation: 0|1|2|3, label?, variant? }] }',
    `Allowed StationKind: ${supportedStationKinds.join(', ')}`,
    `Allowed FloorKind: ${supportedFloorKinds.join(', ')}`,
    'Rules: all station IDs globally unique; no overlapping station coordinates; keep 1-tile walkable aisles around equipment; add reciprocal stairs/elevator connectors between adjacent levels.',
  ].join('\n');

  const systemPrompt = [
    'You are an architectural gym floorplan extractor for Hevy Labs.',
    `Convert the user's walkthrough transcript, floorplan sketch, or gym photos into a single valid GymSpec JSON document matching schemaVersion "${GYM_SPEC_VERSION}".`,
    'Output ONLY raw JSON (or a single ```json fenced block) with no commentary outside the JSON.',
    '',
    'Schema Contract:',
    outputSchemaSummary,
  ].join('\n');

  const exampleSnippet = options.includeExampleJson
    ? '\n\nMinimal shape example:\n{"schemaVersion":"0.1-beta","id":"my-club","name":"My Club","createdAt":"2026-12-29T00:00:00.000Z","updatedAt":"2026-12-29T00:00:00.000Z","levels":[{"id":"gf","code":"GF","name":"Main Floor","elevation":0,"grid":{"width":12,"height":10,"defaultFloor":"rubber"},"floors":[],"stations":[{"id":"rack-1","kind":"power_rack","x":1,"y":1,"rotation":0,"label":"Power Rack #1"}]}]}'
    : '';

  const notesBlock = options.walkthroughNotes?.trim()
    ? `\n\nWalkthrough notes / transcript:\n${options.walkthroughNotes.trim()}`
    : '\n\n[Paste your walkthrough transcript, room list, or attach gym photos here]';

  const userPrompt = [
    `Extract a ${floorsHint}-floor GymSpec ${GYM_SPEC_VERSION} layout for "${gymName}".`,
    'Map every room, interior wall, doorway, stair/elevator shaft, flooring material, and training station onto clean integer grid coordinates with walkable 1-tile aisles.',
    notesBlock,
    exampleSnippet,
  ].join('');

  return {
    systemPrompt,
    userPrompt,
    outputSchemaSummary,
    supportedStationKinds,
    supportedFloorKinds,
  };
}

interface ShorthandMatchRule {
  kind: StationKind;
  pattern: RegExp;
  defaultPluralCount: number;
  floorHint?: 'b1' | 'gf' | 'l1';
}

const SHORTHAND_RULES: readonly ShorthandMatchRule[] = [
  { kind: 'power_rack', pattern: /(\d+)?\s*(?:x\s*)?(?:power\s*racks?|squat\s*racks?|half\s*racks?|racks?)/gi, defaultPluralCount: 2, floorHint: 'gf' },
  { kind: 'deadlift_platform', pattern: /(\d+)?\s*(?:x\s*)?(?:deadlift\s*platforms?|deadlift\s*bays?|lifting\s*platforms?|oly\s*platforms?|platforms?)/gi, defaultPluralCount: 2, floorHint: 'gf' },
  { kind: 'incline_bench', pattern: /(\d+)?\s*(?:x\s*)?(?:incline\s*benches?|incline\s*bench\s*press(?:es)?)/gi, defaultPluralCount: 2, floorHint: 'gf' },
  { kind: 'bench_press', pattern: /(\d+)?\s*(?:x\s*)?(?:flat\s*benches?|bench\s*press(?:es)?|comp\s*benches?|benches?)/gi, defaultPluralCount: 2, floorHint: 'gf' },
  { kind: 'cable_crossover', pattern: /(\d+)?\s*(?:x\s*)?(?:cable\s*crossovers?|crossovers?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'cable_tower', pattern: /(\d+)?\s*(?:x\s*)?(?:cable\s*towers?|cable\s*stacks?|cable\s*machines?|cables?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'lat_pulldown', pattern: /(\d+)?\s*(?:x\s*)?(?:lat\s*pulldowns?|pulldowns?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'dumbbell_rack', pattern: /(\d+)?\s*(?:x\s*)?(?:dumbbell\s*racks?|dumbbells?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'kettlebell_zone', pattern: /(\d+)?\s*(?:x\s*)?(?:kettlebell\s*(?:zones?|racks?|bays?)?|kettlebells?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'pullup_rig', pattern: /(\d+)?\s*(?:x\s*)?(?:pull[\s-]*up\s*rigs?|calisthenics\s*rigs?|rigs?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'leg_press', pattern: /(\d+)?\s*(?:x\s*)?(?:leg\s*press(?:es)?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'smith_machine', pattern: /(\d+)?\s*(?:x\s*)?(?:smith\s*machines?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'preacher_curl', pattern: /(\d+)?\s*(?:x\s*)?(?:preacher\s*curls?)/gi, defaultPluralCount: 1, floorHint: 'gf' },
  { kind: 'treadmill', pattern: /(\d+)?\s*(?:x\s*)?(?:treadmills?|runners?)/gi, defaultPluralCount: 2, floorHint: 'l1' },
  { kind: 'rowing_machine', pattern: /(\d+)?\s*(?:x\s*)?(?:rowing\s*machines?|row\s*ergs?|rowers?)/gi, defaultPluralCount: 2, floorHint: 'l1' },
  { kind: 'bike_erg', pattern: /(\d+)?\s*(?:x\s*)?(?:bike\s*ergs?|assault\s*bikes?|air\s*bikes?|spin\s*bikes?|bikes?)/gi, defaultPluralCount: 2, floorHint: 'l1' },
  { kind: 'ski_erg', pattern: /(\d+)?\s*(?:x\s*)?(?:ski\s*ergs?|skiergs?)/gi, defaultPluralCount: 1, floorHint: 'l1' },
  { kind: 'ab_mat', pattern: /(\d+)?\s*(?:x\s*)?(?:ab\s*mats?|core\s*mats?|mobility\s*mats?|yoga\s*mats?|mats?)/gi, defaultPluralCount: 1, floorHint: 'l1' },
  { kind: 'lap_pool', pattern: /(\d+)?\s*(?:x\s*)?(?:25m\s*(?:lap\s*)?pools?|lap\s*pools?|swimming\s*pools?|pools?)/gi, defaultPluralCount: 1, floorHint: 'b1' },
];

function extractJsonCandidate(rawText: string): { candidate: string | null; looksLikeJson: boolean } {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced?.[1]) {
    return { candidate: fenced[1].trim(), looksLikeJson: true };
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return { candidate: trimmed, looksLikeJson: true };
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const slice = trimmed.slice(firstBrace, lastBrace + 1);
    if (slice.includes('"levels"') || slice.includes('"schemaVersion"')) {
      return { candidate: slice, looksLikeJson: true };
    }
  }
  return { candidate: null, looksLikeJson: false };
}

function parseClauseEquipment(clause: string): Array<{ kind: StationKind; count: number }> {
  const found: Array<{ kind: StationKind; count: number }> = [];
  // Strip already-matched spans so "incline bench" isn't double-counted by "bench"
  let working = clause;
  for (const rule of SHORTHAND_RULES) {
    const matches = Array.from(working.matchAll(rule.pattern));
    if (matches.length === 0) continue;
    let totalCount = 0;
    for (const m of matches) {
      const explicitNum = m[1] ? Number.parseInt(m[1], 10) : Number.NaN;
      if (Number.isFinite(explicitNum) && explicitNum > 0) {
        totalCount += Math.min(6, explicitNum);
      } else {
        const isPlural = /\b(?:racks|platforms|benches|presses|treadmills|rowers|bikes|machines|cables)\b/i.test(
          m[0],
        );
        totalCount += isPlural ? rule.defaultPluralCount : 1;
      }
    }
    if (totalCount > 0) {
      found.push({ kind: rule.kind, count: Math.min(6, totalCount) });
    }
    working = working.replace(rule.pattern, ' ');
  }
  return found;
}

export function parseTopologyProposal(rawText: string): ParseTopologyProposalResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, errors: ['Topology proposal text is empty.'] };
  }

  const { candidate, looksLikeJson } = extractJsonCandidate(trimmed);
  if (candidate) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      const specResult = parseGymSpec(parsed);
      if (specResult.ok) {
        return { ok: true, source: 'json', gym: specResult.gym, warnings: [] };
      }
      if (looksLikeJson) {
        return { ok: false, errors: specResult.errors };
      }
    } catch (err) {
      if (looksLikeJson) {
        const msg = err instanceof Error ? err.message : 'Invalid JSON';
        return { ok: false, errors: [`JSON syntax error: ${msg}`] };
      }
    }
  }

  // Natural-language shorthand parser
  const lower = trimmed.toLowerCase();
  const explicitFloorMatch = /(\d)\s*(?:floors?|levels?|stor(?:ey|ies))/i.exec(trimmed);
  const explicitFloors = explicitFloorMatch
    ? Math.max(1, Math.min(3, Number.parseInt(explicitFloorMatch[1], 10)))
    : undefined;

  // Segment text by floor markers
  const markerRegex =
    /\b(basement|b1|subterranean|lower\s*level|ground(?:\s*floor)?|gf|main\s*floor|upper(?:\s*floor)?|l1|mezzanine|second\s*floor|upstairs|top\s*floor)\b/gi;
  const markers: Array<{ level: 'b1' | 'gf' | 'l1'; index: number; end: number }> = [];
  for (const m of trimmed.matchAll(markerRegex)) {
    const token = m[0].toLowerCase();
    const level: 'b1' | 'gf' | 'l1' =
      token.startsWith('basement') || token === 'b1' || token.startsWith('subterranean') || token.startsWith('lower')
        ? 'b1'
        : token.startsWith('upper') || token === 'l1' || token.startsWith('mezz') || token.startsWith('second') || token.startsWith('upstairs') || token.startsWith('top')
          ? 'l1'
          : 'gf';
    markers.push({ level, index: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }

  const floorBuckets: Record<'b1' | 'gf' | 'l1', StationKind[]> = {
    b1: [],
    gf: [],
    l1: [],
  };

  let mentionCount = 0;

  if (markers.length > 0) {
    for (let i = 0; i < markers.length; i++) {
      const curr = markers[i];
      const nextStart = markers[i + 1]?.index ?? trimmed.length;
      const slice = trimmed.slice(curr.end, nextStart);
      const items = parseClauseEquipment(slice);
      for (const item of items) {
        mentionCount += item.count;
        for (let c = 0; c < item.count; c++) {
          floorBuckets[curr.level].push(item.kind);
        }
      }
    }
  } else {
    const items = parseClauseEquipment(trimmed);
    for (const item of items) {
      mentionCount += item.count;
      const rule = SHORTHAND_RULES.find((r) => r.kind === item.kind);
      const bucket = rule?.floorHint ?? 'gf';
      for (let c = 0; c < item.count; c++) {
        floorBuckets[bucket].push(item.kind);
      }
    }
  }

  const hasSaunaMention = /\bsauna\b/i.test(lower);
  const hasTurfMention = /\bturf\b/i.test(lower);
  const hasPoolMention = /\bpool\b/i.test(lower) || floorBuckets.b1.includes('lap_pool');

  if (mentionCount === 0 && !hasSaunaMention && !hasTurfMention && !hasPoolMention) {
    return {
      ok: false,
      errors: [
        'Could not parse GymSpec JSON or extract recognizable gym equipment from the shorthand description.',
      ],
    };
  }

  const hasB1Content = floorBuckets.b1.length > 0 || hasSaunaMention || hasPoolMention;
  const hasL1Content = floorBuckets.l1.length > 0;

  let resolvedFloors: 1 | 2 | 3;
  if (explicitFloors === 1 || explicitFloors === 2 || explicitFloors === 3) {
    resolvedFloors = explicitFloors;
  } else if (hasB1Content && hasL1Content) {
    resolvedFloors = 3;
  } else if (hasB1Content || hasL1Content) {
    resolvedFloors = 2;
  } else {
    resolvedFloors = 1;
  }

  // Collapse floor overrides gracefully if fewer floors were requested than buckets populated.
  const floorOverrides: Partial<Record<'b1' | 'gf' | 'l1', StationKind[]>> = {};
  if (resolvedFloors === 1) {
    floorOverrides.gf = [...floorBuckets.gf, ...floorBuckets.l1, ...floorBuckets.b1];
  } else if (resolvedFloors === 2) {
    if (hasB1Content && !hasL1Content) {
      floorOverrides.b1 = floorBuckets.b1;
      floorOverrides.gf = floorBuckets.gf;
    } else {
      floorOverrides.gf = [...floorBuckets.gf, ...floorBuckets.b1.filter((k) => k !== 'lap_pool')];
      floorOverrides.l1 = floorBuckets.l1.length > 0 ? floorBuckets.l1 : ['treadmill', 'ab_mat'];
    }
  } else {
    floorOverrides.b1 = floorBuckets.b1;
    floorOverrides.gf = floorBuckets.gf;
    floorOverrides.l1 = floorBuckets.l1.length > 0 ? floorBuckets.l1 : ['treadmill', 'ab_mat'];
  }

  const warnings: string[] = [];
  if (hasTurfMention && !floorOverrides.gf?.some((k) => TURF_KINDS.has(k))) {
    floorOverrides.gf = [...(floorOverrides.gf ?? []), 'kettlebell_zone'];
    warnings.push('Added Kettlebell Zone on GF sprint turf.');
  }

  const nameMatch = /^([A-Za-z0-9 &'-]{3,40})\s*(?:[-–—]\s*\d\s*floors?|:)/i.exec(trimmed);
  const proposedName =
    nameMatch && !/^\d+\s*floors?$/i.test(nameMatch[1].trim())
      ? nameMatch[1].trim()
      : `Extracted ${resolvedFloors}-Floor Club`;

  const gym = solveGymLayoutFromWorkouts({
    workouts: [],
    templates: [],
    options: {
      name: proposedName,
      description: `Parsed from shorthand facility description: "${trimmed.slice(0, 160)}"`,
      floors: resolvedFloors,
      includeWellness: hasB1Content,
      floorOverrides,
    },
  });

  return {
    ok: true,
    source: 'shorthand',
    gym,
    warnings,
  };
}
