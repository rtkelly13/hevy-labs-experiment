import type { GymSpec, SurroundingStyle } from '@/lib/gym/schema';
import { VOXEL_FLAG_EMISSIVE, type GymMaterialId } from './materials';
import { VoxelGrid, bakeVoxelGrid, type BakedVoxelStack } from './voxelGrid';

export type ExteriorPropKind =
  | 'car_red'
  | 'car_blue'
  | 'car_cream'
  | 'suv_slate'
  | 'street_lamp'
  | 'street_tree'
  | 'hedge_bush'
  | 'bike_rack'
  | 'vending_machine'
  | 'strongman_tire'
  | 'bollard'
  | 'gym_sign';

export interface ExteriorPropInstance {
  kind: ExteriorPropKind;
  /** World tile coordinates (can be negative or >= grid.width/height, sitting in the exterior margin). */
  tx: number;
  ty: number;
  rotation: number;
  castsLightPool?: boolean;
}

const M = {
  RUBBER: 1 as GymMaterialId,
  WOOD: 4 as GymMaterialId,
  CONCRETE: 5 as GymMaterialId,
  TRIM: 8 as GymMaterialId,
  IRON: 9 as GymMaterialId,
  CHROME: 10 as GymMaterialId,
  LEATHER: 11 as GymMaterialId,
  PLATE_RED: 13 as GymMaterialId,
  PLATE_BLUE: 14 as GymMaterialId,
  PLATE_YELLOW: 15 as GymMaterialId,
  PLATE_GREEN: 16 as GymMaterialId,
  SCREEN: 18 as GymMaterialId,
  WATER_WHITE: 19 as GymMaterialId,
  TERRACOTTA: 21 as GymMaterialId,
  FOLIAGE: 22 as GymMaterialId,
  MIRROR: 23 as GymMaterialId,
  BRASS: 30 as GymMaterialId,
  SMOOTHIE_PINK: 40 as GymMaterialId,
  CREAM: 41 as GymMaterialId,
} as const;

function buildVoxelCar(id: string, bodyMat: GymMaterialId, tallSuv = false): BakedVoxelStack {
  const g = new VoxelGrid(26, 14, 15);
  // Four rubber tires with chrome hubcaps
  for (const wx of [4, 20]) {
    for (const wy of [2, 11]) {
      g.box(wx - 1, wy, 0, wx + 1, wy, 3, M.RUBBER);
      g.set(wx, wy, 1, M.CHROME);
    }
  }
  // Undercarriage & bumpers
  g.box(2, 3, 2, 23, 10, 3, M.IRON);
  g.box(1, 3, 2, 2, 10, 4, M.CHROME);
  g.box(23, 3, 2, 24, 10, 4, M.CHROME);
  // Main car body shell
  g.box(2, 2, 3, 23, 11, 7, bodyMat);
  // Cabin / greenhouse
  const cabX0 = tallSuv ? 5 : 7;
  const cabX1 = tallSuv ? 21 : 19;
  const cabTop = tallSuv ? 12 : 11;
  g.box(cabX0, 3, 7, cabX1, 10, cabTop, M.MIRROR);
  // Roof cap + pillars
  g.box(cabX0 + 1, 3, cabTop, cabX1 - 1, 10, cabTop + 1, bodyMat);
  g.box(cabX0, 3, 7, cabX0, 10, cabTop, bodyMat);
  g.box(cabX1, 3, 7, cabX1, 10, cabTop, bodyMat);
  // Emissive warm headlights (front x=23) & red taillights (rear x=2)
  g.box(23, 3, 4, 23, 4, 5, M.PLATE_YELLOW, VOXEL_FLAG_EMISSIVE);
  g.box(23, 9, 4, 23, 10, 5, M.PLATE_YELLOW, VOXEL_FLAG_EMISSIVE);
  g.box(2, 3, 4, 2, 4, 5, M.PLATE_RED, VOXEL_FLAG_EMISSIVE);
  g.box(2, 9, 4, 2, 10, 5, M.PLATE_RED, VOXEL_FLAG_EMISSIVE);
  return bakeVoxelGrid(id, g);
}

