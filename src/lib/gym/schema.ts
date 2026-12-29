export const GYM_SPEC_VERSION = '0.1-beta' as const;

export type FloorKind =
  | 'rubber'
  | 'turf'
  | 'wood'
  | 'concrete'
  | 'mat'
  | 'void'
  | 'pool_water'
  | 'pool_deck'
  | 'sauna_wood'
  | 'wet_tile'
  | 'tile';

export type StationKind =
  | 'power_rack'
  | 'bench_press'
  | 'incline_bench'
  | 'deadlift_platform'
  | 'cable_tower'
  | 'lat_pulldown'
  | 'dumbbell_rack'
  | 'kettlebell_zone'
  | 'pullup_rig'
  | 'leg_press'
  | 'smith_machine'
  | 'preacher_curl'
  | 'rowing_machine'
  | 'treadmill'
  | 'ab_mat'
  | 'front_desk'
  | 'water_cooler'
  | 'smoothie_bar'
  | 'locker_bank'
  | 'arcade_speaker'
  | 'potted_plant'
  | 'mirror_wall'
  | 'lap_pool'
  | 'sauna_bench'
  | 'shower_stall'
  | 'changing_bench'
  | 'turnstile_gate'
  | 'espresso_bar'
  | 'bike_erg'
  | 'ski_erg'
  | 'cable_crossover';

export type RoomKind =
  | 'strength'
  | 'cardio'
  | 'turf'
  | 'pool'
  | 'sauna'
  | 'changing'
  | 'showers'
  | 'reception'
  | 'studio'
  | 'lobby';

export type WallSegmentKind = 'solid' | 'glass' | 'wet';
export type DoorKind = 'swing' | 'double' | 'turnstile' | 'open';
export type DoorOrientation = 'h' | 'v';
export type LevelConnectorKind = 'stairs' | 'elevator';

export type StationRotation = 0 | 1 | 2 | 3;

export type StationVariant =
  | 'standard'
  | 'pro_steel'
  | 'retro_gold'
  | 'stealth_black'
  | 'boutique_teal'
  | 'wood_craft';

export type WallStyle =
  | 'plaster'
  | 'brick'
  | 'slate'
  | 'concrete'
  | 'wood_panel'
  | 'pastel_tile';

export type LightingMood = 'morning' | 'day' | 'golden' | 'night';

export type GymAccent = 'crimson' | 'cobalt' | 'emerald' | 'amber' | 'violet' | 'monochrome';

export type SurroundingStyle =
  | 'retail_carpark'
  | 'suburban_garden'
  | 'city_street'
  | 'industrial_yard'
  | 'minimal';

export interface GymTheme {
  wallStyle: WallStyle;
  lighting: LightingMood;
  accent: GymAccent;
  surroundings?: SurroundingStyle;
}

export const DEFAULT_GYM_THEME: GymTheme = {
  wallStyle: 'plaster',
  lighting: 'day',
  accent: 'crimson',
  surroundings: 'retail_carpark',
};

export interface HevyStationBinding {
  templateIds?: string[];
  keywords?: string[];
  equipment?: string[];
}

export interface GymStation {
  id: string;
  kind: StationKind;
  x: number;
  y: number;
  rotation: StationRotation;
  label?: string;
  variant?: StationVariant;
  machineArchetype?: string;
  hevyBinding?: HevyStationBinding;
}

export interface GymFloorTile {
  x: number;
  y: number;
  kind: FloorKind;
}

