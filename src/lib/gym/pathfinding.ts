import { FLOOR_BY_KIND, STATION_BY_KIND } from './catalog';
import type {
  FloorKind,
  GymDoor,
  GymLevel,
  GymLevelConnector,
  GymScene,
  GymSpec,
  GymStation,
  GymWallSegment,
} from './schema';

export const METERS_PER_TILE = 1.4;
export const METERS_PER_FLOOR_CLIMB = 4.5;

export interface GridPoint {
  x: number;
  y: number;
}

export interface LevelPoint extends GridPoint {
  levelId: string;
}

export interface RouteLeg {
  levelId: string;
  path: GridPoint[];
  tilesWalked: number;
}

export interface FloorTransition {
  fromLevelId: string;
  toLevelId: string;
  connector: GymLevelConnector;
  arrivalConnector: GymLevelConnector;
  floorsDelta: number;
}

export interface MultiFloorRoute {
  legs: RouteLeg[];
  transitions: FloorTransition[];
  totalHorizontalTiles: number;
  floorsClimbed: number;
  estimatedMeters: number;
}

export type LevelSurface = Pick<
  GymLevel,
  'grid' | 'floors' | 'stations' | 'walls' | 'doors' | 'connectors'
>;

export function getFloorKindAt(level: LevelSurface | GymScene, x: number, y: number): FloorKind {
  for (let i = level.floors.length - 1; i >= 0; i--) {
    const tile = level.floors[i];
    if (tile.x === x && tile.y === y) {
      return tile.kind;
    }
  }
  return level.grid.defaultFloor;
}

export function isTileWalkable(
  level: LevelSurface | GymScene,
  x: number,
  y: number,
  allowGoal?: GridPoint,
): boolean {
  if (x < 0 || y < 0 || x >= level.grid.width || y >= level.grid.height) {
    return false;
  }
  const floor = getFloorKindAt(level, x, y);
  if (!FLOOR_BY_KIND[floor].walkable) {
    return false;
  }
  if (allowGoal && allowGoal.x === x && allowGoal.y === y) {
    return true;
  }
  for (const station of level.stations) {
    if (station.x === x && station.y === y && !STATION_BY_KIND[station.kind].walkable) {
      return false;
    }
  }
  return true;
}

const ROTATION_OFFSETS: readonly GridPoint[] = [
  { x: 0, y: 1 }, // 0: South-facing front
  { x: 1, y: 0 }, // 1: East-facing front
  { x: 0, y: -1 }, // 2: North-facing front
  { x: -1, y: 0 }, // 3: West-facing front
];

