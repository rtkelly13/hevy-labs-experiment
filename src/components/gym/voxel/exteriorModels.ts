import { getDefaultLevel, type GymLevel, type GymScene, type GymSpec, type SurroundingStyle } from '@/lib/gym/schema';
import { VOXEL_FLAG_EMISSIVE, type GymMaterialId } from './materials';
import { VoxelGrid, bakeVoxelGrid, type BakedVoxelStack } from './voxelGrid';

export type ExteriorPropKind =
  | 'bench'
  | 'bin'
  | 'fence'
  | 'entrance'
  | 'container'
  | 'topiary'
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
  const g = new VoxelGrid(36, 18, 20);
  g.box(2, 3, 2, 33, 14, 5, M.IRON);
  g.box(1, 2, 4, 34, 15, 8, bodyMat);
  g.box(2, 1, 5, 33, 16, 8, bodyMat);
  g.box(3, 2, 9, 31, 15, 9, bodyMat);
  for (const y of [1, 16]) {
    g.box(10, y, 4, 25, y, 4, M.IRON);
    for (const x of [7, 28]) {
      for (const dy of [0, y === 1 ? 1 : -1]) {
        g.box(x - 3, y + dy, 1, x + 3, y + dy, 5, M.RUBBER);
        g.box(x - 2, y + dy, 0, x + 2, y + dy, 6, M.RUBBER);
      }
      g.box(x - 1, y, 2, x + 1, y, 4, M.CHROME);
      g.set(x, y, 3, M.IRON);
    }
    for (const x of [11, 19]) g.box(x, y, 8, x + 1, y, 8, M.CHROME);
    g.box(23, y, 9, 24, y, 10, bodyMat);
  }
  // Raked windscreens, dark pillars, a reflected strip of sky and a roof rack.
  const roof = tallSuv ? 16 : 14;
  for (let z = 10; z < roof; z++) {
    const start = tallSuv ? 4 : 7 + z - 10,
      end = 26 - (z - 10);
    g.box(start, 2, z, end, 15, z, 44);
    for (const y of [2, 15]) {
      for (const x of [start, 17, end]) g.set(x, y, z, bodyMat);
      g.set(24 - (z - 10), y, z, M.MIRROR);
    }
    g.box(end, 5, z, end, 6, z, M.MIRROR);
  }
  g.box(tallSuv ? 4 : 10, 2, roof, roof === 16 ? 21 : 23, 15, roof, bodyMat);
  if (tallSuv) for (const y of [3, 14]) g.box(5, y, 17, 20, y, 17, M.IRON);
  for (const x of [1, 34]) {
    g.box(x, 3, 3, x, 14, 4, M.CHROME);
    g.box(x, 5, 5, x, 12, 7, M.IRON);
    g.box(x, 7, 5, x, 10, 5, M.CREAM);
    for (const y of [2, 13])
      g.box(x, y, 6, x, y + 2, 7, x === 1 ? M.PLATE_RED : 46, VOXEL_FLAG_EMISSIVE);
  }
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
  g.box(9, 5, 24, 12, 8, 25, 46, VOXEL_FLAG_EMISSIVE);
  g.box(6, 6, 4, 7, 7, 5, M.BRASS);
  g.box(6, 6, 21, 7, 7, 21, M.BRASS);
  g.box(8, 5, 26, 13, 8, 27, M.IRON);
  return bakeVoxelGrid('street_lamp', g);
}

function buildStreetTree(toy: boolean): BakedVoxelStack {
  const g = new VoxelGrid(36, 36, 46);
  g.box(11, 11, 0, 24, 24, 0, M.IRON);
  for (let i = 12; i <= 24; i += 2) g.box(i, 12, 0, i, 23, 0, M.CONCRETE);
  g.cylinder(18, 18, 2.6, 1, 4, M.TRIM);
  g.cylinder(18, 18, 1.8, 4, 24, M.TRIM);
  for (let i = 0; i < 9; i++) {
    g.box(17 - i, 17, 11 + i, 18 - i, 18, 12 + i, M.TRIM);
    g.box(17 + i, 18, 14 + i, 18 + i, 19, 15 + i, M.TRIM);
  }
  if (toy) {
    g.ellipsoid(18, 18, 25, 14, 14, 14, 43);
    g.ellipsoid(18, 18, 29, 14, 14, 14, M.FOLIAGE);
    g.ellipsoid(16, 16, 36, 9, 9, 8, 42);
  } else {
    for (let i = 0; i < 9; i++) {
      const x = 18 + Math.sin(i * 2.4) * (i < 6 ? 8 : 4),
        y = 18 + Math.cos(i * 2.4) * (i < 6 ? 8 : 4);
      const z = 20 + i * 1.9;
      g.ellipsoid(x, y, z, 8, 8, 7, i < 4 ? 43 : M.FOLIAGE, i + 17);
      g.ellipsoid(x - 1, y, z + 4, 6, 6, 4, i < 5 ? M.FOLIAGE : 42, i + 32);
    }
  }
  return bakeVoxelGrid(toy ? 'topiary' : 'street_tree', g);
}