function buildStreetLamp(): BakedVoxelStack {
  const g = new VoxelGrid(14, 14, 30);
  // Cast-iron base plinth + tall vertical post
  g.box(5, 5, 0, 8, 8, 3, M.IRON);
  g.box(6, 6, 3, 7, 7, 26, M.IRON);
  // Overhanging luminaire arm
  g.box(6, 6, 26, 11, 7, 27, M.IRON);
  g.box(9, 5, 25, 12, 8, 26, M.CHROME);
  // Warm glowing streetlamp core
  g.box(9, 6, 24, 11, 7, 25, M.PLATE_YELLOW, VOXEL_FLAG_EMISSIVE);
  return bakeVoxelGrid('street_lamp', g);
}

function buildStreetTree(): BakedVoxelStack {
  const g = new VoxelGrid(20, 20, 28);
  // Square sidewalk grate + trunk
  g.box(6, 6, 0, 13, 13, 0, M.IRON);
  g.cylinder(10, 10, 1.8, 1, 12, M.TRIM);
  // Multi-lobed painterly voxel canopy
  g.ellipsoid(10, 10, 16, 6.2, 6.2, 5.2, M.FOLIAGE, 17);
  g.ellipsoid(7, 11, 20, 4.4, 4.4, 4.2, M.FOLIAGE, 31);
  g.ellipsoid(13, 8, 21, 4.2, 4.2, 4.0, M.FOLIAGE, 47);
  g.ellipsoid(10, 10, 23, 3.6, 3.6, 3.2, M.FOLIAGE, 61);
  return bakeVoxelGrid('street_tree', g);
}

function buildHedgeBush(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 12);
  g.box(1, 3, 0, 14, 12, 2, M.TERRACOTTA);
  g.ellipsoid(5, 7.5, 5.5, 4.0, 4.0, 3.5, M.FOLIAGE, 19);
  g.ellipsoid(11, 7.5, 5.8, 4.2, 4.0, 3.6, M.FOLIAGE, 29);
  return bakeVoxelGrid('hedge_bush', g);
}

function buildBikeRack(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 12);
  g.box(1, 5, 0, 14, 10, 0, M.CONCRETE);
  // Three chrome inverted-U bike hoops
  for (const x of [3, 8, 13]) {
    g.box(x, 6, 1, x, 6, 5, M.CHROME);
    g.box(x, 9, 1, x, 9, 5, M.CHROME);
    g.box(x, 6, 5, x, 9, 5, M.CHROME);
  }
  // Tiny parked voxel bicycle leaned against middle hoop
  g.plateDiscX(7, 5, 2, 1.8, M.RUBBER);
  g.plateDiscX(7, 11, 2, 1.8, M.RUBBER);
  g.box(7, 5, 4, 7, 10, 5, M.PLATE_RED);
  return bakeVoxelGrid('bike_rack', g);
}

function buildVendingMachine(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 20);
  g.box(3, 4, 0, 12, 11, 19, M.PLATE_RED);
  // Glowing glass beverage display front
  g.box(4, 11, 7, 10, 11, 17, M.SCREEN, VOXEL_FLAG_EMISSIVE);
  // Colorful drink rows inside
  g.box(5, 10, 14, 9, 10, 15, M.PLATE_BLUE);
  g.box(5, 10, 11, 9, 10, 12, M.PLATE_YELLOW);
  g.box(5, 10, 8, 9, 10, 9, M.PLATE_GREEN);
  // Dispense chute + keypad
  g.box(4, 11, 2, 10, 11, 4, M.IRON);
  g.box(11, 11, 9, 11, 11, 12, M.CHROME);
  return bakeVoxelGrid('vending_machine', g);
}

function buildStrongmanTire(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 10);
  // Giant tractor tire lying flat + hollow center
  g.cylinder(8, 8, 6.2, 0, 4, M.RUBBER);
  g.cylinder(8, 8, 3.0, 0, 4, 0 as GymMaterialId);
  // Chalk bucket beside it
  g.cylinder(13, 13, 1.6, 0, 4, M.WATER_WHITE);
  return bakeVoxelGrid('strongman_tire', g);
}

