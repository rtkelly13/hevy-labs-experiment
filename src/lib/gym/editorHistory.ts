import {
  type FloorKind,
  type GymDoor,
  type GymLevel,
  type GymLevelConnector,
  type GymRoom,
  type GymSpec,
  type GymWallSegment,
  type HevyStationBinding,
} from './schema';

export const EDITOR_HISTORY_MAX_ENTRIES = 40;

export interface EditorHistoryState<T = GymSpec> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
}

export interface AddGymLevelInput {
  id?: string;
  code: string;
  name: string;
  elevation: number;
  width?: number;
  height?: number;
  defaultFloor?: FloorKind;
}

export function createEditorHistory<T>(initial: T): EditorHistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function canUndo<T>(state: EditorHistoryState<T>): boolean {
  return state.past.length > 0;
}

export function canRedo<T>(state: EditorHistoryState<T>): boolean {
  return state.future.length > 0;
}

export function pushHistory<T>(
  state: EditorHistoryState<T>,
  next: T,
  maxEntries: number = EDITOR_HISTORY_MAX_ENTRIES,
): EditorHistoryState<T> {
  if (Object.is(state.present, next)) {
    return state;
  }
  const cap = Math.max(1, Math.floor(maxEntries));
  const combined = [...state.past, state.present];
  const past = combined.length > cap ? combined.slice(combined.length - cap) : combined;
  return {
    past,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(state: EditorHistoryState<T>): EditorHistoryState<T> {
  if (state.past.length === 0) {
    return state;
  }
  const previous = state.past[state.past.length - 1];
  const past = state.past.slice(0, -1);
  return {
    past,
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(
  state: EditorHistoryState<T>,
  maxEntries: number = EDITOR_HISTORY_MAX_ENTRIES,
): EditorHistoryState<T> {
  if (state.future.length === 0) {
    return state;
  }
  const [next, ...restFuture] = state.future;
  const cap = Math.max(1, Math.floor(maxEntries));
  const combined = [...state.past, state.present];
  const past = combined.length > cap ? combined.slice(combined.length - cap) : combined;
  return {
    past,
    present: next,
    future: restFuture,
  };
}

function slugify(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'item';
}

function makeUniqueId(base: string, existing: ReadonlySet<string>): string {
  const seed = slugify(base);
  if (!existing.has(seed)) {
    return seed;
  }
  let suffix = 2;
  while (existing.has(`${seed}-${suffix}`)) {
    suffix += 1;
  }
  return `${seed}-${suffix}`;
}

function clampGridDimension(value: number | undefined, fallback: number): number {
  const raw = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(4, Math.min(24, raw));
}

function findNearestAdjacentLevel(levels: readonly GymLevel[], elevation: number): GymLevel | null {
  if (levels.length === 0) return null;
  let best = levels[0];
  let bestDelta = Math.abs(best.elevation - elevation);
  for (let i = 1; i < levels.length; i++) {
    const candidate = levels[i];
    const delta = Math.abs(candidate.elevation - elevation);
    if (
      delta < bestDelta ||
      (delta === bestDelta && candidate.elevation < best.elevation)
    ) {
      best = candidate;
      bestDelta = delta;
    }
  }
  return best;
}

function findOpenConnectorTile(
  level: GymLevel,
  maxWidth: number,
  maxHeight: number,
): { x: number; y: number } {
  const limitX = Math.min(level.grid.width, maxWidth) - 1;
  const limitY = Math.min(level.grid.height, maxHeight) - 1;
  const occupied = new Set<string>();
  for (const s of level.stations) {
    occupied.add(`${s.x},${s.y}`);
  }
  for (const c of level.connectors ?? []) {
    occupied.add(`${c.x},${c.y}`);
  }

  const preferredX = Math.max(0, limitX - 1);
  const preferredY = Math.max(0, limitY - 1);
  if (!occupied.has(`${preferredX},${preferredY}`)) {
    return { x: preferredX, y: preferredY };
  }

  for (let y = limitY; y >= 0; y--) {
    for (let x = limitX; x >= 0; x--) {
      if (!occupied.has(`${x},${y}`)) {
        return { x, y };
      }
    }
  }
  return { x: Math.max(0, limitX), y: Math.max(0, limitY) };
}

export function addGymLevel(gym: GymSpec, input: AddGymLevelInput): GymSpec {
  const code = input.code.trim().toUpperCase() || 'L1';
  const name = input.name.trim() || `Floor ${code}`;
  const elevation = Math.round(input.elevation);

  const existingIds = new Set(gym.levels.map((level) => level.id));
  const newLevelId = makeUniqueId(input.id?.trim() || code, existingIds);

  const adjacent = findNearestAdjacentLevel(gym.levels, elevation);
  const width = clampGridDimension(input.width, adjacent?.grid.width ?? 12);
  const height = clampGridDimension(input.height, adjacent?.grid.height ?? 10);
  const defaultFloor: FloorKind = input.defaultFloor ?? 'rubber';

  let nextLevels: GymLevel[] = gym.levels.map((level) => ({ ...level }));
  let newLevelConnectors: GymLevelConnector[] | undefined;

  if (adjacent) {
    const existingStairs = (adjacent.connectors ?? []).find((c) => c.kind === 'stairs');
    const stairAnchor = existingStairs
      ? {
          x: Math.min(existingStairs.x, width - 1),
          y: Math.min(existingStairs.y, height - 1),
        }
      : findOpenConnectorTile(adjacent, width, height);

    nextLevels = nextLevels.map((level) => {
      if (level.id !== adjacent.id) return level;
      const currentConnectors = level.connectors ?? [];
      if (existingStairs) {
        return {
          ...level,
          connectors: currentConnectors.map((conn) =>
            conn.id === existingStairs.id
              ? {
                  ...conn,
                  connectsLevels: conn.connectsLevels.includes(newLevelId)
                    ? conn.connectsLevels
                    : [...conn.connectsLevels, newLevelId],
                }
              : conn,
          ),
        };
      }

      const existingConnIds = new Set(currentConnectors.map((c) => c.id));
      const adjConnector: GymLevelConnector = {
        id: makeUniqueId(`${level.id}-stairs`, existingConnIds),
        kind: 'stairs',
        x: Math.min(stairAnchor.x, level.grid.width - 1),
        y: Math.min(stairAnchor.y, level.grid.height - 1),
        connectsLevels: [newLevelId],
        label: 'Main Stair',
      };
      return {
        ...level,
        connectors: [...currentConnectors, adjConnector],
      };
    });

    newLevelConnectors = [
      {
        id: `${newLevelId}-stairs`,
        kind: 'stairs',
        x: Math.max(0, Math.min(stairAnchor.x, width - 1)),
        y: Math.max(0, Math.min(stairAnchor.y, height - 1)),
        connectsLevels: [adjacent.id],
        label: 'Main Stair',
      },
    ];
  }

  const newLevel: GymLevel = {
    id: newLevelId,
    code,
    name,
    elevation,
    grid: { width, height, defaultFloor },
    floors: [],
    stations: [],
    ...(newLevelConnectors ? { connectors: newLevelConnectors } : {}),
  };

  nextLevels = [...nextLevels, newLevel].sort(
    (a, b) => a.elevation - b.elevation || a.id.localeCompare(b.id),
  );

  return {
    ...gym,
    levels: nextLevels,
    updatedAt: new Date().toISOString(),
  };
}

export function removeGymLevel(gym: GymSpec, levelId: string): GymSpec {
  if (gym.levels.length <= 1) {
    return gym;
  }
  const exists = gym.levels.some((level) => level.id === levelId);
  if (!exists) {
    return gym;
  }

  const remainingLevels = gym.levels
    .filter((level) => level.id !== levelId)
    .map((level) => {
      if (!level.connectors || level.connectors.length === 0) {
        return level;
      }
      const cleanedConnectors: GymLevelConnector[] = [];
      for (const conn of level.connectors) {
        const nextTargets = conn.connectsLevels.filter(
          (targetId) => targetId !== levelId && targetId !== level.id,
        );
        if (nextTargets.length > 0) {
          cleanedConnectors.push({
            ...conn,
            connectsLevels: nextTargets,
          });
        }
      }
      const nextLevel: GymLevel = { ...level };
      if (cleanedConnectors.length > 0) {
        nextLevel.connectors = cleanedConnectors;
      } else {
        delete nextLevel.connectors;
      }
      return nextLevel;
    });

  return {
    ...gym,
    levels: remainingLevels,
    updatedAt: new Date().toISOString(),
  };
}

export function addWallToLevel(
  gym: GymSpec,
  levelId: string,
  wall: GymWallSegment,
): GymSpec {
  const target = gym.levels.find((level) => level.id === levelId);
  if (!target) return gym;

  const { width, height } = target.grid;
  const x1 = Math.round(wall.x1);
  const y1 = Math.round(wall.y1);
  const x2 = Math.round(wall.x2);
  const y2 = Math.round(wall.y2);

  if (
    x1 < 0 ||
    x1 > width ||
    x2 < 0 ||
    x2 > width ||
    y1 < 0 ||
    y1 > height ||
    y2 < 0 ||
    y2 > height ||
    (x1 === x2 && y1 === y2)
  ) {
    return gym;
  }

  const existingIds = new Set(
    (target.walls ?? []).map((w) => w.id).filter((id): id is string => Boolean(id)),
  );
  const id = wall.id?.trim()
    ? makeUniqueId(wall.id.trim(), existingIds)
    : makeUniqueId(`${levelId}-wall`, existingIds);

  const nextWall: GymWallSegment = {
    id,
    x1,
    y1,
    x2,
    y2,
    kind: wall.kind,
  };

  return {
    ...gym,
    levels: gym.levels.map((level) =>
      level.id === levelId
        ? { ...level, walls: [...(level.walls ?? []), nextWall] }
        : level,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function removeLastWallFromLevel(gym: GymSpec, levelId: string): GymSpec {
  const target = gym.levels.find((level) => level.id === levelId);
  if (!target || !target.walls || target.walls.length === 0) {
    return gym;
  }

  const nextWalls = target.walls.slice(0, -1);
  return {
    ...gym,
    levels: gym.levels.map((level) =>
      level.id === levelId ? { ...level, walls: nextWalls } : level,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function addDoorToLevel(
  gym: GymSpec,
  levelId: string,
  door: GymDoor,
): GymSpec {
  const target = gym.levels.find((level) => level.id === levelId);
  if (!target) return gym;

  const { width, height } = target.grid;
  const x = Math.round(door.x);
  const y = Math.round(door.y);

  const validCoords =
    x >= 0 &&
    y >= 0 &&
    x <= width &&
    y <= height &&
    (door.orientation === 'h' ? x < width : y < height);

  if (!validCoords) {
    return gym;
  }

  const currentDoors = target.doors ?? [];
  const filtered = currentDoors.filter(
    (d) => !(d.x === x && d.y === y && d.orientation === door.orientation),
  );
  const existingIds = new Set(
    filtered.map((d) => d.id).filter((id): id is string => Boolean(id)),
  );
  const id = door.id?.trim()
    ? makeUniqueId(door.id.trim(), existingIds)
    : makeUniqueId(`${levelId}-door`, existingIds);

  const nextDoor: GymDoor = {
    id,
    x,
    y,
    orientation: door.orientation,
    kind: door.kind,
    ...(door.swingDir === 1 || door.swingDir === -1 ? { swingDir: door.swingDir } : {}),
  };

  return {
    ...gym,
    levels: gym.levels.map((level) =>
      level.id === levelId ? { ...level, doors: [...filtered, nextDoor] } : level,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function addRoomToLevel(
  gym: GymSpec,
  levelId: string,
  room: Omit<GymRoom, 'id'> & { id?: string },
): GymSpec {
  const target = gym.levels.find((level) => level.id === levelId);
  if (!target) return gym;

  const name = room.name.trim();
  if (!name) return gym;

  const x = Math.round(room.x);
  const y = Math.round(room.y);
  const width = Math.round(room.width);
  const height = Math.round(room.height);

  if (
    x < 0 ||
    y < 0 ||
    width < 1 ||
    height < 1 ||
    x + width > target.grid.width ||
    y + height > target.grid.height
  ) {
    return gym;
  }

  const currentRooms = target.rooms ?? [];
  const existingIds = new Set(currentRooms.map((r) => r.id));
  const id = makeUniqueId(room.id?.trim() || `${levelId}-${name}`, existingIds);

  const nextRoom: GymRoom = {
    id,
    name,
    kind: room.kind,
    x,
    y,
    width,
    height,
  };

  return {
    ...gym,
    levels: gym.levels.map((level) =>
      level.id === levelId ? { ...level, rooms: [...currentRooms, nextRoom] } : level,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function addConnectorToLevel(
  gym: GymSpec,
  levelId: string,
  connector: Omit<GymLevelConnector, 'id'> & { id?: string },
): GymSpec {
  const target = gym.levels.find((level) => level.id === levelId);
  if (!target) return gym;

  const validLevelIds = new Set(gym.levels.map((level) => level.id));
  const connectsLevels = Array.from(
    new Set(
      connector.connectsLevels.filter(
        (targetId) => targetId !== levelId && validLevelIds.has(targetId),
      ),
    ),
  );
  if (connectsLevels.length === 0) {
    return gym;
  }

  const x = Math.round(connector.x);
  const y = Math.round(connector.y);
  if (x < 0 || x >= target.grid.width || y < 0 || y >= target.grid.height) {
    return gym;
  }

  let width: number | undefined;
  if (connector.width !== undefined) {
    const roundedW = Math.round(connector.width);
    if (roundedW < 1 || x + roundedW > target.grid.width) {
      return gym;
    }
    width = roundedW;
  }

  let height: number | undefined;
  if (connector.height !== undefined) {
    const roundedH = Math.round(connector.height);
    if (roundedH < 1 || y + roundedH > target.grid.height) {
      return gym;
    }
    height = roundedH;
  }

  const currentConnectors = target.connectors ?? [];
  const existingIds = new Set(currentConnectors.map((c) => c.id));
  const id = makeUniqueId(
    connector.id?.trim() || `${levelId}-${connector.kind}`,
    existingIds,
  );

  const nextConnector: GymLevelConnector = {
    id,
    kind: connector.kind,
    x,
    y,
    connectsLevels,
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(connector.label?.trim() ? { label: connector.label.trim() } : {}),
  };

  return {
    ...gym,
    levels: gym.levels.map((level) =>
      level.id === levelId
        ? { ...level, connectors: [...currentConnectors, nextConnector] }
        : level,
    ),
    updatedAt: new Date().toISOString(),
  };
}

function normalizeBinding(binding: HevyStationBinding): HevyStationBinding | undefined {
  const cleaned: HevyStationBinding = {};
  if (binding.templateIds && binding.templateIds.length > 0) {
    cleaned.templateIds = binding.templateIds;
  }
  if (binding.keywords && binding.keywords.length > 0) {
    cleaned.keywords = binding.keywords;
  }
  if (binding.equipment && binding.equipment.length > 0) {
    cleaned.equipment = binding.equipment;
  }
  return cleaned.templateIds || cleaned.keywords || cleaned.equipment ? cleaned : undefined;
}

export function pinExerciseTemplateToStation(
  gym: GymSpec,
  stationId: string,
  templateId: string,
): GymSpec {
  const cleanTemplateId = templateId.trim();
  if (!cleanTemplateId) return gym;

  const stationExists = gym.levels.some((level) =>
    level.stations.some((station) => station.id === stationId),
  );
  if (!stationExists) return gym;

  let changed = false;
  const levels = gym.levels.map((level) => ({
    ...level,
    stations: level.stations.map((station) => {
      const currentIds = station.hevyBinding?.templateIds ?? [];
      if (station.id === stationId) {
        if (currentIds.includes(cleanTemplateId)) {
          return station;
        }
        changed = true;
        return {
          ...station,
          hevyBinding: {
            ...station.hevyBinding,
            templateIds: [...currentIds, cleanTemplateId],
          },
        };
      }

      if (!currentIds.includes(cleanTemplateId)) {
        return station;
      }

      changed = true;
      const remaining = currentIds.filter((id) => id !== cleanTemplateId);
      const nextBinding = normalizeBinding({
        ...station.hevyBinding,
        templateIds: remaining,
      });
      const updatedStation = { ...station };
      if (nextBinding) {
        updatedStation.hevyBinding = nextBinding;
      } else {
        delete updatedStation.hevyBinding;
      }
      return updatedStation;
    }),
  }));

  if (!changed) return gym;

  return {
    ...gym,
    levels,
    updatedAt: new Date().toISOString(),
  };
}

export function unpinExerciseTemplateFromStation(
  gym: GymSpec,
  stationId: string,
  templateId: string,
): GymSpec {
  const cleanTemplateId = templateId.trim();
  if (!cleanTemplateId) return gym;

  let changed = false;
  const levels = gym.levels.map((level) => ({
    ...level,
    stations: level.stations.map((station) => {
      if (station.id !== stationId) return station;
      const currentIds = station.hevyBinding?.templateIds ?? [];
      if (!currentIds.includes(cleanTemplateId)) {
        return station;
      }
      changed = true;
      const remaining = currentIds.filter((id) => id !== cleanTemplateId);
      const nextBinding = normalizeBinding({
        ...station.hevyBinding,
        templateIds: remaining,
      });
      const updatedStation = { ...station };
      if (nextBinding) {
        updatedStation.hevyBinding = nextBinding;
      } else {
        delete updatedStation.hevyBinding;
      }
      return updatedStation;
    }),
  }));

  if (!changed) return gym;

  return {
    ...gym,
    levels,
    updatedAt: new Date().toISOString(),
  };
}
