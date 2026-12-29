import type { StationKind } from '@/lib/gym/schema';
import { VOXEL_FLAG_EMISSIVE, type GymMaterialId } from './materials';
import { VoxelGrid, bakeVoxelGrid, type BakedVoxelStack } from './voxelGrid';

export type AvatarModelId =
  | 'lifter_walk_0'
  | 'lifter_walk_1'
  | 'lifter_train_0'
  | 'lifter_train_1';

export type GymVoxelModelId = StationKind | AvatarModelId;

const M = {
  AIR: 0 as GymMaterialId,
  RUBBER: 1 as GymMaterialId,
  RUBBER_ALT: 2 as GymMaterialId,
  TURF: 3 as GymMaterialId,
  WOOD: 4 as GymMaterialId,
  CONCRETE: 5 as GymMaterialId,
  FOAM: 6 as GymMaterialId,
  PLASTER: 7 as GymMaterialId,
  TRIM: 8 as GymMaterialId,
  IRON: 9 as GymMaterialId,
  CHROME: 10 as GymMaterialId,
  LEATHER: 11 as GymMaterialId,
  LEATHER_DARK: 12 as GymMaterialId,
  PLATE_RED: 13 as GymMaterialId,
  PLATE_BLUE: 14 as GymMaterialId,
  PLATE_YELLOW: 15 as GymMaterialId,
  PLATE_GREEN: 16 as GymMaterialId,
  KB_CYAN: 17 as GymMaterialId,
  SCREEN: 18 as GymMaterialId,
  WATER_WHITE: 19 as GymMaterialId,
  WATER_JUG: 20 as GymMaterialId,
  TERRACOTTA: 21 as GymMaterialId,
  FOLIAGE: 22 as GymMaterialId,
  MIRROR: 23 as GymMaterialId,
  SKIN: 24 as GymMaterialId,
  HAIR: 25 as GymMaterialId,
  HEADBAND: 26 as GymMaterialId,
  SHIRT: 27 as GymMaterialId,
  SHORTS: 28 as GymMaterialId,
  SHOE: 29 as GymMaterialId,
  BRASS: 30 as GymMaterialId,
} as const;

function buildPowerRack(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 22);
  // Heavy base rails
  g.box(2, 2, 0, 13, 3, 1, M.IRON);
  g.box(2, 12, 0, 13, 13, 1, M.IRON);
  g.box(2, 2, 0, 3, 13, 1, M.IRON);
  g.box(12, 2, 0, 13, 13, 1, M.IRON);

  // 4 upright steel posts
  g.box(2, 2, 0, 3, 3, 20, M.IRON);
  g.box(12, 2, 0, 13, 3, 20, M.IRON);
  g.box(2, 12, 0, 3, 13, 20, M.IRON);
  g.box(12, 12, 0, 13, 13, 20, M.IRON);

  // Top frame + pull-up crossbar
  g.box(2, 2, 19, 13, 3, 20, M.IRON);
  g.box(2, 12, 19, 13, 13, 20, M.CHROME);
  g.box(2, 2, 19, 3, 13, 20, M.IRON);
  g.box(12, 2, 19, 13, 13, 20, M.IRON);

  // Safety spotter pins
  g.box(3, 3, 7, 3, 12, 7, M.CHROME);
  g.box(12, 3, 7, 12, 12, 7, M.CHROME);

  // Loaded Olympic barbell across J-cups (y = 11, z = 12)
  g.box(0, 11, 12, 15, 11, 12, M.CHROME);
  g.plateDiscX(1, 11, 12, 2.6, M.PLATE_RED);
  g.plateDiscX(14, 11, 12, 2.6, M.PLATE_RED);
  g.plateDiscX(2, 11, 12, 2.0, M.PLATE_BLUE);
  g.plateDiscX(13, 11, 12, 2.0, M.PLATE_BLUE);

  return bakeVoxelGrid('power_rack', g);
}

