import type {
  FloorKind,
  GymAccent,
  LightingMood,
  StationKind,
  StationVariant,
  SurroundingStyle,
  WallStyle,
} from './schema';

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

export const STATION_VARIANT_CATALOG: ReadonlyArray<{
  id: StationVariant;
  name: string;
  description: string;
}> = [
  { id: 'standard', name: 'Classic Iron', description: 'Matte steel + crimson leather' },
  { id: 'pro_steel', name: 'Pro Chrome', description: 'Bright chrome + cobalt pads' },
  { id: 'retro_gold', name: 'Venice Gold', description: '70s brass frame + amber leather' },
  { id: 'stealth_black', name: 'Stealth Ops', description: 'Obsidian frame + charcoal pads' },
  { id: 'boutique_teal', name: 'Boutique Teal', description: 'Clean white frame + teal pads' },
  { id: 'wood_craft', name: 'Nordic Wood', description: 'Walnut/maple trim + forest pads' },
];

export const WALL_STYLE_CATALOG: ReadonlyArray<{ id: WallStyle; name: string }> = [
  { id: 'plaster', name: 'Sunlit Plaster' },
  { id: 'brick', name: 'Loft Brick' },
  { id: 'slate', name: 'Boutique Slate' },
  { id: 'concrete', name: 'Raw Concrete' },
  { id: 'wood_panel', name: 'Nordic Timber' },
  { id: 'pastel_tile', name: 'Retro Studio' },
];

export const LIGHTING_MOOD_CATALOG: ReadonlyArray<{ id: LightingMood; name: string }> = [
  { id: 'morning', name: 'Morning' },
  { id: 'day', name: 'Daylight' },
  { id: 'golden', name: 'Golden Hr' },
  { id: 'night', name: '24H Night' },
];

export const GYM_ACCENT_CATALOG: ReadonlyArray<{ id: GymAccent; name: string }> = [
  { id: 'crimson', name: 'Crimson' },
  { id: 'cobalt', name: 'Cobalt' },
  { id: 'emerald', name: 'Emerald' },
  { id: 'amber', name: 'Amber' },
  { id: 'violet', name: 'Violet' },
  { id: 'monochrome', name: 'Mono' },
];

export const SURROUNDING_STYLE_CATALOG: ReadonlyArray<{
  id: SurroundingStyle;
  name: string;
  description: string;
}> = [
  { id: 'retail_carpark', name: 'Retail Car Park', description: 'Asphalt stalls, parked cars, sidewalk & lamps' },
  { id: 'suburban_garden', name: 'Home Garden', description: 'Lawn, timber fence, driveway & trees' },
  { id: 'city_street', name: 'City Corner', description: 'Crosswalk, vending machine, bike rack & street' },
  { id: 'industrial_yard', name: 'Industrial Yard', description: 'Concrete lot, bollards, strongman tires & lights' },
  { id: 'minimal', name: 'Minimal Cutout', description: 'Floating room diorama only' },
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
    defaultKeywords: ['incline', 'dumbbell press', 'chest fly', 'skullcrusher'],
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
    kind: 'smith_machine',
    name: 'Smith Machine',
    shortLabel: 'SMITH',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['smith', 'smith squat', 'smith bench', 'smith calf'],
    defaultEquipment: ['machine'],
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
    kind: 'preacher_curl',
    name: 'Preacher Curl',
    shortLabel: 'PREACH',
    category: 'strength',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['preacher', 'ez bar curl', 'spider curl', 'concentration curl'],
    defaultEquipment: ['barbell', 'dumbbell'],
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
    kind: 'rowing_machine',
    name: 'Rowing Erg',
    shortLabel: 'ROW ERG',
    category: 'cardio',
    walkable: false,
    isEquipment: true,
    defaultKeywords: ['rowing', 'erg', 'rower', 'skierg'],
    defaultEquipment: ['cardio'],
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
    kind: 'smoothie_bar',
    name: 'Protein Shake Bar',
    shortLabel: 'SHAKES',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
  },
  {
    kind: 'locker_bank',
    name: 'Locker Bank',
    shortLabel: 'LOCKERS',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
  },
  {
    kind: 'arcade_speaker',
    name: 'Gym Boombox',
    shortLabel: 'SPEAKER',
    category: 'decor',
    walkable: false,
    isEquipment: false,
    defaultKeywords: [],
    defaultEquipment: [],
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