export interface GymRoom {
  id: string;
  name: string;
  kind: RoomKind;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GymWallSegment {
  id?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: WallSegmentKind;
}

export interface GymDoor {
  id?: string;
  x: number;
  y: number;
  orientation: DoorOrientation;
  kind: DoorKind;
  swingDir?: 1 | -1;
}

export interface GymLevelConnector {
  id: string;
  kind: LevelConnectorKind;
  x: number;
  y: number;
  width?: number;
  height?: number;
  connectsLevels: string[];
  label?: string;
}

export interface GymGrid {
  width: number;
  height: number;
  defaultFloor: FloorKind;
}

export interface GymLevel {
  id: string;
  code: string;
  name: string;
  elevation: number;
  grid: GymGrid;
  floors: GymFloorTile[];
  rooms?: GymRoom[];
  walls?: GymWallSegment[];
  doors?: GymDoor[];
  connectors?: GymLevelConnector[];
  stations: GymStation[];
}

export interface GymLocation {
  city: string;
  country: string;
  lat: number;
  lng: number;
  brand?: string;
}

export interface GymSpec {
  schemaVersion: typeof GYM_SPEC_VERSION;
  id: string;
  name: string;
  description?: string;
  author?: string;
  createdAt: string;
  updatedAt: string;
  location?: GymLocation;
  theme?: GymTheme;
  amenities?: string[];
  levels: GymLevel[];
}

/**
 * Single-level view of a GymSpec for the 3D cutaway voxel renderer and single-floor helpers.
 */
export interface GymScene {
  id: string;
  gymId: string;
  levelId: string;
  levelCode: string;
  levelName: string;
  elevation: number;
  name: string;
  updatedAt: string;
  theme?: GymTheme;
  grid: GymGrid;
  floors: GymFloorTile[];
  rooms?: GymRoom[];
  walls?: GymWallSegment[];
  doors?: GymDoor[];
  connectors?: GymLevelConnector[];
  stations: GymStation[];
}

export type ParseGymSpecResult =
  | { ok: true; gym: GymSpec }
  | { ok: false; errors: string[] };

const FLOOR_KINDS = new Set<string>([
  'rubber',
  'turf',
  'wood',
  'concrete',
  'mat',
  'void',
  'pool_water',
  'pool_deck',
  'sauna_wood',
  'wet_tile',
  'tile',
]);

const STATION_KINDS = new Set<string>([
  'power_rack',
  'bench_press',
  'incline_bench',
  'deadlift_platform',
  'cable_tower',
  'lat_pulldown',
  'dumbbell_rack',
  'kettlebell_zone',
  'pullup_rig',
  'leg_press',
  'smith_machine',
  'preacher_curl',
  'rowing_machine',
  'treadmill',
  'ab_mat',
  'front_desk',
  'water_cooler',
  'smoothie_bar',
  'locker_bank',
  'arcade_speaker',
  'potted_plant',
  'mirror_wall',
  'lap_pool',
  'sauna_bench',
  'shower_stall',
  'changing_bench',
  'turnstile_gate',
  'espresso_bar',
  'bike_erg',
  'ski_erg',
  'cable_crossover',
]);

const ROOM_KINDS = new Set<string>([
  'strength',
  'cardio',
  'turf',
  'pool',
  'sauna',
  'changing',
  'showers',
  'reception',
  'studio',
  'lobby',
]);

const WALL_SEGMENT_KINDS = new Set<string>(['solid', 'glass', 'wet']);
const DOOR_KINDS = new Set<string>(['swing', 'double', 'turnstile', 'open']);
const DOOR_ORIENTATIONS = new Set<string>(['h', 'v']);
const CONNECTOR_KINDS = new Set<string>(['stairs', 'elevator']);

const STATION_VARIANTS = new Set<string>([
  'standard',
  'pro_steel',
  'retro_gold',
  'stealth_black',
  'boutique_teal',
  'wood_craft',
]);

const WALL_STYLES = new Set<string>([
  'plaster',
  'brick',
  'slate',
  'concrete',
  'wood_panel',
  'pastel_tile',
]);

const LIGHTING_MOODS = new Set<string>(['morning', 'day', 'golden', 'night']);
const GYM_ACCENTS = new Set<string>(['crimson', 'cobalt', 'emerald', 'amber', 'violet', 'monochrome']);
const SURROUNDING_STYLES = new Set<string>([
  'retail_carpark',
  'suburban_garden',
  'city_street',
  'industrial_yard',
  'minimal',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const cleaned = value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function getAllStations(gym: GymSpec): Array<{ level: GymLevel; station: GymStation }> {
  const result: Array<{ level: GymLevel; station: GymStation }> = [];
  for (const level of gym.levels) {
    for (const station of level.stations) {
      result.push({ level, station });
    }
  }
  return result;
}

export function getDefaultLevel(gym: GymSpec): GymLevel {
  return gym.levels.find((level) => level.elevation === 0) ?? gym.levels[0];
}

export function getLevelById(gym: GymSpec, levelId?: string): GymLevel {
  if (levelId) {
    const match = gym.levels.find((level) => level.id === levelId);
    if (match) return match;
  }
  return getDefaultLevel(gym);
}

export function toGymScene(gym: GymSpec, levelId?: string): GymScene {
  const level = getLevelById(gym, levelId);
  return {
    id: `${gym.id}:${level.id}`,
    gymId: gym.id,
    levelId: level.id,
    levelCode: level.code,
    levelName: level.name,
    elevation: level.elevation,
    name: gym.name,
    updatedAt: gym.updatedAt,
    theme: gym.theme,
    grid: level.grid,
    floors: level.floors,
    rooms: level.rooms,
    walls: level.walls,
    doors: level.doors,
    connectors: level.connectors,
    stations: level.stations,
  };
}

function parseLevel(
  raw: unknown,
  levelIndex: number,
  seenLevelIds: Set<string>,
  seenStationIds: Set<string>,
  errors: string[],
): GymLevel | null {
  const prefix = `levels[${levelIndex}]`;
  if (!isRecord(raw)) {
    errors.push(`${prefix} must be an object.`);
    return null;
  }

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) {
    errors.push(`${prefix}.id must be a non-empty string.`);
  } else if (seenLevelIds.has(id)) {
    errors.push(`Duplicate level id "${id}".`);
  } else {
    seenLevelIds.add(id);
  }

  const code = typeof raw.code === 'string' ? raw.code.trim() : '';
  if (!code) {
    errors.push(`${prefix}.code must be a non-empty string.`);
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) {
    errors.push(`${prefix}.name must be a non-empty string.`);
  }

  const elevation = raw.elevation;
  if (typeof elevation !== 'number' || !Number.isInteger(elevation)) {
    errors.push(`${prefix}.elevation must be an integer.`);
  }

  let width = 10;
  let height = 10;
  let defaultFloor: FloorKind = 'rubber';
  if (!isRecord(raw.grid)) {
    errors.push(`${prefix}.grid must be an object with width, height, and defaultFloor.`);
  } else {
    if (
      typeof raw.grid.width !== 'number' ||
      !Number.isInteger(raw.grid.width) ||
      raw.grid.width < 4 ||
      raw.grid.width > 24
    ) {
      errors.push(`${prefix}.grid.width must be an integer between 4 and 24.`);
    } else {
      width = raw.grid.width;
    }

    if (
      typeof raw.grid.height !== 'number' ||
      !Number.isInteger(raw.grid.height) ||
      raw.grid.height < 4 ||
      raw.grid.height > 24
    ) {
      errors.push(`${prefix}.grid.height must be an integer between 4 and 24.`);
    } else {
      height = raw.grid.height;
    }

    if (typeof raw.grid.defaultFloor !== 'string' || !FLOOR_KINDS.has(raw.grid.defaultFloor)) {
      errors.push(`${prefix}.grid.defaultFloor must be a valid floor kind.`);
    } else {
      defaultFloor = raw.grid.defaultFloor as FloorKind;
    }
  }

  const floors: GymFloorTile[] = [];
  if (raw.floors !== undefined) {
    if (!Array.isArray(raw.floors)) {
      errors.push(`${prefix}.floors must be an array.`);
    } else {
      for (let i = 0; i < raw.floors.length; i++) {
        const tile = raw.floors[i];
        if (!isRecord(tile)) {
          errors.push(`${prefix}.floors[${i}] must be an object.`);
          continue;
        }
        const x = tile.x;
        const y = tile.y;
        const kind = tile.kind;
        if (
          typeof x !== 'number' ||
          !Number.isInteger(x) ||
          x < 0 ||
          x >= width ||
          typeof y !== 'number' ||
          !Number.isInteger(y) ||
          y < 0 ||
          y >= height
        ) {
          errors.push(`${prefix}.floors[${i}] coordinates out of grid bounds.`);
          continue;
        }
        if (typeof kind !== 'string' || !FLOOR_KINDS.has(kind)) {
          errors.push(`${prefix}.floors[${i}].kind is invalid.`);
          continue;
        }
        floors.push({ x, y, kind: kind as FloorKind });
      }
    }
  }

  let rooms: GymRoom[] | undefined;
  if (raw.rooms !== undefined) {
    if (!Array.isArray(raw.rooms)) {
      errors.push(`${prefix}.rooms must be an array.`);
    } else {
      rooms = [];
      const seenRoomIds = new Set<string>();
      for (let i = 0; i < raw.rooms.length; i++) {
        const r = raw.rooms[i];
        if (!isRecord(r)) {
          errors.push(`${prefix}.rooms[${i}] must be an object.`);
          continue;
        }
        const roomId = typeof r.id === 'string' ? r.id.trim() : '';
        if (!roomId) {
          errors.push(`${prefix}.rooms[${i}].id is required.`);
          continue;
        }
        if (seenRoomIds.has(roomId)) {
          errors.push(`${prefix}.rooms[${i}] duplicate room id "${roomId}".`);
          continue;
        }
        seenRoomIds.add(roomId);

        const roomName = typeof r.name === 'string' ? r.name.trim() : '';
        if (!roomName) {
          errors.push(`${prefix}.rooms[${i}].name is required.`);
          continue;
        }
        if (typeof r.kind !== 'string' || !ROOM_KINDS.has(r.kind)) {
          errors.push(`${prefix}.rooms[${i}].kind "${String(r.kind)}" is invalid.`);
          continue;
        }
        const rx = r.x;
        const ry = r.y;
        const rw = r.width;
        const rh = r.height;
        if (
          typeof rx !== 'number' ||
          !Number.isInteger(rx) ||
          typeof ry !== 'number' ||
          !Number.isInteger(ry) ||
          typeof rw !== 'number' ||
          !Number.isInteger(rw) ||
          typeof rh !== 'number' ||
          !Number.isInteger(rh) ||
          rx < 0 ||
          ry < 0 ||
          rw < 1 ||
          rh < 1 ||
          rx + rw > width ||
          ry + rh > height
        ) {
          errors.push(`${prefix}.rooms[${i}] bounds are out of grid range.`);
          continue;
        }
        rooms.push({
          id: roomId,
          name: roomName,
          kind: r.kind as RoomKind,
          x: rx,
          y: ry,
          width: rw,
          height: rh,
        });
      }
    }
  }

  let walls: GymWallSegment[] | undefined;
  if (raw.walls !== undefined) {
    if (!Array.isArray(raw.walls)) {
      errors.push(`${prefix}.walls must be an array.`);
    } else {
      walls = [];
      for (let i = 0; i < raw.walls.length; i++) {
        const w = raw.walls[i];
        if (!isRecord(w)) {
          errors.push(`${prefix}.walls[${i}] must be an object.`);
          continue;
        }
        const { x1, y1, x2, y2, kind } = w;
        if (
          typeof x1 !== 'number' ||
          !Number.isInteger(x1) ||
          typeof y1 !== 'number' ||
          !Number.isInteger(y1) ||
          typeof x2 !== 'number' ||
          !Number.isInteger(x2) ||
          typeof y2 !== 'number' ||
          !Number.isInteger(y2) ||
          x1 < 0 ||
          x1 > width ||
          x2 < 0 ||
          x2 > width ||
          y1 < 0 ||
          y1 > height ||
          y2 < 0 ||
          y2 > height
        ) {
          errors.push(`${prefix}.walls[${i}] coordinates out of grid corner bounds.`);
          continue;
        }
        if (x1 === x2 && y1 === y2) {
          errors.push(`${prefix}.walls[${i}] must have non-zero length.`);
          continue;
        }
        if (typeof kind !== 'string' || !WALL_SEGMENT_KINDS.has(kind)) {
          errors.push(`${prefix}.walls[${i}].kind "${String(kind)}" is invalid.`);
          continue;
        }
        const wallSeg: GymWallSegment = { x1, y1, x2, y2, kind: kind as WallSegmentKind };
        if (typeof w.id === 'string' && w.id.trim()) {
          wallSeg.id = w.id.trim();
        }
        walls.push(wallSeg);
      }
    }
  }

  let doors: GymDoor[] | undefined;
  if (raw.doors !== undefined) {
    if (!Array.isArray(raw.doors)) {
      errors.push(`${prefix}.doors must be an array.`);
    } else {
      doors = [];
      for (let i = 0; i < raw.doors.length; i++) {
        const d = raw.doors[i];
        if (!isRecord(d)) {
          errors.push(`${prefix}.doors[${i}] must be an object.`);
          continue;
        }
        const { x, y, orientation, kind, swingDir } = d;
        if (typeof orientation !== 'string' || !DOOR_ORIENTATIONS.has(orientation)) {
          errors.push(`${prefix}.doors[${i}].orientation must be "h" or "v".`);
          continue;
        }
        if (
          typeof x !== 'number' ||
          !Number.isInteger(x) ||
          typeof y !== 'number' ||
          !Number.isInteger(y) ||
          x < 0 ||
          y < 0 ||
          x > width ||
          y > height ||
          (orientation === 'h' && x >= width) ||
          (orientation === 'v' && y >= height)
        ) {
          errors.push(`${prefix}.doors[${i}] coordinates out of grid bounds.`);
          continue;
        }
        if (typeof kind !== 'string' || !DOOR_KINDS.has(kind)) {
          errors.push(`${prefix}.doors[${i}].kind "${String(kind)}" is invalid.`);
          continue;
        }
        if (swingDir !== undefined && swingDir !== 1 && swingDir !== -1) {
          errors.push(`${prefix}.doors[${i}].swingDir must be 1 or -1.`);
          continue;
        }
        const door: GymDoor = {
          x,
          y,
          orientation: orientation as DoorOrientation,
          kind: kind as DoorKind,
        };
        if (typeof d.id === 'string' && d.id.trim()) {
          door.id = d.id.trim();
        }
        if (swingDir === 1 || swingDir === -1) {
          door.swingDir = swingDir;
        }
        doors.push(door);
      }
    }
  }

  let connectors: GymLevelConnector[] | undefined;
  if (raw.connectors !== undefined) {
    if (!Array.isArray(raw.connectors)) {
      errors.push(`${prefix}.connectors must be an array.`);
    } else {
      connectors = [];
      const seenConnectorIds = new Set<string>();
      for (let i = 0; i < raw.connectors.length; i++) {
        const c = raw.connectors[i];
        if (!isRecord(c)) {
          errors.push(`${prefix}.connectors[${i}] must be an object.`);
          continue;
        }
        const connId = typeof c.id === 'string' ? c.id.trim() : '';
        if (!connId) {
          errors.push(`${prefix}.connectors[${i}].id is required.`);
          continue;
        }
        if (seenConnectorIds.has(connId)) {
          errors.push(`${prefix}.connectors[${i}] duplicate connector id "${connId}".`);
          continue;
        }
        seenConnectorIds.add(connId);

        if (typeof c.kind !== 'string' || !CONNECTOR_KINDS.has(c.kind)) {
          errors.push(`${prefix}.connectors[${i}].kind must be "stairs" or "elevator".`);
          continue;
        }

        const cx = c.x;
        const cy = c.y;
        if (
          typeof cx !== 'number' ||
          !Number.isInteger(cx) ||
          cx < 0 ||
          cx >= width ||
          typeof cy !== 'number' ||
          !Number.isInteger(cy) ||
          cy < 0 ||
          cy >= height
        ) {
          errors.push(`${prefix}.connectors[${i}] coordinates out of grid bounds.`);
          continue;
        }

        let cw: number | undefined;
        if (c.width !== undefined) {
          if (typeof c.width !== 'number' || !Number.isInteger(c.width) || c.width < 1 || cx + c.width > width) {
            errors.push(`${prefix}.connectors[${i}].width is out of grid bounds.`);
            continue;
          }
          cw = c.width;
        }

        let ch: number | undefined;
        if (c.height !== undefined) {
          if (typeof c.height !== 'number' || !Number.isInteger(c.height) || c.height < 1 || cy + c.height > height) {
            errors.push(`${prefix}.connectors[${i}].height is out of grid bounds.`);
            continue;
          }
          ch = c.height;
        }

        const connectsLevels = asStringArray(c.connectsLevels);
        if (!connectsLevels) {
          errors.push(`${prefix}.connectors[${i}].connectsLevels must be a non-empty array of level IDs.`);
          continue;
        }

        const connector: GymLevelConnector = {
          id: connId,
          kind: c.kind as LevelConnectorKind,
          x: cx,
          y: cy,
          connectsLevels,
        };
        if (cw !== undefined) connector.width = cw;
        if (ch !== undefined) connector.height = ch;
        if (typeof c.label === 'string' && c.label.trim()) {
          connector.label = c.label.trim();
        }
        connectors.push(connector);
      }
    }
  }

  const stations: GymStation[] = [];
  if (!Array.isArray(raw.stations)) {
    errors.push(`${prefix}.stations must be an array.`);
  } else {
    for (let i = 0; i < raw.stations.length; i++) {
      const s = raw.stations[i];
      if (!isRecord(s)) {
        errors.push(`${prefix}.stations[${i}] must be an object.`);
        continue;
      }
      const stationId = typeof s.id === 'string' ? s.id.trim() : '';
      if (!stationId) {
        errors.push(`${prefix}.stations[${i}].id is required.`);
        continue;
      }
      if (seenStationIds.has(stationId)) {
        errors.push(`Duplicate station id "${stationId}".`);
        continue;
      }
      seenStationIds.add(stationId);

      if (typeof s.kind !== 'string' || !STATION_KINDS.has(s.kind)) {
        errors.push(`${prefix}.stations[${i}].kind "${String(s.kind)}" is not supported.`);
        continue;
      }

      const x = s.x;
      const y = s.y;
      if (
        typeof x !== 'number' ||
        !Number.isInteger(x) ||
        x < 0 ||
        x >= width ||
        typeof y !== 'number' ||
        !Number.isInteger(y) ||
        y < 0 ||
        y >= height
      ) {
        errors.push(`${prefix}.stations[${i}] coordinates out of grid bounds.`);
        continue;
      }

      const rotation = s.rotation;
      if (rotation !== 0 && rotation !== 1 && rotation !== 2 && rotation !== 3) {
        errors.push(`${prefix}.stations[${i}].rotation must be 0, 1, 2, or 3.`);
        continue;
      }

      let variant: StationVariant | undefined;
      if (s.variant !== undefined) {
        if (typeof s.variant !== 'string' || !STATION_VARIANTS.has(s.variant)) {
          errors.push(`${prefix}.stations[${i}].variant "${String(s.variant)}" is invalid.`);
          continue;
        }
        variant = s.variant as StationVariant;
      }

      let hevyBinding: HevyStationBinding | undefined;
      if (isRecord(s.hevyBinding)) {
        const templateIds = asStringArray(s.hevyBinding.templateIds);
        const keywords = asStringArray(s.hevyBinding.keywords);
        const equipment = asStringArray(s.hevyBinding.equipment);
        const binding: HevyStationBinding = {};
        if (templateIds) binding.templateIds = templateIds;
        if (keywords) binding.keywords = keywords;
        if (equipment) binding.equipment = equipment;
        hevyBinding = binding;
      }

      const station: GymStation = {
        id: stationId,
        kind: s.kind as StationKind,
        x,
        y,
        rotation,
      };
      if (typeof s.label === 'string' && s.label.trim()) {
        station.label = s.label.trim();
      }
      if (variant !== undefined) {
        station.variant = variant;
      }
      if (typeof s.machineArchetype === 'string' && s.machineArchetype.trim()) {
        station.machineArchetype = s.machineArchetype.trim();
      }
      if (hevyBinding !== undefined) {
        station.hevyBinding = hevyBinding;
      }
      stations.push(station);
    }
  }

  const level: GymLevel = {
    id,
    code,
    name,
    elevation: typeof elevation === 'number' && Number.isInteger(elevation) ? elevation : 0,
    grid: { width, height, defaultFloor },
    floors,
    stations,
  };
  if (rooms !== undefined) level.rooms = rooms;
  if (walls !== undefined) level.walls = walls;
  if (doors !== undefined) level.doors = doors;
  if (connectors !== undefined) level.connectors = connectors;
  return level;
}

export function parseGymSpec(input: unknown): ParseGymSpecResult {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ['Root value must be a JSON object.'] };
  }