function buildBenchPress(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 16);
  // Bench support legs
  g.box(6, 3, 0, 9, 4, 4, M.IRON);
  g.box(6, 11, 0, 9, 12, 4, M.IRON);
  g.box(7, 4, 2, 8, 11, 3, M.IRON);

  // Crimson padded leather bench
  g.box(6, 2, 4, 9, 13, 6, M.LEATHER);

  // Rear barbell uprights
  g.box(3, 3, 0, 4, 4, 12, M.IRON);
  g.box(11, 3, 0, 12, 4, 12, M.IRON);
  g.box(3, 3, 0, 12, 4, 1, M.IRON);

  // Racked chrome barbell + blue 20kg plates
  g.box(0, 4, 11, 15, 4, 11, M.CHROME);
  g.plateDiscX(1, 4, 11, 2.4, M.PLATE_BLUE);
  g.plateDiscX(14, 4, 11, 2.4, M.PLATE_BLUE);

  return bakeVoxelGrid('bench_press', g);
}

function buildInclineBench(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 14);
  // Iron base frame
  g.box(5, 3, 0, 10, 12, 1, M.IRON);
  g.box(7, 4, 1, 8, 11, 4, M.IRON);

  // Flat seat pad
  g.box(6, 8, 4, 9, 12, 5, M.LEATHER);

  // Stepped angled backrest
  g.box(6, 6, 5, 9, 7, 7, M.LEATHER);
  g.box(6, 4, 7, 9, 5, 9, M.LEATHER);
  g.box(6, 3, 9, 9, 4, 11, M.LEATHER);

  // Pair of floor dumbbells beside bench
  g.box(2, 9, 0, 3, 12, 1, M.IRON);
  g.box(2, 10, 0, 3, 11, 1, M.CHROME);
  g.box(12, 9, 0, 13, 12, 1, M.IRON);
  g.box(12, 10, 0, 13, 11, 1, M.CHROME);

  return bakeVoxelGrid('incline_bench', g);
}

function buildDeadliftPlatform(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 10);
  // Rubber outer drop strips + warm maple center slab
  g.box(0, 1, 0, 15, 14, 1, M.RUBBER);
  g.box(4, 2, 0, 11, 13, 1, M.WOOD);

  // Loaded floor barbell
  g.box(1, 7, 4, 14, 7, 4, M.CHROME);
  g.plateDiscX(2, 7, 4, 2.6, M.PLATE_RED);
  g.plateDiscX(13, 7, 4, 2.6, M.PLATE_RED);
  g.plateDiscX(3, 7, 4, 2.3, M.PLATE_YELLOW);
  g.plateDiscX(12, 7, 4, 2.3, M.PLATE_YELLOW);

  return bakeVoxelGrid('deadlift_platform', g);
}

function buildCableTower(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 22);
  // Left & right twin steel towers
  g.box(1, 5, 0, 4, 10, 20, M.IRON);
  g.box(11, 5, 0, 14, 10, 20, M.IRON);
  // Top spanning arch
  g.box(1, 6, 19, 14, 9, 21, M.CHROME);
  // Yellow/brass weight stack bricks visible inside each tower
  for (let z = 2; z <= 13; z += 2) {
    g.box(2, 6, z, 3, 9, z, M.PLATE_YELLOW);
    g.box(12, 6, z, 13, 9, z, M.PLATE_YELLOW);
  }
  // Chrome guide rails & front pulley handles
  g.box(4, 7, 8, 5, 8, 10, M.CHROME);
  g.box(10, 7, 8, 11, 8, 10, M.CHROME);

  return bakeVoxelGrid('cable_tower', g);
}