function buildBollard(): BakedVoxelStack {
  const g = new VoxelGrid(12, 12, 12);
  g.cylinder(6, 6, 1.6, 0, 9, M.IRON);
  g.cylinder(6, 6, 1.7, 7, 8, M.PLATE_YELLOW, VOXEL_FLAG_EMISSIVE);
  return bakeVoxelGrid('bollard', g);
}

function buildGymSign(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 22);
  // Monument roadside gym sign pylon
  g.box(3, 6, 0, 12, 9, 3, M.CONCRETE);
  g.box(4, 7, 3, 11, 8, 20, M.IRON);
  g.box(5, 8, 12, 10, 8, 18, M.SMOOTHIE_PINK, VOXEL_FLAG_EMISSIVE);
  g.box(5, 7, 12, 10, 7, 18, M.SMOOTHIE_PINK, VOXEL_FLAG_EMISSIVE);
  g.box(5, 8, 6, 10, 8, 9, M.SCREEN, VOXEL_FLAG_EMISSIVE);
  return bakeVoxelGrid('gym_sign', g);
}

const propCache = new Map<ExteriorPropKind, BakedVoxelStack>();

export function getExteriorPropStack(kind: ExteriorPropKind): BakedVoxelStack {
  const existing = propCache.get(kind);
  if (existing) return existing;

  let baked: BakedVoxelStack;
  switch (kind) {
    case 'car_red':
      baked = buildVoxelCar('car_red', M.PLATE_RED, false);
      break;
    case 'car_blue':
      baked = buildVoxelCar('car_blue', M.PLATE_BLUE, false);
      break;
    case 'car_cream':
      baked = buildVoxelCar('car_cream', M.CREAM, false);
      break;
    case 'suv_slate':
      baked = buildVoxelCar('suv_slate', M.CONCRETE, true);
      break;
    case 'street_lamp':
      baked = buildStreetLamp();
      break;
    case 'street_tree':
      baked = buildStreetTree();
      break;
    case 'hedge_bush':
      baked = buildHedgeBush();
      break;
    case 'bike_rack':
      baked = buildBikeRack();
      break;
    case 'vending_machine':
      baked = buildVendingMachine();
      break;
    case 'strongman_tire':
      baked = buildStrongmanTire();
      break;
    case 'bollard':
      baked = buildBollard();
      break;
    case 'gym_sign':
      baked = buildGymSign();
      break;
  }
  propCache.set(kind, baked);
  return baked;
}

/**
 * Deterministically populates the exterior plot surrounding the gym based on
 * the gym's grid dimensions and chosen SurroundingStyle.
 */