export function findStationStandTile(level: LevelSurface | GymScene, station: GymStation): GridPoint {
  if (STATION_BY_KIND[station.kind].walkable && FLOOR_BY_KIND[getFloorKindAt(level, station.x, station.y)].walkable) {
    return { x: station.x, y: station.y };
  }

  const orderedOffsets = [
    ROTATION_OFFSETS[station.rotation],
    ...ROTATION_OFFSETS.filter((_, idx) => idx !== station.rotation),
  ];

  for (const offset of orderedOffsets) {
    const candidate = { x: station.x + offset.x, y: station.y + offset.y };
    if (isTileWalkable(level, candidate.x, candidate.y)) {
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

/**
 * Checks whether an architectural wall segment blocks direct movement between two
 * orthogonally adjacent tiles unless a door opens that exact edge.
 */
function isEdgeBlockedByWall(
  from: GridPoint,
  to: GridPoint,
  walls: readonly GymWallSegment[] | undefined,
  doors: readonly GymDoor[] | undefined,
): boolean {
  if (!walls || walls.length === 0) return false;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return false;

  if (dy !== 0) {
    // Crossing horizontal grid line yLine at column x = from.x
    const yLine = dy > 0 ? to.y : from.y;
    const xCol = from.x;
    const hasWall = walls.some(
      (w) =>
        w.y1 === yLine &&
        w.y2 === yLine &&
        Math.min(w.x1, w.x2) <= xCol &&
        xCol < Math.max(w.x1, w.x2),
    );
    if (!hasWall) return false;
    const hasDoor = (doors ?? []).some(
      (d) => d.orientation === 'h' && d.y === yLine && (d.x === xCol || (d.kind === 'double' && d.x + 1 === xCol)),
    );
    return !hasDoor;
  }

  // Crossing vertical grid line xLine at row y = from.y
  const xLine = dx > 0 ? to.x : from.x;
  const yRow = from.y;
  const hasWall = walls.some(
    (w) =>
      w.x1 === xLine &&
      w.x2 === xLine &&
      Math.min(w.y1, w.y2) <= yRow &&
      yRow < Math.max(w.y1, w.y2),
  );
  if (!hasWall) return false;
  const hasDoor = (doors ?? []).some(
    (d) => d.orientation === 'v' && d.x === xLine && (d.y === yRow || (d.kind === 'double' && d.y + 1 === yRow)),
  );
  return !hasDoor;
}

function runGridAStar(
  level: LevelSurface | GymScene,
  start: GridPoint,
  goal: GridPoint,
  respectWalls: boolean,
): GridPoint[] | null {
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
      if (!isTileWalkable(level, next.x, next.y, goal)) {
        continue;
      }
      if (respectWalls && isEdgeBlockedByWall(current, next, level.walls, level.doors)) {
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

  return null;
}

export function findGridPath(
  level: LevelSurface | GymScene,
  start: GridPoint,
  goal: GridPoint,
): GridPoint[] {
  const wallAware = runGridAStar(level, start, goal, true);
  if (wallAware) return wallAware;

  if (level.walls && level.walls.length > 0) {
    const relaxed = runGridAStar(level, start, goal, false);
    if (relaxed) return relaxed;
  }

  // Fallback straight hop if obstacles completely enclose the target tile.
  return [start, goal];
}

function findMatchingArrivalConnector(
  fromLevelId: string,
  connector: GymLevelConnector,
  targetLevel: GymLevel,
): GymLevelConnector | null {
  const candidates = targetLevel.connectors ?? [];
  if (candidates.length === 0) return null;

  // Prefer same kind + reciprocal connection + aligned coordinates
  const scored = candidates
    .map((candidate) => {
      let score = 0;
      if (candidate.kind === connector.kind) score += 100;
      if (candidate.connectsLevels.includes(fromLevelId)) score += 50;
      if (candidate.x === connector.x && candidate.y === connector.y) score += 25;
      score -= Math.abs(candidate.x - connector.x) + Math.abs(candidate.y - connector.y);
      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.candidate ?? null;
}

interface GraphNode {
  id: string;
  levelId: string;
  point: GridPoint;
  connector?: GymLevelConnector;
}

interface GraphEdge {
  to: string;
  costMeters: number;
  kind: 'walk' | 'transfer';
  path?: GridPoint[];
  transition?: FloorTransition;
}

export function findMultiFloorRoute(
  gym: GymSpec,
  start: LevelPoint,
  goal: LevelPoint,
): MultiFloorRoute {
  const levelsById = new Map(gym.levels.map((l) => [l.id, l]));
  const startLevel = levelsById.get(start.levelId);
  const goalLevel = levelsById.get(goal.levelId);

  if (!startLevel || !goalLevel) {
    return {
      legs: [{ levelId: start.levelId, path: [{ x: start.x, y: start.y }], tilesWalked: 0 }],
      transitions: [],
      totalHorizontalTiles: 0,
      floorsClimbed: 0,
      estimatedMeters: 0,
    };
  }

  if (start.levelId === goal.levelId) {
    const path = findGridPath(startLevel, { x: start.x, y: start.y }, { x: goal.x, y: goal.y });
    const tilesWalked = Math.max(0, path.length - 1);
    return {
      legs: [{ levelId: start.levelId, path, tilesWalked }],
      transitions: [],
      totalHorizontalTiles: tilesWalked,
      floorsClimbed: 0,
      estimatedMeters: Math.round(tilesWalked * METERS_PER_TILE),
    };
  }

  // Build multi-floor navigation graph over start, goal, and all level connectors.
  const nodes = new Map<string, GraphNode>();
  const adj = new Map<string, GraphEdge[]>();

  const addNode = (node: GraphNode) => {
    nodes.set(node.id, node);
    if (!adj.has(node.id)) adj.set(node.id, []);
  };

  const START_ID = '__start__';
  const GOAL_ID = '__goal__';
  addNode({ id: START_ID, levelId: start.levelId, point: { x: start.x, y: start.y } });
  addNode({ id: GOAL_ID, levelId: goal.levelId, point: { x: goal.x, y: goal.y } });

  const connectorsByLevel = new Map<string, GraphNode[]>();
  for (const level of gym.levels) {
    const list: GraphNode[] = [];
    for (const connector of level.connectors ?? []) {
      const node: GraphNode = {
        id: `${level.id}:${connector.id}`,
        levelId: level.id,
        point: { x: connector.x, y: connector.y },
        connector,
      };
      addNode(node);
      list.push(node);
    }
    connectorsByLevel.set(level.id, list);
  }

  const connectWalk = (a: GraphNode, b: GraphNode, level: GymLevel) => {
    const path = findGridPath(level, a.point, b.point);
    const tiles = Math.max(0, path.length - 1);
    adj.get(a.id)!.push({
      to: b.id,
      costMeters: tiles * METERS_PER_TILE,
      kind: 'walk',
      path,
    });
  };

  // Start -> connectors on start level
  for (const connNode of connectorsByLevel.get(start.levelId) ?? []) {
    connectWalk(nodes.get(START_ID)!, connNode, startLevel);
  }

  // Connectors on goal level -> Goal
  for (const connNode of connectorsByLevel.get(goal.levelId) ?? []) {
    connectWalk(connNode, nodes.get(GOAL_ID)!, goalLevel);
  }

  // Intra-level connector-to-connector walks (for multi-hop buildings where connectors don't share shafts)
  for (const level of gym.levels) {
    const list = connectorsByLevel.get(level.id) ?? [];
    for (let i = 0; i < list.length; i++) {
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        connectWalk(list[i], list[j], level);
      }
    }
  }

  // Inter-level vertical edges through connectors
  for (const level of gym.levels) {
    const list = connectorsByLevel.get(level.id) ?? [];
    for (const connNode of list) {
      const connector = connNode.connector!;
      for (const targetLevelId of connector.connectsLevels) {
        const targetLevel = levelsById.get(targetLevelId);
        if (!targetLevel) continue;
        const arrival = findMatchingArrivalConnector(level.id, connector, targetLevel);
        if (!arrival) continue;
        const targetNodeId = `${targetLevel.id}:${arrival.id}`;
        if (!nodes.has(targetNodeId)) continue;
        const floorsDelta = Math.max(1, Math.abs(targetLevel.elevation - level.elevation));
        adj.get(connNode.id)!.push({
          to: targetNodeId,
          costMeters: floorsDelta * METERS_PER_FLOOR_CLIMB,
          kind: 'transfer',
          transition: {
            fromLevelId: level.id,
            toLevelId: targetLevel.id,
            connector,
            arrivalConnector: arrival,
            floorsDelta,
          },
        });
      }
    }
  }

  // Dijkstra shortest route
  const dist = new Map<string, number>([[START_ID, 0]]);
  const prevEdge = new Map<string, { from: string; edge: GraphEdge }>();
  const visited = new Set<string>();
  const queue: string[] = [START_ID];

  while (queue.length > 0) {
    let bestIdx = 0;
    let bestDist = dist.get(queue[0]) ?? Number.POSITIVE_INFINITY;
    for (let i = 1; i < queue.length; i++) {
      const d = dist.get(queue[i]) ?? Number.POSITIVE_INFINITY;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    const currentId = queue.splice(bestIdx, 1)[0];
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    if (currentId === GOAL_ID) break;

    const currentDist = dist.get(currentId) ?? Number.POSITIVE_INFINITY;
    for (const edge of adj.get(currentId) ?? []) {
      if (visited.has(edge.to)) continue;
      const alt = currentDist + edge.costMeters;
      if (alt < (dist.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.to, alt);
        prevEdge.set(edge.to, { from: currentId, edge });
        queue.push(edge.to);
      }
    }
  }

  if (!prevEdge.has(GOAL_ID)) {
    // Disconnected custom floors fallback: no connector links them.
    const floorsClimbed = Math.max(1, Math.abs(goalLevel.elevation - startLevel.elevation));
    return {
      legs: [
        { levelId: start.levelId, path: [{ x: start.x, y: start.y }], tilesWalked: 0 },
        { levelId: goal.levelId, path: [{ x: goal.x, y: goal.y }], tilesWalked: 0 },
      ],
      transitions: [],
      totalHorizontalTiles: 0,
      floorsClimbed,
      estimatedMeters: Math.round(floorsClimbed * METERS_PER_FLOOR_CLIMB),
    };
  }

  // Reconstruct edge sequence
  const edges: Array<{ from: string; edge: GraphEdge }> = [];
  let cursor = GOAL_ID;
  while (cursor !== START_ID) {
    const step = prevEdge.get(cursor)!;
    edges.unshift(step);
    cursor = step.from;
  }

  const legs: RouteLeg[] = [];
  const transitions: FloorTransition[] = [];

  for (const { from, edge } of edges) {
    if (edge.kind === 'walk' && edge.path) {
      const levelId = nodes.get(from)!.levelId;
      const prevLeg = legs[legs.length - 1];
      if (prevLeg && prevLeg.levelId === levelId && transitions.length < legs.length) {
        // Merge consecutive walks on the same level (e.g., connector-to-connector)
        const appended = edge.path.slice(1);
        prevLeg.path = [...prevLeg.path, ...appended];
        prevLeg.tilesWalked = Math.max(0, prevLeg.path.length - 1);
      } else {
        legs.push({
          levelId,
          path: edge.path,
          tilesWalked: Math.max(0, edge.path.length - 1),
        });
      }
    } else if (edge.kind === 'transfer' && edge.transition) {
      transitions.push(edge.transition);
    }
  }

  const totalHorizontalTiles = legs.reduce((sum, leg) => sum + leg.tilesWalked, 0);
  const floorsClimbed = transitions.reduce((sum, tr) => sum + tr.floorsDelta, 0);
  const estimatedMeters = Math.round(
    totalHorizontalTiles * METERS_PER_TILE + floorsClimbed * METERS_PER_FLOOR_CLIMB,
  );

  return {
    legs,
    transitions,
    totalHorizontalTiles,
    floorsClimbed,
    estimatedMeters,
  };
}