function buildLatPulldown(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 21);
  // Rear weight stack column
  g.box(5, 2, 0, 10, 6, 19, M.IRON);
  for (let z = 2; z <= 12; z += 2) {
    g.box(6, 3, z, 9, 5, z, M.BRASS);
  }
  // Overhead pulley arm extending forward
  g.box(7, 4, 18, 8, 12, 19, M.CHROME);
  // Wide pulldown bar hanging at front
  g.box(3, 11, 15, 12, 11, 15, M.CHROME);
  g.box(7, 11, 16, 8, 11, 18, M.IRON);

  // Seat + thigh roller pad
  g.box(6, 10, 0, 9, 13, 4, M.IRON);
  g.box(6, 9, 4, 9, 13, 5, M.LEATHER);
  g.box(5, 8, 7, 10, 9, 8, M.LEATHER_DARK);

  return bakeVoxelGrid('lat_pulldown', g);
}

function buildDumbbellRack(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 12);
  // Angled two-tier iron rack frame
  g.box(1, 4, 0, 2, 11, 8, M.IRON);
  g.box(13, 4, 0, 14, 11, 8, M.IRON);
  g.box(1, 5, 3, 14, 10, 4, M.IRON);
  g.box(1, 4, 7, 14, 8, 8, M.IRON);

  // Row of graded chrome/iron dumbbells on both tiers
  for (const x of [3, 6, 9, 12]) {
    // Lower tier (heavier)
    g.box(x - 1, 8, 5, x, 10, 6, M.CHROME);
    g.set(x, 9, 5, M.IRON);
    // Upper tier
    g.box(x - 1, 5, 9, x, 7, 10, M.CHROME);
    g.set(x, 6, 9, M.IRON);
  }

  return bakeVoxelGrid('dumbbell_rack', g);
}

function buildKettlebellZone(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 10);
  // Thick rubber bay mat
  g.box(1, 1, 0, 14, 14, 0, M.RUBBER_ALT);

  // 12kg Blue Kettlebell
  g.ellipsoid(4, 5, 2.5, 2.0, 2.0, 2.0, M.KB_CYAN);
  g.box(3, 5, 5, 5, 5, 6, M.CHROME);
  g.set(4, 5, 5, M.AIR);

  // 16kg Yellow Kettlebell
  g.ellipsoid(11, 5, 3.0, 2.3, 2.3, 2.3, M.PLATE_YELLOW);
  g.box(10, 5, 6, 12, 5, 7, M.CHROME);
  g.set(11, 5, 6, M.AIR);

  // 24kg Green Competition Kettlebell (center front)
  g.ellipsoid(7.5, 10.5, 3.3, 2.6, 2.6, 2.5, M.PLATE_GREEN);
  g.box(6, 10, 6, 9, 10, 8, M.CHROME);
  g.box(7, 10, 6, 8, 10, 7, M.AIR);

  return bakeVoxelGrid('kettlebell_zone', g);
}

function buildPullupRig(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 22);
  // Two tall anchor uprights
  g.box(2, 6, 0, 3, 9, 21, M.IRON);
  g.box(12, 6, 0, 13, 9, 21, M.IRON);
  g.box(1, 5, 0, 4, 10, 1, M.IRON);
  g.box(11, 5, 0, 14, 10, 1, M.IRON);

  // Pull-up bar + gymnastic wooden rings
  g.box(2, 7, 20, 13, 8, 21, M.CHROME);
  g.box(5, 7, 15, 5, 7, 19, M.IRON);
  g.box(10, 7, 15, 10, 7, 19, M.IRON);
  g.box(4, 7, 13, 6, 7, 15, M.WOOD);
  g.set(5, 7, 14, M.AIR);
  g.box(9, 7, 13, 11, 7, 15, M.WOOD);
  g.set(10, 7, 14, M.AIR);

  return bakeVoxelGrid('pullup_rig', g);
}

