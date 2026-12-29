import type { LifterAppearance } from './motives';
import { findGridPath, findStationStandTile, type GridPoint, type LevelSurface } from './pathfinding';
import { getDefaultLevel, type GymLevel, type GymScene, type GymSpec } from './schema';

export interface AmbientNpc {
  id: string;
  name: string;
  appearance: LifterAppearance;
  x: number;
  y: number;
  path: GridPoint[];
  pathIndex: number;
  stepProgress: number;
  mode: 'walk' | 'train';
  pauseSeconds: number;
  facingLeft: boolean;
  bubble: string | null;
  targetStationId: string | null;
}

const NPC_TEMPLATES: ReadonlyArray<{
  id: string;
  name: string;
  appearance: LifterAppearance;
  bubbles: readonly string[];
}> = [
  {
    id: 'npc-maya',
    name: 'Maya',
    appearance: { skin: 'tan', hair: 'dark', outfit: 'crimson', accessory: 'headband_teal' },
    bubbles: ['3×8 clean!', 'PR day?!', 'Need water', 'Nice rack'],
  },
  {
    id: 'npc-devon',
    name: 'Devon',
    appearance: { skin: 'deep', hair: 'buzz', outfit: 'emerald', accessory: 'none' },
    bubbles: ['Light weight!', 'Smoothie next', 'RPE 8.5…', 'Good pump'],
  },
  {
    id: 'npc-sora',
    name: 'Sora',
    appearance: { skin: 'light', hair: 'ginger', outfit: 'violet', accessory: 'headband_red' },
    bubbles: ['Tempo reps', 'Warmup set', 'Love this song', 'No skip legs'],
  },
];

function resolveSurface(target: GymLevel | GymScene | GymSpec): LevelSurface {
  if ('levels' in target) {
    return getDefaultLevel(target);
  }
  return target;
}

function pickRandomStation(surface: LevelSurface, avoidId: string | null, seed: number) {
  const candidates = surface.stations.filter((s) => s.id !== avoidId);
  if (candidates.length === 0) return surface.stations[0] ?? null;
  return candidates[Math.abs(seed) % candidates.length];
}

export function createAmbientNpcs(target: GymLevel | GymScene | GymSpec): AmbientNpc[] {
  const surface = resolveSurface(target);
  if (surface.stations.length === 0) return [];
  return NPC_TEMPLATES.slice(0, Math.min(3, surface.stations.length)).map((tpl, idx) => {
    const startStation = surface.stations[(idx * 2 + 1) % surface.stations.length];
    const tile = findStationStandTile(surface, startStation);
    return {
      id: tpl.id,
      name: tpl.name,
      appearance: tpl.appearance,
      x: tile.x,
      y: tile.y,
      path: [tile],
      pathIndex: 0,
      stepProgress: 0,
      mode: 'train',
      pauseSeconds: 2.5 + idx * 1.8,
      facingLeft: idx % 2 === 0,
      bubble: idx === 0 ? tpl.bubbles[0] : null,
      targetStationId: startStation.id,
    };
  });
}

export function stepAmbientNpcs(
  npcs: AmbientNpc[],
  target: GymLevel | GymScene | GymSpec,
  dt: number,
  tickCounter: number,
): void {
  const surface = resolveSurface(target);
  const safeDt = Math.min(0.1, Math.max(0, dt));
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    const tpl = NPC_TEMPLATES[i % NPC_TEMPLATES.length];

    if (npc.mode === 'train') {
      npc.pauseSeconds -= safeDt;
      if (npc.pauseSeconds <= 0) {
        const nextStation = pickRandomStation(
          surface,
          npc.targetStationId,
          tickCounter + i * 7 + Math.round(npc.x * 13 + npc.y * 17),
        );
        if (!nextStation) {
          npc.pauseSeconds = 4;
          continue;
        }
        const goal = findStationStandTile(surface, nextStation);
        const start = { x: Math.round(npc.x), y: Math.round(npc.y) };
        const path = findGridPath(surface, start, goal);
        npc.path = path;
        npc.pathIndex = 0;
        npc.stepProgress = 0;
        npc.targetStationId = nextStation.id;
        npc.mode = path.length > 1 ? 'walk' : 'train';
        npc.pauseSeconds = 4.5 + (i % 3) * 1.5;
        npc.bubble = null;
      }
      continue;
    }

    // Walking along A* tile path
    const speedTilesPerSec = 1.65;
    npc.stepProgress += safeDt * speedTilesPerSec;
    while (npc.stepProgress >= 1 && npc.pathIndex < npc.path.length - 1) {
      npc.stepProgress -= 1;
      npc.pathIndex += 1;
    }

    if (npc.pathIndex >= npc.path.length - 1) {
      const end = npc.path[npc.path.length - 1];
      npc.x = end.x;
      npc.y = end.y;
      npc.mode = 'train';
      npc.pauseSeconds = 5 + ((tickCounter + i) % 4);
      npc.bubble = tpl.bubbles[(tickCounter + i) % tpl.bubbles.length];
    } else {
      const a = npc.path[npc.pathIndex];
      const b = npc.path[npc.pathIndex + 1];
      npc.x = a.x + (b.x - a.x) * npc.stepProgress;
      npc.y = a.y + (b.y - a.y) * npc.stepProgress;
      npc.facingLeft = b.x - a.x - (b.y - a.y) < 0;
    }
  }
}
