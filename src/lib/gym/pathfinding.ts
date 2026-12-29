import { FLOOR_BY_KIND, STATION_BY_KIND } from './catalog';
import type { FloorKind, GymSpec, GymStation } from './schema';

export interface GridPoint {
  x: number;
  y: number;
}

export function getFloorKindAt(gym: GymSpec, x: number, y: number): FloorKind {
  for (let i = gym.floors.length - 1; i >= 0; i--) {
    const tile = gym.floors[i];
    if (tile.x === x && tile.y === y) {
      return tile.kind;
    }
  }
  return gym.grid.defaultFloor;
}

export function isTileWalkable(gym: GymSpec, x: number, y: number, allowGoal?: GridPoint): boolean {
  if (x < 0 || y < 0 || x >= gym.grid.width || y >= gym.grid.height) {
    return false;
  }
  const floor = getFloorKindAt(gym, x, y);
  if (!FLOOR_BY_KIND[floor].walkable) {
    return false;
  }
  if (allowGoal && allowGoal.x === x && allowGoal.y === y) {
    return true;
  }
  for (const station of gym.stations) {
    if (station.x === x && station.y === y && !STATION_BY_KIND[station.kind].walkable) {
      return false;
    }
  }
  return true;
}

const ROTATION_OFFSETS: readonly GridPoint[] = [
  { x: 0, y: 1 },  // 0: South-facing front
  { x: 1, y: 0 },  // 1: East-facing front
  { x: 0, y: -1 }, // 2: North-facing front
  { x: -1, y: 0 }, // 3: West-facing front
];

export function findStationStandTile(gym: GymSpec, station: GymStation): GridPoint {
  if (STATION_BY_KIND[station.kind].walkable) {
    return { x: station.x, y: station.y };
  }

  const orderedOffsets = [
    ROTATION_OFFSETS[station.rotation],
    ...ROTATION_OFFSETS.filter((_, idx) => idx !== station.rotation),
  ];

  for (const offset of orderedOffsets) {
    const candidate = { x: station.x + offset.x, y: station.y + offset.y };
    if (isTileWalkable(gym, candidate.x, candidate.y)) {
      return candidate;
    }
  }

  return { x: station.x, y: station.y };
}

function pointKey(p: GridPoint): string {
  return `${p.x},${p.y}`;
}

function heuristic(a: GridPoint, b: GridPoint): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function findGridPath(gym: GymSpec, start: GridPoint, goal: GridPoint): GridPoint[] {
  if (start.x === goal.x && start.y === goal.y) {
    return [start];
  }

  const open: GridPoint[] = [start];
  const openKeys = new Set<string>([pointKey(start)]);
  const cameFrom = new Map<string, GridPoint>();
  const gScore = new Map<string, number>([[pointKey(start), 0]]);
  const fScore = new Map<string, number>([[pointKey(start), heuristic(start, goal)]]);

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = fScore.get(pointKey(open[0])) ?? Number.POSITIVE_INFINITY;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(pointKey(open[i])) ?? Number.POSITIVE_INFINITY;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }

    const current = open.splice(bestIdx, 1)[0];
    const currentKey = pointKey(current);
    openKeys.delete(currentKey);

    if (current.x === goal.x && current.y === goal.y) {
      const path: GridPoint[] = [current];
      let cursorKey = currentKey;
      while (cameFrom.has(cursorKey)) {
        const prev = cameFrom.get(cursorKey)!;
        path.unshift(prev);
        cursorKey = pointKey(prev);
      }
      return path;
    }

    const currentG = gScore.get(currentKey) ?? Number.POSITIVE_INFINITY;
    for (const dir of ROTATION_OFFSETS) {
      const next = { x: current.x + dir.x, y: current.y + dir.y };
      if (!isTileWalkable(gym, next.x, next.y, goal)) {
        continue;
      }
      const nextKey = pointKey(next);
      const tentativeG = currentG + 1;
      if (tentativeG < (gScore.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(nextKey, current);
        gScore.set(nextKey, tentativeG);
        fScore.set(nextKey, tentativeG + heuristic(next, goal));
        if (!openKeys.has(nextKey)) {
          open.push(next);
          openKeys.add(nextKey);
        }
      }
    }
  }

  // Fallback straight hop if obstacles completely enclose the target tile.
  return [start, goal];
}