function buildLegPress(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 16);
  // Heavy frame
  g.box(2, 2, 0, 13, 13, 1, M.IRON);
  // Reclined seat at front
  g.box(5, 9, 2, 10, 13, 4, M.LEATHER);
  g.box(5, 11, 4, 10, 13, 7, M.LEATHER);
  // Angled guide rails + footplate sled
  g.box(4, 3, 2, 5, 9, 10, M.CHROME);
  g.box(10, 3, 2, 11, 9, 10, M.CHROME);
  g.box(4, 4, 9, 11, 6, 14, M.IRON);
  // Side plate horns with green & red plates
  g.plateDiscX(2, 5, 11, 2.3, M.PLATE_GREEN);
  g.plateDiscX(13, 5, 11, 2.3, M.PLATE_GREEN);
  g.plateDiscX(3, 5, 11, 2.5, M.PLATE_RED);
  g.plateDiscX(12, 5, 11, 2.5, M.PLATE_RED);

  return bakeVoxelGrid('leg_press', g);
}

function buildTreadmill(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 16);
  // Running deck
  g.box(3, 1, 0, 12, 14, 2, M.IRON);
  g.box(4, 2, 2, 11, 13, 2, M.RUBBER);
  // Front console posts + handrails
  g.box(3, 2, 2, 4, 3, 13, M.CHROME);
  g.box(11, 2, 2, 12, 3, 13, M.CHROME);
  g.box(3, 2, 9, 4, 7, 10, M.IRON);
  g.box(11, 2, 9, 12, 7, 10, M.IRON);
  // Glowing console screen
  g.box(3, 1, 12, 12, 4, 15, M.IRON);
  g.box(4, 4, 13, 11, 4, 14, M.SCREEN, VOXEL_FLAG_EMISSIVE);

  return bakeVoxelGrid('treadmill', g);
}

function buildAbMat(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 7);
  g.box(2, 1, 0, 13, 14, 1, M.FOAM);
  // Sculpted pixel ab wheel
  g.plateDiscX(7, 8, 3, 2.0, M.PLATE_RED);
  g.plateDiscX(8, 8, 3, 2.0, M.PLATE_RED);
  g.box(5, 8, 3, 10, 8, 3, M.CHROME);
  return bakeVoxelGrid('ab_mat', g);
}

function buildFrontDesk(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 15);
  // Warm maple reception counter
  g.box(1, 3, 0, 14, 12, 9, M.WOOD);
  g.box(1, 3, 9, 14, 12, 10, M.TRIM);
  // Glowing check-in monitor
  g.box(5, 6, 10, 10, 7, 14, M.IRON);
  g.box(6, 7, 11, 9, 7, 13, M.SCREEN, VOXEL_FLAG_EMISSIVE);
  return bakeVoxelGrid('front_desk', g);
}

function buildWaterCooler(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 18);
  g.box(5, 5, 0, 10, 10, 10, M.WATER_WHITE);
  g.box(6, 10, 6, 9, 10, 8, M.IRON);
  // Translucent blue water jug on top
  g.cylinder(8, 8, 2.6, 11, 16, M.WATER_JUG);
  g.cylinder(8, 8, 1.5, 16, 17, M.WATER_JUG);
  return bakeVoxelGrid('water_cooler', g);
}

function buildPottedPlant(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 18);
  // Terracotta planter
  g.cylinder(8, 8, 3.2, 0, 5, M.TERRACOTTA);
  g.cylinder(8, 8, 3.6, 5, 6, M.TERRACOTTA);
  // Organic voxel foliage clusters
  g.ellipsoid(8, 8, 10, 4.2, 4.2, 3.8, M.FOLIAGE, 11);
  g.ellipsoid(6, 9, 13, 3.0, 3.0, 2.8, M.FOLIAGE, 23);
  g.ellipsoid(10, 7, 14, 2.8, 2.8, 2.8, M.FOLIAGE, 37);
  return bakeVoxelGrid('potted_plant', g);
}

