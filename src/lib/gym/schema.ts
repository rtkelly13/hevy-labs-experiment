export const GYM_SPEC_VERSION = 'hevy-gym/v1' as const;

export type FloorKind = 'rubber' | 'turf' | 'wood' | 'concrete' | 'mat' | 'void';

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
  | 'treadmill'
  | 'ab_mat'
  | 'front_desk'
  | 'water_cooler'
  | 'potted_plant'
  | 'mirror_wall';

export type StationRotation = 0 | 1 | 2 | 3;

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
  hevyBinding?: HevyStationBinding;
}

export interface GymFloorTile {
  x: number;
  y: number;
  kind: FloorKind;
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
  grid: {
    width: number;
    height: number;
    defaultFloor: FloorKind;
  };
  floors: GymFloorTile[];
  stations: GymStation[];
}

export type ParseGymSpecResult =
  | { ok: true; gym: GymSpec }
  | { ok: false; errors: string[] };

const FLOOR_KINDS = new Set<string>(['rubber', 'turf', 'wood', 'concrete', 'mat', 'void']);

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
  'treadmill',
  'ab_mat',
  'front_desk',
  'water_cooler',
  'potted_plant',
  'mirror_wall',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const cleaned = value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return cleaned.length > 0 ? cleaned : undefined;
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

  let width = 10;
  let height = 10;
  let defaultFloor: FloorKind = 'rubber';
  if (!isRecord(input.grid)) {
    errors.push('grid must be an object with width, height, and defaultFloor.');
  } else {
    if (
      typeof input.grid.width !== 'number' ||
      !Number.isInteger(input.grid.width) ||
      input.grid.width < 4 ||
      input.grid.width > 24
    ) {
      errors.push('grid.width must be an integer between 4 and 24.');
    } else {
      width = input.grid.width;
    }

    if (
      typeof input.grid.height !== 'number' ||
      !Number.isInteger(input.grid.height) ||
      input.grid.height < 4 ||
      input.grid.height > 24
    ) {
      errors.push('grid.height must be an integer between 4 and 24.');
    } else {
      height = input.grid.height;
    }

    if (typeof input.grid.defaultFloor !== 'string' || !FLOOR_KINDS.has(input.grid.defaultFloor)) {
      errors.push('grid.defaultFloor must be a valid floor kind.');
    } else {
      defaultFloor = input.grid.defaultFloor as FloorKind;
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
          brand: typeof brand === 'string' && brand.trim() ? brand.trim() : undefined,
        };
      }
    }
  }

  const floors: GymFloorTile[] = [];
  if (input.floors !== undefined) {
    if (!Array.isArray(input.floors)) {
      errors.push('floors must be an array.');
    } else {
      for (let i = 0; i < input.floors.length; i++) {
        const tile = input.floors[i];
        if (!isRecord(tile)) {
          errors.push(`floors[${i}] must be an object.`);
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
          errors.push(`floors[${i}] coordinates out of grid bounds.`);
          continue;
        }
        if (typeof kind !== 'string' || !FLOOR_KINDS.has(kind)) {
          errors.push(`floors[${i}].kind is invalid.`);
          continue;
        }
        floors.push({ x, y, kind: kind as FloorKind });
      }
    }
  }

  const stations: GymStation[] = [];
  const seenStationIds = new Set<string>();
  if (!Array.isArray(input.stations)) {
    errors.push('stations must be an array.');
  } else {
    for (let i = 0; i < input.stations.length; i++) {
      const raw = input.stations[i];
      if (!isRecord(raw)) {
        errors.push(`stations[${i}] must be an object.`);
        continue;
      }
      const stationId = typeof raw.id === 'string' ? raw.id.trim() : '';
      if (!stationId) {
        errors.push(`stations[${i}].id is required.`);
        continue;
      }
      if (seenStationIds.has(stationId)) {
        errors.push(`Duplicate station id "${stationId}".`);
        continue;
      }
      seenStationIds.add(stationId);

      if (typeof raw.kind !== 'string' || !STATION_KINDS.has(raw.kind)) {
        errors.push(`stations[${i}].kind "${String(raw.kind)}" is not supported.`);
        continue;
      }

      const x = raw.x;
      const y = raw.y;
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
        errors.push(`stations[${i}] coordinates out of grid bounds.`);
        continue;
      }

      const rotation = raw.rotation;
      if (rotation !== 0 && rotation !== 1 && rotation !== 2 && rotation !== 3) {
        errors.push(`stations[${i}].rotation must be 0, 1, 2, or 3.`);
        continue;
      }

      let hevyBinding: HevyStationBinding | undefined;
      if (isRecord(raw.hevyBinding)) {
        hevyBinding = {
          templateIds: asStringArray(raw.hevyBinding.templateIds),
          keywords: asStringArray(raw.hevyBinding.keywords),
          equipment: asStringArray(raw.hevyBinding.equipment),
        };
      }

      stations.push({
        id: stationId,
        kind: raw.kind as StationKind,
        x,
        y,
        rotation,
        label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : undefined,
        hevyBinding,
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    gym: {
      schemaVersion: GYM_SPEC_VERSION,
      id,
      name,
      description:
        typeof input.description === 'string' && input.description.trim()
          ? input.description.trim()
          : undefined,
      author:
        typeof input.author === 'string' && input.author.trim() ? input.author.trim() : undefined,
      createdAt: typeof input.createdAt === 'string' ? input.createdAt : nowIso,
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : nowIso,
      location,
      grid: { width, height, defaultFloor },
      floors,
      stations,
    },
  };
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
