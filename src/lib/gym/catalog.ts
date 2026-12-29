import type { FloorKind, StationKind } from './schema';

export type StationCategory = 'strength' | 'functional' | 'cardio' | 'decor';

export interface StationDefinition {
  kind: StationKind;
  name: string;
  shortLabel: string;
  category: StationCategory;
  walkable: boolean;
  isEquipment: boolean;
  defaultKeywords: readonly string[];
  defaultEquipment: readonly string[];
}

export interface FloorDefinition {
  kind: FloorKind;
  name: string;
  walkable: boolean;
}

export const FLOOR_CATALOG: readonly FloorDefinition[] = [
  { kind: 'rubber', name: 'Rubber Tile', walkable: true },
  { kind: 'turf', name: 'Sprint Turf', walkable: true },
  { kind: 'wood', name: 'Lifting Wood', walkable: true },
  { kind: 'concrete', name: 'Raw Concrete', walkable: true },
  { kind: 'mat', name: 'Foam Mat', walkable: true },
  { kind: 'void', name: 'Cutout / Void', walkable: false },
];

export const STATION_CATALOG: readonly StationDefinition[] = [
  {
    kind: 'power_rack',
    name: 'Power Rack',
    shortLabel: 'RACK',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['squat', 'overhead press', 'shoulder press', 'military press', 'barbell row', 'rack pull', 'front squat'],
    defaultEquipment: ['barbell'],
  },
  {
    kind: 'bench_press',
    name: 'Flat Bench Press',
    shortLabel: 'BENCH',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['bench press', 'close grip bench', 'chest press', 'floor press'],
    defaultEquipment: ['barbell'],
  },
  {
    kind: 'incline_bench',
    name: 'Incline Bench',
    shortLabel: 'INCLINE',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['incline', 'dumbbell press', 'chest fly', 'skullcrusher', 'preacher'],
    defaultEquipment: ['dumbbell'],
  },
  {
    kind: 'deadlift_platform',
    name: 'Deadlift Platform',
    shortLabel: 'DLIFT',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['deadlift', 'romanian deadlift', 'rdl', 'clean', 'snatch', 'hip thrust', 'barbell shrug'],
    defaultEquipment: ['barbell'],
  },
  {
    kind: 'cable_tower',
    name: 'Cable Tower',
    shortLabel: 'CABLE',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['cable', 'seated cable row', 'tricep pushdown', 'face pull', 'cable fly', 'cable curl'],
    defaultEquipment: ['cable', 'machine'],
  },
  {
    kind: 'lat_pulldown',
    name: 'Lat Pulldown',
    shortLabel: 'LAT',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['lat pulldown', 'pulldown', 'straight arm pulldown'],
    defaultEquipment: ['machine', 'cable'],
  },
  {
    kind: 'dumbbell_rack',
    name: 'Dumbbell Rack',
    shortLabel: 'DB RACK',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['dumbbell', 'lateral raise', 'bicep curl', 'hammer curl', 'split squat', 'bulgarian', 'lunge', 'arnold press', 'goblet'],
    defaultEquipment: ['dumbbell'],
  },
  {
    kind: 'kettlebell_zone',
    name: 'Kettlebell Zone',
    shortLabel: 'KB ZONE',
    category: 'functional',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['kettlebell', 'swing', 'turkish get up', 'goblet squat (kettlebell)', 'clean and press'],
    defaultEquipment: ['kettlebell'],
  },
  {
    kind: 'pullup_rig',
    name: 'Pull-Up Rig',
    shortLabel: 'RIG',
    category: 'functional',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['pull up', 'chin up', 'dip', 'hanging leg raise', 'toes to bar', 'muscle up'],
    defaultEquipment: ['none', 'suspension'],
  },
  {
    kind: 'leg_press',
    name: 'Leg Press',
    shortLabel: 'LEG PRS',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['leg press', 'hack squat', 'calf raise', 'leg extension', 'leg curl'],
    defaultEquipment: ['machine', 'plate'],
  },
  {
    kind: 'treadmill',
    name: 'Treadmill',
    shortLabel: 'CARDIO',
    category: 'cardio',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['run', 'treadmill', 'walk', 'sprint', 'jog', 'incline walk'],
    defaultEquipment: ['cardio'],
  },
  {
    kind: 'ab_mat',
    name: 'Core / Floor Mat',
    shortLabel: 'MAT',
    category: 'functional',
    walkable: true,
    isEquipment: true,
    defaultKeywords: ['ab wheel', 'plank', 'crunch', 'sit up', 'push up', 'russian twist', 'dead bug', 'stretch'],
    defaultEquipment: ['none', 'other'],
  },
  {
    kind: 'front_desk',
    name: 'Check-In Desk',
    shortLabel: 'DESK',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
  },
  {
    kind: 'water_cooler',
    name: 'Water Cooler',
    shortLabel: 'WATER',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
  },
  {
    kind: 'potted_plant',
    name: 'Lobby Plant',
    shortLabel: 'PLANT',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
  },
  {
    kind: 'mirror_wall',
    name: 'Mirror Stand',
    shortLabel: 'MIRROR',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
  },
];

export const STATION_BY_KIND: Record<StationKind, StationDefinition> = Object.fromEntries(
  STATION_CATALOG.map((def) => [def.kind, def]),
) as Record<StationKind, StationDefinition>;

export const FLOOR_BY_KIND: Record<FloorKind, FloorDefinition> = Object.fromEntries(
  FLOOR_CATALOG.map((def) => [def.kind, def]),
) as Record<FloorKind, FloorDefinition>;