export function buildExteriorProps(
  gym: GymSpec,
  style: SurroundingStyle,
): ExteriorPropInstance[] {
  if (style === 'minimal') return [];
  const W = gym.grid.width;
  const H = gym.grid.height;

  switch (style) {
    case 'retail_carpark':
      return [
        // Parked cars lined cleanly in front parking stalls (south edge, y = H + 2.4)
        { kind: 'car_red', tx: 1.5, ty: H + 2.4, rotation: Math.PI * 0.5 },
        { kind: 'suv_slate', tx: 4.5, ty: H + 2.4, rotation: Math.PI * 0.5 },
        { kind: 'car_blue', tx: Math.min(W - 1.5, 7.5), ty: H + 2.4, rotation: Math.PI * 0.5 },
        // Parked car along east side lot
        { kind: 'car_cream', tx: W + 2.4, ty: 2.2, rotation: 0 },
        // Glowing car park streetlamps
        { kind: 'street_lamp', tx: -0.6, ty: H + 1.1, rotation: 0, castsLightPool: true },
        { kind: 'street_lamp', tx: W + 0.8, ty: H + 1.1, rotation: Math.PI, castsLightPool: true },
        { kind: 'street_lamp', tx: W + 1.1, ty: -0.5, rotation: Math.PI * 0.5, castsLightPool: true },
        // Sidewalk storytelling props
        { kind: 'gym_sign', tx: W + 2.5, ty: H + 2.3, rotation: 0, castsLightPool: true },
        { kind: 'bike_rack', tx: W - 1.2, ty: H + 0.5, rotation: 0 },
        { kind: 'street_tree', tx: -2.0, ty: 1.5, rotation: 0 },
        { kind: 'street_tree', tx: -2.0, ty: H - 1.0, rotation: 0 },
        { kind: 'hedge_bush', tx: 2.0, ty: -1.6, rotation: 0 },
        { kind: 'hedge_bush', tx: W - 2.0, ty: -1.6, rotation: 0 },
      ];

    case 'suburban_garden':
      return [
        // Driveway parked hatchback
        { kind: 'car_cream', tx: W + 2.0, ty: H - 1.5, rotation: Math.PI * 0.5 },
        // Warm porch / garden lamps
        { kind: 'street_lamp', tx: W + 0.7, ty: H + 0.7, rotation: Math.PI, castsLightPool: true },
        { kind: 'street_lamp', tx: -1.0, ty: H + 0.8, rotation: 0, castsLightPool: true },
        // Lush surrounding backyard trees & garden hedges
        { kind: 'street_tree', tx: -2.2, ty: 1.0, rotation: 0 },
        { kind: 'street_tree', tx: -1.8, ty: H + 1.6, rotation: 0 },
        { kind: 'street_tree', tx: 1.8, ty: -2.0, rotation: 0 },
        { kind: 'street_tree', tx: W + 1.8, ty: -1.5, rotation: 0 },
        { kind: 'hedge_bush', tx: 1.5, ty: H + 1.8, rotation: 0 },
        { kind: 'hedge_bush', tx: 4.5, ty: H + 1.8, rotation: 0 },
        { kind: 'bike_rack', tx: W + 0.6, ty: 1.5, rotation: Math.PI * 0.5 },
      ];

    case 'city_street':
      return [
        // Urban roadside parked compact cars
        { kind: 'car_blue', tx: 2.2, ty: H + 2.4, rotation: 0 },
        { kind: 'car_red', tx: Math.min(W - 1.2, 6.8), ty: H + 2.4, rotation: 0 },
        // Corner glowing vending machine + roadside gym neon pylon + bike hoops
        { kind: 'vending_machine', tx: W + 0.7, ty: 2.0, rotation: Math.PI * 0.5, castsLightPool: true },
        { kind: 'bike_rack', tx: 1.2, ty: H + 0.6, rotation: 0 },
        { kind: 'gym_sign', tx: W + 0.9, ty: H + 0.8, rotation: 0, castsLightPool: true },
        // City streetlamps & sidewalk trees in iron grates
        { kind: 'street_lamp', tx: -0.7, ty: H + 0.8, rotation: 0, castsLightPool: true },
        { kind: 'street_lamp', tx: W + 0.8, ty: -0.6, rotation: Math.PI * 0.5, castsLightPool: true },
        { kind: 'street_tree', tx: -2.0, ty: 2.2, rotation: 0 },
        { kind: 'street_tree', tx: W + 2.2, ty: 5.5, rotation: 0 },
        { kind: 'bollard', tx: 3.5, ty: H + 0.8, rotation: 0 },
        { kind: 'bollard', tx: 5.5, ty: H + 0.8, rotation: 0 },
      ];

    case 'industrial_yard':
      return [
        // Heavy utility SUV + outdoor strongman tire-flipping zone
        { kind: 'suv_slate', tx: W + 2.2, ty: 2.5, rotation: Math.PI * 0.5 },
        { kind: 'strongman_tire', tx: 2.0, ty: H + 1.8, rotation: 0 },
        { kind: 'strongman_tire', tx: 4.0, ty: H + 1.8, rotation: 0 },
        { kind: 'bollard', tx: 0.4, ty: H + 0.7, rotation: 0 },
        { kind: 'bollard', tx: W - 0.5, ty: H + 0.7, rotation: 0 },
        { kind: 'bollard', tx: W + 0.7, ty: H - 0.5, rotation: 0 },
        { kind: 'street_lamp', tx: -0.8, ty: H + 1.2, rotation: 0, castsLightPool: true },
        { kind: 'street_lamp', tx: W + 1.0, ty: H + 1.2, rotation: Math.PI, castsLightPool: true },
        { kind: 'gym_sign', tx: -1.8, ty: 2.0, rotation: Math.PI * 0.5, castsLightPool: true },
      ];
  }
}