function buildMirrorWall(): BakedVoxelStack {
  const g = new VoxelGrid(16, 16, 22);
  g.box(1, 7, 0, 14, 8, 21, M.TRIM);
  g.box(2, 8, 1, 13, 8, 20, M.MIRROR);
  g.box(2, 7, 1, 13, 7, 20, M.MIRROR);
  return bakeVoxelGrid('mirror_wall', g);
}

function buildLifterAvatar(
  id: AvatarModelId,
  mode: 'walk' | 'train',
  frame: 0 | 1,
): BakedVoxelStack {
  const g = new VoxelGrid(14, 14, 22);

  // Legs + white trainers
  const leftY = mode === 'walk' ? (frame === 0 ? 5 : 8) : 6;
  const rightY = mode === 'walk' ? (frame === 0 ? 8 : 5) : 6;
  g.box(4, leftY, 0, 5, leftY + 1, 1, M.SHOE);
  g.box(4, leftY, 2, 5, leftY + 1, 5, M.SHORTS);
  g.box(8, rightY, 0, 9, rightY + 1, 1, M.SHOE);
  g.box(8, rightY, 2, 9, rightY + 1, 5, M.SHORTS);

  // Torso (blue gym tank top)
  g.box(4, 5, 5, 9, 8, 11, M.SHIRT);

  // Arms
  if (mode === 'train') {
    const liftZ = frame === 0 ? 15 : 18;
    g.box(2, 6, 10, 3, 7, liftZ, M.SKIN);
    g.box(10, 6, 10, 11, 7, liftZ, M.SKIN);
    // Mini overhead barbell with red plates
    g.box(0, 6, liftZ, 13, 6, liftZ, M.CHROME);
    g.plateDiscX(1, 6, liftZ, 1.6, M.PLATE_RED);
    g.plateDiscX(12, 6, liftZ, 1.6, M.PLATE_RED);
  } else {
    g.box(2, 6, 6, 3, 7, 10, M.SKIN);
    g.box(10, 6, 6, 11, 7, 10, M.SKIN);
  }

  // Head + hair + red athletic headband
  g.box(4, 5, 12, 9, 8, 16, M.SKIN);
  g.box(4, 5, 15, 9, 8, 15, M.HEADBAND);
  g.box(4, 5, 16, 9, 8, 17, M.HAIR);

  return bakeVoxelGrid(id, g);
}

let cachedRegistry: Map<GymVoxelModelId, BakedVoxelStack> | null = null;

export function getGymVoxelRegistry(): Map<GymVoxelModelId, BakedVoxelStack> {
  if (cachedRegistry) {
    return cachedRegistry;
  }

  const map = new Map<GymVoxelModelId, BakedVoxelStack>();
  map.set('power_rack', buildPowerRack());
  map.set('bench_press', buildBenchPress());
  map.set('incline_bench', buildInclineBench());
  map.set('deadlift_platform', buildDeadliftPlatform());
  map.set('cable_tower', buildCableTower());
  map.set('lat_pulldown', buildLatPulldown());
  map.set('dumbbell_rack', buildDumbbellRack());
  map.set('kettlebell_zone', buildKettlebellZone());
  map.set('pullup_rig', buildPullupRig());
  map.set('leg_press', buildLegPress());
  map.set('treadmill', buildTreadmill());
  map.set('ab_mat', buildAbMat());
  map.set('front_desk', buildFrontDesk());
  map.set('water_cooler', buildWaterCooler());
  map.set('potted_plant', buildPottedPlant());
  map.set('mirror_wall', buildMirrorWall());
  map.set('lifter_walk_0', buildLifterAvatar('lifter_walk_0', 'walk', 0));
  map.set('lifter_walk_1', buildLifterAvatar('lifter_walk_1', 'walk', 1));
  map.set('lifter_train_0', buildLifterAvatar('lifter_train_0', 'train', 0));
  map.set('lifter_train_1', buildLifterAvatar('lifter_train_1', 'train', 1));

  cachedRegistry = map;
  return map;
}