  if (input.schemaVersion !== GYM_SPEC_VERSION) {
    errors.push(`schemaVersion must be "${GYM_SPEC_VERSION}".`);
  }

  const id = typeof input.id === 'string' ? input.id.trim() : '';
  if (!id) errors.push('id must be a non-empty string.');

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) errors.push('name must be a non-empty string.');

  let theme: GymTheme | undefined;
  if (input.theme !== undefined) {
    if (!isRecord(input.theme)) {
      errors.push('theme must be an object when provided.');
    } else {
      const wallStyle =
        typeof input.theme.wallStyle === 'string' && WALL_STYLES.has(input.theme.wallStyle)
          ? (input.theme.wallStyle as WallStyle)
          : null;
      const lighting =
        typeof input.theme.lighting === 'string' && LIGHTING_MOODS.has(input.theme.lighting)
          ? (input.theme.lighting as LightingMood)
          : null;
      const accent =
        typeof input.theme.accent === 'string' && GYM_ACCENTS.has(input.theme.accent)
          ? (input.theme.accent as GymAccent)
          : null;
      let surroundings: SurroundingStyle | undefined;
      if (input.theme.surroundings !== undefined) {
        if (
          typeof input.theme.surroundings === 'string' &&
          SURROUNDING_STYLES.has(input.theme.surroundings)
        ) {
          surroundings = input.theme.surroundings as SurroundingStyle;
        } else {
          errors.push('theme.surroundings is invalid.');
        }
      }
      if (!wallStyle) errors.push('theme.wallStyle is invalid.');
      if (!lighting) errors.push('theme.lighting is invalid.');
      if (!accent) errors.push('theme.accent is invalid.');
      if (wallStyle && lighting && accent) {
        theme = surroundings !== undefined ? { wallStyle, lighting, accent, surroundings } : { wallStyle, lighting, accent };
      }
    }
  }

  let location: GymLocation | undefined;
  if (input.location !== undefined) {
    if (!isRecord(input.location)) {
      errors.push('location must be an object when provided.');
    } else {
      const { city, country, lat, lng, brand } = input.location;
      if (typeof city !== 'string' || !city.trim()) errors.push('location.city is required.');
      if (typeof country !== 'string' || !country.trim()) errors.push('location.country is required.');
      if (typeof lat !== 'number' || lat < -90 || lat > 90) {
        errors.push('location.lat must be a number between -90 and 90.');
      }
      if (typeof lng !== 'number' || lng < -180 || lng > 180) {
        errors.push('location.lng must be a number between -180 and 180.');
      }
      if (
        typeof city === 'string' &&
        typeof country === 'string' &&
        typeof lat === 'number' &&
        typeof lng === 'number'
      ) {
        location = {
          city: city.trim(),
          country: country.trim(),
          lat,
          lng,
        };
        if (typeof brand === 'string' && brand.trim()) {
          location.brand = brand.trim();
        }
      }
    }
  }

  let amenities: string[] | undefined;
  if (input.amenities !== undefined) {
    if (!Array.isArray(input.amenities)) {
      errors.push('amenities must be an array of non-empty strings.');
    } else {
      const cleaned: string[] = [];
      for (let i = 0; i < input.amenities.length; i++) {
        const item = input.amenities[i];
        if (typeof item !== 'string' || !item.trim()) {
          errors.push(`amenities[${i}] must be a non-empty string.`);
          continue;
        }
        cleaned.push(item.trim());
      }
      amenities = cleaned;
    }
  }

  const levels: GymLevel[] = [];
  const seenLevelIds = new Set<string>();
  const seenStationIds = new Set<string>();
  if (!Array.isArray(input.levels) || input.levels.length === 0) {
    errors.push('levels must be a non-empty array.');
  } else {
    for (let i = 0; i < input.levels.length; i++) {
      const parsedLevel = parseLevel(input.levels[i], i, seenLevelIds, seenStationIds, errors);
      if (parsedLevel) {
        levels.push(parsedLevel);
      }
    }

    // Validate cross-level connector targets once all level IDs are collected.
    for (const level of levels) {
      for (const connector of level.connectors ?? []) {
        for (const targetLevelId of connector.connectsLevels) {
          if (!seenLevelIds.has(targetLevelId)) {
            errors.push(
              `Level "${level.id}" connector "${connector.id}" references unknown level "${targetLevelId}".`,
            );
          } else if (targetLevelId === level.id) {
            errors.push(
              `Level "${level.id}" connector "${connector.id}" cannot connect a level to itself.`,
            );
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const nowIso = new Date().toISOString();
  const gym: GymSpec = {
    schemaVersion: GYM_SPEC_VERSION,
    id,
    name,
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : nowIso,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : nowIso,
    levels,
  };
  if (typeof input.description === 'string' && input.description.trim()) {
    gym.description = input.description.trim();
  }
  if (typeof input.author === 'string' && input.author.trim()) {
    gym.author = input.author.trim();
  }
  if (location !== undefined) gym.location = location;
  if (theme !== undefined) gym.theme = theme;
  if (amenities !== undefined) gym.amenities = amenities;

  return { ok: true, gym };
}

export function serializeGymSpec(gym: GymSpec): string {
  return `${JSON.stringify(gym, null, 2)}\n`;
}

export function parseGymSpecJson(jsonText: string): ParseGymSpecResult {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return parseGymSpec(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON';
    return { ok: false, errors: [`JSON syntax error: ${message}`] };
  }
}