function buildStreetFurniture(
  kind: 'bench' | 'bin' | 'fence' | 'container' | 'entrance',
): BakedVoxelStack {
  const g = new VoxelGrid(36, 18, 29);
  switch (kind) {
    case 'bench':
      for (const x of [8, 26]) {
        g.box(x, 5, 0, x + 1, 6, 11, M.IRON);
        g.box(x, 10, 0, x + 1, 11, 5, M.IRON);
        g.box(x, 5, 4, x + 1, 12, 4, M.IRON);
      }
      for (const y of [5, 8, 11]) g.box(5, y, 5, 30, y + 1, 5, M.WOOD);
      for (const z of [7, 10]) g.box(5, 5, z, 30, 6, z + 1, M.WOOD);
      break;
    case 'bin':
      g.cylinder(18, 9, 4, 0, 11, 43);
      g.cylinder(18, 9, 4.4, 9, 9, M.CHROME);
      g.cylinder(18, 9, 3, 11, 11, M.RUBBER);
      g.box(16, 12, 5, 19, 12, 7, M.CREAM);
      break;
    case 'fence':
      for (const z of [3, 9]) g.box(2, 8, z, 33, 9, z + 1, M.TRIM);
      for (let x = 2; x < 34; x += 4) {
        g.box(x, 10, 0, x + 2, 11, 11, M.WOOD);
        g.set(x + 1, 10, 12, M.CREAM);
      }
      break;
    case 'container':
      g.box(1, 1, 0, 34, 16, 17, 45);
      for (let x = 2; x < 34; x += 3) {
        g.box(x, 0, 1, x, 17, 16, M.LEATHER);
        g.box(x, 2, 17, x, 15, 17, M.LEATHER);
      }
      for (const y of [3, 7, 10, 14]) g.box(34, y, 1, 34, y, 16, M.CHROME);
      g.box(5, 17, 9, 12, 17, 13, M.CREAM);
      break;
    case 'entrance':
      // Paired shop doors with a narrow transom and folded canvas valance.
      g.box(2, 2, 0, 33, 12, 0, M.CONCRETE);
      for (const x of [4, 17, 30]) g.box(x, 3, 0, x + 1, 5, 24, M.IRON);
      for (const x of [6, 19]) {
        g.box(x, 4, 1, x + 10, 4, 21, 44);
        for (let z = 3; z < 19; z++) g.set(x + 9 - Math.floor(z / 2), 4, z, M.MIRROR);
        for (const z of [2, 17, 21]) g.box(x, 4, z, x + 10, 4, z, M.CHROME);
        const handle = x === 6 ? 15 : 20;
        g.box(handle, 5, 8, handle, 5, 13, M.BRASS);
      }
      g.box(3, 2, 22, 32, 6, 24, M.IRON);
      for (let x = 2; x < 34; x += 4) {
        const stripe = x % 8 === 2 ? 45 : M.CREAM;
        for (let i = 0; i < 4; i++) g.box(x, 2 + i * 3, 26 - i, x + 3, 4 + i * 3, 27 - i, stripe);
        g.box(x, 13, 21, x + 3, 13, 23, stripe);
      }
      g.box(4, 7, 22, 31, 7, 22, 46, VOXEL_FLAG_EMISSIVE);
  }
  return bakeVoxelGrid(kind, g);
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
  // Parked bicycle leaned against the middle hoop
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
  g.box(5, 11, 14, 9, 11, 15, M.PLATE_BLUE);
  g.box(5, 11, 11, 9, 11, 12, M.PLATE_YELLOW);
  g.box(5, 11, 8, 9, 11, 9, M.PLATE_GREEN);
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
  g.box(1, 6, 9, 14, 9, 20, M.IRON);
  g.box(2, 6, 14, 13, 9, 15, 46, VOXEL_FLAG_EMISSIVE);
  for (const x of [3, 5, 10, 12]) g.box(x, 6, 12, x, 9, 17, M.SMOOTHIE_PINK, VOXEL_FLAG_EMISSIVE);
  g.box(4, 6, 7, 11, 9, 8, M.SCREEN, VOXEL_FLAG_EMISSIVE);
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
    case 'topiary':
      baked = buildStreetTree(kind === 'topiary');
      break;
    case 'bench':
    case 'bin':
    case 'fence':
    case 'container':
    case 'entrance':
      baked = buildStreetFurniture(kind);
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
  gym: GymSpec | GymScene | GymLevel,
  style: SurroundingStyle,
): ExteriorPropInstance[] {
  if (style === 'minimal') return [];
  const grid = 'levels' in gym ? getDefaultLevel(gym).grid : gym.grid;
  const W = grid.width;
  const H = grid.height;

  const props: ExteriorPropInstance[] = [];
  // Coordinates here denote object centres, measured from the north-west wall.
  const put = (kind: ExteriorPropKind, x: number, y: number, turn = 0) => {
    props.push({
      kind,
      tx: x - 0.5,
      ty: y - 0.5,
      rotation: (turn * Math.PI) / 2,
      castsLightPool: ['street_lamp', 'bollard', 'entrance', 'gym_sign', 'vending_machine'].includes(
        kind,
      ),
    });
  };
  const garden = style === 'suburban_garden',
    yard = style === 'industrial_yard';
  const door = W * 0.45;
  put('entrance', door, H + 0.57);
  put('street_lamp', -0.85, H + 0.8);
  put('street_lamp', W + 0.85, -0.8, 1);
  put('street_lamp', W + 0.85, H + 0.8, 2);
  put('street_tree', -2.65, -2.65);
  put('street_tree', W + 2.6, -2.6);
  put('street_tree', -2.6, H + 2.6);
  put('hedge_bush', W + 1.15, H + 2.9, 1);
  put('hedge_bush', -1, H + 2.9, 1);
  if (W >= 7) {
    put('bench', W - 1.55, H + 0.61);
    put('bin', W - 0.32, H + 0.62);
    put('bike_rack', 0.77, H + 0.66);
  }
  for (let y = 1; y < H; y += 3) {
    put(y % 2 ? 'street_tree' : 'hedge_bush', -2.4, y, 1);
  }
  for (let x = 1; x < W; x += 3) {
    put(yard ? 'container' : x % 2 ? 'street_tree' : 'hedge_bush', x, -2.5);
  }
  if (garden) {
    for (let x = -3; x <= W + 3; x += 2) put('fence', x, -3.8);
    for (let y = -2.7; y <= H + 3; y += 2) put('fence', -3.8, y, 1);
    put('car_cream', W + 2, H - 1, 1);
    put('street_tree', W + 2.55, H + 2.6);
    for (const x of [door - 1.2, door + 1.2]) {
      put('hedge_bush', x, H + 2.4, 1);
      put('bollard', x, H + 3.35);
    }
  } else {
    put('gym_sign', W + 2.65, H + 2.6);
    put('bollard', door - 1.23, H + 1);
    put('bollard', door + 1.23, H + 1);
    if (yard) {
      put('suv_slate', W + 2.5, 1.3, 1);
      put('container', W + 2.5, H - 0.3, 1);
      for (let x = 1; x < W - 1; x += 2) put('strongman_tire', x, H + 2.5);
    } else if (style === 'city_street') {
      put('vending_machine', W + 0.67, 1.25, -1);
      put('street_tree', W + 0.8, H - 0.85);
      put('car_blue', 0.65, H + 2, 0);
      put('car_cream', W + 2.95, H * 0.46, 1);
      if (W >= 7) put('car_red', W - 0.95, H + 3.35, 2);
    } else {
      put('car_cream', W + 2.76, 1, 2);
      if (H >= 6) put('suv_slate', W + 2.76, H - 3, 0);
      put('street_tree', W + 2.6, H - 0.6);
      put('car_red', 1, H + 2.78, -1);
      if (W >= 8) put('car_blue', W - 1, H + 2.78, 1);
      if (W >= 12) put('suv_slate', W - 5, H + 2.78, -1);
    }
  }
  return props;
}
