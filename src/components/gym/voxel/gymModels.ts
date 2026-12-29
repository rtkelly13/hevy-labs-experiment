import type { LifterAppearance } from '@/lib/gym/motives';
import type { StationKind, StationVariant } from '@/lib/gym/schema';
import { VOXEL_FLAG_EMISSIVE, type GymMaterialId } from './materials';
import { VoxelGrid, bakeVoxelGrid, type BakedVoxelStack } from './voxelGrid';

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
  SKIN_LIGHT: 32 as GymMaterialId,
  SKIN_TAN: 33 as GymMaterialId,
  SKIN_AMBER: 34 as GymMaterialId,
  SKIN_DEEP: 35 as GymMaterialId,
  HAIR_GINGER: 36 as GymMaterialId,
  HAIR_BLONDE: 37 as GymMaterialId,
  HAIR_SILVER: 38 as GymMaterialId,
  CLOTH_VIOLET: 39 as GymMaterialId,
  SMOOTHIE_PINK: 40 as GymMaterialId,
  BOUTIQUE_CREAM: 41 as GymMaterialId,
  POOL_WATER: 47 as GymMaterialId,
  POOL_DECK: 48 as GymMaterialId,
  SAUNA_CEDAR: 49 as GymMaterialId,
  WET_TILE: 50 as GymMaterialId,
  LOBBY_TILE: 51 as GymMaterialId,
} as const;

interface VariantPaletteSwap {
  iron: GymMaterialId;
  chrome: GymMaterialId;
  leather: GymMaterialId;
  accent: GymMaterialId;
}

export const VARIANT_SWAPS: Record<StationVariant, VariantPaletteSwap> = {
  standard: { iron: M.IRON, chrome: M.CHROME, leather: M.LEATHER, accent: M.PLATE_RED },
  pro_steel: { iron: M.CHROME, chrome: M.WATER_WHITE, leather: M.PLATE_BLUE, accent: M.PLATE_BLUE },
  retro_gold: { iron: M.BRASS, chrome: M.CHROME, leather: M.WOOD, accent: M.PLATE_YELLOW },
  stealth_black: { iron: M.LEATHER_DARK, chrome: M.IRON, leather: M.IRON, accent: M.SCREEN },
  boutique_teal: { iron: M.BOUTIQUE_CREAM, chrome: M.CHROME, leather: M.FOAM, accent: M.KB_CYAN },
  wood_craft: { iron: M.TRIM, chrome: M.BRASS, leather: M.FOLIAGE, accent: M.WOOD },
};

function applyVariantToGrid(grid: VoxelGrid, variant: StationVariant): VoxelGrid {
  if (variant === 'standard') return grid;
  const swap = VARIANT_SWAPS[variant];
  const mats = grid.materials;
  for (let i = 0; i < mats.length; i++) {
    const m = mats[i] as GymMaterialId;
    if (m === M.IRON) mats[i] = swap.iron;
    else if (m === M.CHROME) mats[i] = swap.chrome;
    else if (m === M.HEADBAND) mats[i] = swap.accent;
    else if (m === M.LEATHER) mats[i] = swap.leather;
    else if (m === M.FOAM && variant !== 'boutique_teal') mats[i] = swap.leather;
    else if (m === M.TRIM && variant === 'stealth_black') mats[i] = M.IRON;
    else if (m === M.TRIM && variant === 'boutique_teal') mats[i] = M.BOUTIQUE_CREAM;
  }
  return grid;
}

function barbell(g: VoxelGrid, y: number, z: number, plate: GymMaterialId, inner: GymMaterialId) {
  for (const x of [1, 14]) {
    g.plateDiscX(x, y, z, 3.05, plate);
    g.plateDiscX(x === 1 ? 2 : 13, y, z, 2.7, inner);
    g.set(x, y, z + 2, M.WATER_WHITE);
  }
  g.box(0, y, z, 15, y, z, M.CHROME);
  for (const x of [0, 5, 10, 15]) g.set(x, y, z, M.WATER_WHITE);
  for (const x of [4, 6, 9, 11]) g.set(x, y, z, M.CONCRETE);
}

function weightStack(g: VoxelGrid, x: number, y: number) {
  g.box(x - 2, y - 2, 0, x + 2, y + 2, 1, M.IRON);
  for (const dx of [-2, 2]) {
    g.box(x + dx, y - 1, 2, x + dx, y - 1, 19, M.CHROME);
    g.box(x + dx, y + 1, 2, x + dx, y + 1, 18, M.IRON);
  }
  for (let z = 2; z <= 12; z += 2) {
    g.box(x - 2, y - 2, z, x + 2, y + 2, z, M.RUBBER);
    g.box(x - 1, y - 1, z + 1, x + 1, y + 1, z + 1, M.LEATHER_DARK);
    g.set(x, y + 2, z, z === 8 ? M.PLATE_YELLOW : M.CHROME);
    g.set(x, y - 2, z, z === 8 ? M.PLATE_YELLOW : M.CHROME);
  }
  g.box(x, y, 13, x, y, 19, M.CHROME);
  g.box(x - 2, y - 2, 18, x + 2, y + 2, 19, M.IRON);
  for (const dx of [-1, 1]) {
    g.plateDiscX(x + dx, y, 20, 2, M.RUBBER);
    g.set(x + dx, y, 20, M.PLATE_YELLOW);
  }
}

function buildStationGrid(kind: StationKind): VoxelGrid {
  switch (kind) {
    case 'power_rack': {
      const g = new VoxelGrid(16, 16, 22);
      g.box(2, 2, 0, 13, 3, 1, M.IRON);
      g.box(2, 12, 0, 13, 13, 1, M.IRON);
      g.box(2, 2, 0, 3, 13, 1, M.IRON);
      g.box(12, 2, 0, 13, 13, 1, M.IRON);
      g.box(2, 2, 0, 3, 3, 20, M.IRON);
      g.box(12, 2, 0, 13, 3, 20, M.IRON);
      g.box(2, 12, 0, 3, 13, 20, M.IRON);
      g.box(12, 12, 0, 13, 13, 20, M.IRON);
      g.box(2, 2, 19, 13, 3, 20, M.IRON);
      g.box(2, 12, 19, 13, 13, 20, M.CHROME);
      g.box(2, 2, 19, 3, 13, 20, M.IRON);
      g.box(12, 2, 19, 13, 13, 20, M.IRON);
      g.box(3, 3, 7, 3, 12, 7, M.CHROME);
      g.box(12, 3, 7, 12, 12, 7, M.CHROME);
      for (const x of [2, 13]) {
        for (let z = 3; z < 19; z += 3) g.set(x, 13, z, M.RUBBER);
        g.box(x, 10, 11, x, 13, 11, M.HEADBAND);
        g.plateDiscX(x === 2 ? 1 : 14, 3, 5, 2.8, M.PLATE_BLUE);
        g.plateDiscX(x === 2 ? 1 : 14, 3, 11, 2.6, M.PLATE_GREEN);
      }
      g.box(5, 12, 19, 10, 13, 20, M.HEADBAND);
      barbell(g, 11, 12, M.PLATE_RED, M.PLATE_BLUE);
      return g;
    }

    case 'bench_press': {
      const g = new VoxelGrid(16, 16, 16);
      g.box(6, 3, 0, 9, 4, 4, M.IRON);
      g.box(6, 11, 0, 9, 12, 4, M.IRON);
      g.box(7, 4, 2, 8, 11, 3, M.IRON);
      g.box(6, 2, 4, 9, 13, 6, M.LEATHER);
      g.box(3, 3, 0, 4, 4, 12, M.IRON);
      g.box(11, 3, 0, 12, 4, 12, M.IRON);
      g.box(3, 3, 0, 12, 4, 1, M.IRON);
      barbell(g, 4, 11, M.PLATE_BLUE, M.PLATE_YELLOW);
      g.box(6, 10, 6, 9, 10, 6, M.LEATHER_DARK);
      g.box(5, 12, 0, 10, 13, 0, M.RUBBER);
      return g;
    }

    case 'incline_bench': {
      const g = new VoxelGrid(16, 16, 14);
      g.box(5, 3, 0, 10, 12, 1, M.IRON);
      g.box(7, 4, 1, 8, 11, 4, M.IRON);
      g.box(6, 8, 4, 9, 12, 5, M.LEATHER);
      g.box(6, 6, 5, 9, 7, 7, M.LEATHER);
      g.box(6, 4, 7, 9, 5, 9, M.LEATHER);
      g.box(6, 3, 9, 9, 4, 11, M.LEATHER);
      g.box(2, 9, 0, 3, 12, 1, M.IRON);
      g.box(2, 10, 0, 3, 11, 1, M.CHROME);
      g.box(12, 9, 0, 13, 12, 1, M.IRON);
      g.box(12, 10, 0, 13, 11, 1, M.CHROME);
      return g;
    }

    case 'deadlift_platform': {
      const g = new VoxelGrid(16, 16, 10);
      g.box(0, 1, 0, 15, 14, 1, M.RUBBER);
      g.box(4, 2, 0, 11, 13, 1, M.WOOD);
      for (const x of [4, 7, 11]) g.box(x, 2, 1, x, 13, 1, M.TRIM);
      barbell(g, 7, 5, M.PLATE_RED, M.PLATE_YELLOW);
      return g;
    }

    case 'smith_machine': {
      const g = new VoxelGrid(16, 16, 22);
      g.box(1, 3, 0, 14, 12, 1, M.IRON);
      // Angled twin guide rods + tall outer pillars
      g.box(2, 4, 0, 3, 5, 21, M.IRON);
      g.box(12, 4, 0, 13, 5, 21, M.IRON);
      g.box(2, 10, 0, 3, 11, 21, M.CHROME);
      g.box(12, 10, 0, 13, 11, 21, M.CHROME);
      g.box(2, 4, 20, 13, 11, 21, M.IRON);
      // Counterbalanced Smith bar at mid-height
      g.box(4, 6, 20, 11, 10, 21, M.AIR);
      barbell(g, 9, 11, M.PLATE_GREEN, M.PLATE_YELLOW);
      // Side plate storage pins
      g.plateDiscX(1, 4, 6, 2.0, M.PLATE_BLUE);
      g.plateDiscX(14, 4, 6, 2.0, M.PLATE_BLUE);
      return g;
    }

    case 'preacher_curl': {
      const g = new VoxelGrid(16, 16, 14);
      g.box(3, 3, 0, 12, 12, 1, M.IRON);
      // Seat post + crimson seat
      g.box(6, 9, 1, 9, 11, 4, M.IRON);
      g.box(5, 9, 4, 10, 12, 5, M.LEATHER);
      // Angled arm preacher pad
      g.box(6, 4, 1, 9, 6, 7, M.IRON);
      g.box(4, 4, 7, 11, 6, 10, M.LEATHER);
      g.box(4, 5, 9, 11, 7, 11, M.LEATHER);
      // EZ curl bar resting in cradle
      g.box(3, 3, 6, 12, 3, 6, M.CHROME);
      g.plateDiscX(3, 3, 6, 1.5, M.PLATE_RED);
      g.plateDiscX(12, 3, 6, 1.5, M.PLATE_RED);
      return g;
    }

    case 'cable_tower': {
      const g = new VoxelGrid(16, 16, 24);
      for (const x of [3, 12]) {
        weightStack(g, x, 5);
        g.box(x - 1, 6, 0, x + 1, 14, 1, M.IRON);
        g.box(x, 6, 19, x, 11, 19, M.CHROME);
        g.box(x, 11, 5, x, 11, 19, M.RUBBER);
        for (const z of [5, 18]) {
          g.plateDiscX(x, 11, z, 1.8, M.HEADBAND);
          g.set(x, 11, z, M.CHROME);
        }
        g.box(x, 11, 12, x, 13, 12, M.CHROME);
        g.box(x - 1, 13, 11, x + 1, 13, 11, M.RUBBER);
      }
      g.box(2, 4, 21, 13, 6, 22, M.IRON);
      g.box(6, 6, 21, 9, 6, 22, M.HEADBAND);
      return g;
    }
    case 'lat_pulldown': {
      const g = new VoxelGrid(16, 16, 23);
      weightStack(g, 7, 4);
      g.box(7, 4, 19, 8, 12, 20, M.CHROME);
      g.box(7, 11, 15, 7, 11, 19, M.RUBBER);
      g.box(2, 11, 15, 13, 11, 15, M.CHROME);
      for (const x of [1, 12]) g.box(x, 11, 14, x + 2, 11, 14, M.RUBBER);
      g.box(7, 5, 0, 8, 11, 1, M.IRON);
      g.box(6, 10, 0, 9, 13, 4, M.IRON);
      g.box(6, 9, 4, 9, 13, 5, M.LEATHER);
      g.box(5, 8, 7, 10, 9, 8, M.LEATHER_DARK);
      return g;
    }

    case 'dumbbell_rack': {
      const g = new VoxelGrid(16, 16, 12);
      g.box(1, 4, 0, 2, 11, 8, M.IRON);
      g.box(13, 4, 0, 14, 11, 8, M.IRON);
      g.box(1, 5, 3, 14, 10, 4, M.IRON);
      g.box(1, 4, 7, 14, 8, 8, M.IRON);
      for (const x of [3, 6, 9, 12]) {
        for (const [y, z] of [
          [9, 5],
          [5, 9],
        ]) {
          g.box(x, y - 1, z, x, y + 1, z, M.CHROME);
          for (const end of [y - 2, y + 2]) {
            g.box(x - 1, end, z, x, end, z + 1, M.RUBBER);
            g.set(x, end, z, x < 7 ? M.PLATE_YELLOW : M.HEADBAND);
          }
        }
      }
      return g;
    }

    case 'kettlebell_zone': {
      const g = new VoxelGrid(16, 16, 10);
      g.box(1, 1, 0, 14, 14, 0, M.RUBBER_ALT);
      g.ellipsoid(4, 5, 2.5, 2.0, 2.0, 2.0, M.KB_CYAN);
      g.box(3, 5, 5, 5, 5, 6, M.CHROME);
      g.set(4, 5, 5, M.AIR);
      g.ellipsoid(11, 5, 3.0, 2.3, 2.3, 2.3, M.PLATE_YELLOW);
      g.box(10, 5, 6, 12, 5, 7, M.CHROME);
      g.set(11, 5, 6, M.AIR);
      g.ellipsoid(7.5, 10.5, 3.3, 2.6, 2.6, 2.5, M.PLATE_GREEN);
      g.box(6, 10, 6, 9, 10, 8, M.CHROME);
      g.box(7, 10, 6, 8, 10, 7, M.AIR);
      return g;
    }

    case 'pullup_rig': {
      const g = new VoxelGrid(16, 16, 22);
      g.box(2, 6, 0, 3, 9, 21, M.IRON);
      g.box(12, 6, 0, 13, 9, 21, M.IRON);
      g.box(1, 5, 0, 4, 10, 1, M.IRON);
      g.box(11, 5, 0, 14, 10, 1, M.IRON);
      g.box(2, 7, 20, 13, 8, 21, M.CHROME);
      g.box(5, 7, 15, 5, 7, 19, M.IRON);
      g.box(10, 7, 15, 10, 7, 19, M.IRON);
      g.box(4, 7, 13, 6, 7, 15, M.WOOD);
      g.set(5, 7, 14, M.AIR);
      g.box(9, 7, 13, 11, 7, 15, M.WOOD);
      g.set(10, 7, 14, M.AIR);
      return g;
    }

    case 'leg_press': {
      const g = new VoxelGrid(16, 16, 16);
      g.box(2, 2, 0, 13, 13, 1, M.IRON);
      g.box(5, 9, 2, 10, 13, 4, M.LEATHER);
      g.box(5, 11, 4, 10, 13, 7, M.LEATHER);
      for (let i = 0; i < 9; i++) {
        for (const x of [4, 11]) g.box(x, 11 - i, 2 + i, x, 12 - i, 3 + i, M.CHROME);
      }
      for (let i = 0; i < 4; i++) g.box(5, 7, 8 + i * 2, 10, 7, 8 + i * 2, M.RUBBER);
      g.box(4, 4, 9, 11, 6, 14, M.IRON);
      g.plateDiscX(2, 5, 11, 2.3, M.PLATE_GREEN);
      g.plateDiscX(13, 5, 11, 2.3, M.PLATE_GREEN);
      g.plateDiscX(3, 5, 11, 2.5, M.PLATE_RED);
      g.plateDiscX(12, 5, 11, 2.5, M.PLATE_RED);
      return g;
    }

    case 'rowing_machine': {
      const g = new VoxelGrid(16, 16, 12);
      // Long monorail slide + rear foot
      g.box(7, 2, 2, 8, 14, 3, M.CHROME);
      g.box(5, 13, 0, 10, 14, 2, M.IRON);
      g.box(5, 3, 0, 10, 4, 2, M.IRON);
      // Sliding padded seat
      g.box(6, 9, 3, 9, 11, 4, M.LEATHER);
      // Front flywheel fan cage
      g.plateDiscX(7, 3, 5, 2.8, M.IRON);
      g.plateDiscX(8, 3, 5, 2.8, M.IRON);
      for (const x of [6, 9]) {
        g.plateDiscX(x, 3, 5, 2, M.CONCRETE);
        g.set(x, 3, 5, M.HEADBAND);
      }
      g.box(5, 6, 3, 10, 7, 4, M.RUBBER);
      // Glowing PM5 erg monitor arm
      g.box(7, 4, 7, 8, 5, 10, M.IRON);
      g.box(6, 5, 9, 9, 5, 10, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'treadmill': {
      const g = new VoxelGrid(16, 16, 16);
      g.box(3, 1, 0, 12, 14, 2, M.IRON);
      g.box(4, 2, 2, 11, 13, 2, M.RUBBER);
      g.box(3, 2, 2, 4, 3, 13, M.CHROME);
      g.box(11, 2, 2, 12, 3, 13, M.CHROME);
      g.box(3, 2, 9, 4, 7, 10, M.IRON);
      g.box(11, 2, 9, 12, 7, 10, M.IRON);
      g.box(3, 1, 12, 12, 4, 15, M.IRON);
      g.box(5, 4, 13, 10, 4, 14, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      for (const x of [3, 12]) {
        g.box(x, 5, 2, x, 13, 2, M.HEADBAND);
        g.box(x, 7, 10, x, 10, 10, M.RUBBER);
      }
      for (let y = 5; y <= 13; y += 3) g.box(5, y, 2, 10, y, 2, M.LEATHER_DARK);
      return g;
    }

    case 'ab_mat': {
      const g = new VoxelGrid(16, 16, 7);
      g.box(2, 1, 0, 13, 14, 1, M.FOAM);
      for (const y of [2, 13]) g.box(3, y, 1, 12, y, 1, M.BOUTIQUE_CREAM);
      g.box(3, 11, 2, 10, 12, 3, M.BOUTIQUE_CREAM);
      g.plateDiscX(7, 8, 3, 2.0, M.PLATE_RED);
      g.plateDiscX(8, 8, 3, 2.0, M.PLATE_RED);
      g.box(5, 8, 3, 10, 8, 3, M.CHROME);
      return g;
    }

    case 'smoothie_bar': {
      const g = new VoxelGrid(16, 16, 18);
      // Counter base + butcher-block top
      g.box(1, 3, 0, 14, 12, 8, M.IRON);
      g.box(0, 2, 8, 15, 13, 9, M.WOOD);
      for (let x = 2; x <= 14; x += 2) g.box(x, 12, 1, x, 12, 7, M.TRIM);
      g.box(2, 13, 6, 13, 13, 6, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      // Two blenders (berry pink + matcha green!)
      g.box(3, 5, 10, 5, 7, 11, M.CHROME);
      g.cylinder(4, 6, 1.3, 11, 14, M.SMOOTHIE_PINK, VOXEL_FLAG_EMISSIVE);
      g.box(8, 5, 10, 10, 7, 11, M.CHROME);
      g.cylinder(9, 6, 1.3, 11, 14, M.PLATE_GREEN);
      // Neon glowing menu sign at back
      g.box(2, 3, 10, 13, 4, 17, M.TRIM);
      g.box(3, 4, 14, 12, 4, 16, M.SMOOTHIE_PINK, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'locker_bank': {
      const g = new VoxelGrid(16, 16, 21);
      // Three tall metal gym lockers side-by-side
      g.box(1, 3, 0, 14, 10, 20, M.IRON);
      // Recessed door fronts + chrome vents/handles
      for (const x of [2, 6, 10]) {
        g.box(x, 10, 1, x + 2, 10, 19, M.LEATHER);
        for (const z of [3, 15, 17]) g.box(x, 10, z, x + 2, 10, z, M.RUBBER);
        g.set(x + 1, 10, 13, M.WATER_WHITE);
        g.set(x + 2, 11, 10, M.CHROME);
      }
      return g;
    }

    case 'arcade_speaker': {
      const g = new VoxelGrid(16, 16, 18);
      // Tall subwoofer cabinet
      g.box(3, 4, 0, 12, 11, 17, M.IRON);
      // Glowing equalizer strip + twin speaker cones
      g.box(4, 11, 14, 11, 11, 15, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      for (const z of [4, 10]) {
        for (let x = -3; x <= 3; x++)
          for (let dz = -3; dz <= 3; dz++) {
            const r = x * x + dz * dz;
            if (r <= 9) g.set(x + 8, 12, z + dz, r <= 1 ? M.HEADBAND : r < 7 ? M.RUBBER : M.CHROME);
          }
      }
      return g;
    }

    case 'front_desk': {
      const g = new VoxelGrid(16, 16, 15);
      g.box(1, 3, 0, 14, 12, 9, M.WOOD);
      g.box(0, 2, 9, 15, 13, 10, M.TRIM);
      for (let x = 2; x < 15; x += 3) g.box(x, 12, 1, x, 12, 8, M.TRIM);
      g.box(4, 13, 6, 11, 13, 7, M.HEADBAND);
      g.box(5, 6, 10, 10, 7, 14, M.IRON);
      g.box(6, 7, 11, 9, 7, 13, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'water_cooler': {
      const g = new VoxelGrid(16, 16, 18);
      g.box(5, 5, 0, 10, 10, 10, M.WATER_WHITE);
      g.box(6, 10, 6, 9, 10, 8, M.IRON);
      g.set(6, 11, 8, M.PLATE_RED);
      g.set(9, 11, 8, M.PLATE_BLUE);
      g.cylinder(8, 8, 2.6, 11, 16, M.WATER_JUG);
      g.box(7, 10, 13, 7, 10, 15, M.MIRROR);
      g.cylinder(8, 8, 1.5, 16, 17, M.WATER_JUG);
      return g;
    }

    case 'potted_plant': {
      const g = new VoxelGrid(16, 16, 18);
      g.cylinder(8, 8, 3.2, 0, 5, M.TERRACOTTA);
      g.cylinder(8, 8, 3.6, 5, 6, M.TERRACOTTA);
      g.ellipsoid(8, 8, 10, 4.2, 4.2, 3.8, M.FOLIAGE, 11);
      g.ellipsoid(6, 9, 13, 3.0, 3.0, 2.8, M.FOLIAGE, 23);
      g.ellipsoid(10, 7, 14, 2.8, 2.8, 2.8, 42, 37);
      return g;
    }

    case 'mirror_wall': {
      const g = new VoxelGrid(16, 16, 22);
      g.box(1, 7, 0, 14, 8, 21, M.TRIM);
      g.box(2, 8, 1, 13, 8, 20, M.MIRROR);
      g.box(2, 7, 1, 13, 7, 20, M.MIRROR);
      for (let z = 2; z < 21; z++)
        for (const d of [2, 5, 6]) {
          const x = d + Math.floor((20 - z) / 2);
          if (x < 14) g.box(x, 7, z, x, 8, z, M.WATER_WHITE);
        }
      g.box(1, 6, 1, 14, 9, 2, M.IRON);
      return g;
    }

    case 'cable_crossover': {
      const g = new VoxelGrid(16, 16, 24);
      for (const x of [2, 13]) {
        weightStack(g, x, 7);
        g.box(x - 1, 3, 0, x + 1, 12, 1, M.IRON);
        g.box(x, 4, 2, x, 4, 21, M.CHROME);
        g.box(x, 11, 2, x, 11, 21, M.IRON);
        g.box(x, 8, 12, x, 12, 12, M.RUBBER);
      }
      g.box(2, 6, 21, 13, 8, 22, M.IRON);
      g.box(5, 6, 22, 10, 8, 23, M.CHROME);
      return g;
    }

    case 'bike_erg': {
      const g = new VoxelGrid(16, 16, 15);
      g.box(5, 2, 0, 10, 13, 1, M.IRON);
      g.box(7, 3, 2, 8, 12, 4, M.IRON);
      // Fan flywheel up front
      g.plateDiscX(7, 4, 6, 3.2, M.IRON);
      g.plateDiscX(8, 4, 6, 3.2, M.CONCRETE);
      g.set(7, 4, 6, M.HEADBAND);
      // Seat post + saddle
      g.box(7, 11, 4, 8, 12, 9, M.CHROME);
      g.box(6, 10, 9, 9, 13, 10, M.LEATHER);
      // Handlebar stem + PM5 display
      g.box(7, 4, 9, 8, 5, 13, M.CHROME);
      g.box(4, 4, 12, 11, 5, 13, M.RUBBER);
      g.box(6, 5, 13, 9, 5, 14, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'ski_erg': {
      const g = new VoxelGrid(16, 16, 23);
      // Wood standing deck
      g.box(3, 4, 0, 12, 14, 1, M.WOOD);
      // Tall flywheel tower
      g.box(5, 2, 1, 10, 6, 21, M.IRON);
      g.plateDiscX(7, 4, 17, 2.8, M.CONCRETE);
      g.plateDiscX(8, 4, 17, 2.8, M.IRON);
      // Dual hanging pull cords + handles
      for (const x of [5, 10]) {
        g.box(x, 7, 11, x, 7, 21, M.RUBBER);
        g.box(x, 7, 9, x, 8, 11, M.CHROME);
      }
      g.box(6, 6, 12, 9, 6, 14, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'lap_pool': {
      const g = new VoxelGrid(16, 16, 12);
      // Pool coping + shimmering water lane + lane buoy rope + stainless ladder
      g.box(0, 0, 0, 15, 15, 1, M.POOL_WATER);
      g.box(0, 0, 1, 15, 1, 2, M.POOL_DECK);
      g.box(0, 14, 1, 15, 15, 2, M.POOL_DECK);
      for (let x = 2; x <= 13; x += 2) {
        g.box(x, 7, 2, x, 8, 2, x % 4 === 0 ? M.PLATE_RED : M.WATER_WHITE);
      }
      // Starting block + chrome pool ladder rails
      g.box(6, 13, 2, 9, 15, 5, M.BOUTIQUE_CREAM);
      g.box(12, 12, 2, 12, 15, 9, M.CHROME);
      g.box(14, 12, 2, 14, 15, 9, M.CHROME);
      g.box(12, 12, 9, 14, 13, 9, M.CHROME);
      return g;
    }

    case 'sauna_bench': {
      const g = new VoxelGrid(16, 16, 13);
      // Two-tier cedar sauna bench
      g.box(1, 2, 0, 14, 13, 1, M.SAUNA_CEDAR);
      g.box(1, 8, 1, 14, 13, 4, M.SAUNA_CEDAR);
      g.box(1, 2, 1, 14, 8, 8, M.SAUNA_CEDAR);
      for (let x = 2; x <= 13; x += 3) {
        g.box(x, 2, 8, x, 8, 8, M.WOOD);
      }
      // Glowing cedar stove + hot rocks on right edge
      g.box(11, 10, 1, 14, 13, 6, M.IRON);
      g.box(12, 11, 7, 13, 12, 8, M.PLATE_RED, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'shower_stall': {
      const g = new VoxelGrid(16, 16, 22);
      // Wet-tile tray + corner partition + glass door + rain showerhead
      g.box(1, 1, 0, 14, 14, 1, M.WET_TILE);
      g.box(1, 1, 1, 14, 2, 21, M.WET_TILE);
      g.box(1, 1, 1, 2, 14, 21, M.WET_TILE);
      g.box(13, 2, 1, 14, 13, 20, M.MIRROR);
      g.box(7, 2, 10, 8, 3, 19, M.CHROME);
      g.box(6, 3, 19, 9, 6, 19, M.CHROME);
      g.box(7, 4, 12, 8, 5, 18, M.WATER_JUG);
      return g;
    }

    case 'changing_bench': {
      const g = new VoxelGrid(16, 16, 9);
      for (const x of [2, 12]) {
        g.box(x, 5, 0, x + 1, 10, 5, M.IRON);
      }
      g.box(1, 4, 5, 14, 11, 6, M.WOOD);
      for (const y of [6, 9]) g.box(1, y, 6, 14, y, 6, M.TRIM);
      // Folded clean gym towel
      g.box(10, 6, 7, 13, 9, 8, M.BOUTIQUE_CREAM);
      return g;
    }

    case 'turnstile_gate': {
      const g = new VoxelGrid(16, 16, 13);
      for (const x of [1, 12]) {
        g.box(x, 4, 0, x + 2, 11, 10, M.CHROME);
        g.box(x, 5, 10, x + 2, 10, 11, M.IRON);
        g.set(x + 1, 8, 11, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      }
      // Glass swing paddles
      g.box(4, 7, 4, 6, 8, 9, M.MIRROR);
      g.box(9, 7, 4, 11, 8, 9, M.MIRROR);
      return g;
    }

    case 'espresso_bar': {
      const g = new VoxelGrid(16, 16, 18);
      g.box(1, 3, 0, 14, 12, 8, M.TRIM);
      g.box(0, 2, 8, 15, 13, 9, M.BOUTIQUE_CREAM);
      // Dual-group brass & chrome espresso machine
      g.box(2, 4, 10, 9, 9, 15, M.CHROME);
      g.box(3, 9, 12, 8, 9, 14, M.BRASS);
      g.box(3, 10, 10, 4, 11, 11, M.WATER_WHITE);
      g.box(6, 10, 10, 7, 11, 11, M.WATER_WHITE);
      // Bean hopper grinder + warm café sign
      g.cylinder(12, 6, 1.5, 10, 15, M.IRON);
      g.box(11, 5, 15, 13, 7, 17, M.BRASS, VOXEL_FLAG_EMISSIVE);
      return g;
    }
  }
}

export function skinMaterialFor(skin: LifterAppearance['skin']): GymMaterialId {
  switch (skin) {
    case 'light':
      return M.SKIN_LIGHT;
    case 'tan':
      return M.SKIN_TAN;
    case 'amber':
      return M.SKIN_AMBER;
    case 'deep':
      return M.SKIN_DEEP;
    case 'warm':
    default:
      return M.SKIN;
  }
}

export function hairMaterialFor(hair: LifterAppearance['hair']): GymMaterialId {
  switch (hair) {
    case 'ginger':
      return M.HAIR_GINGER;
    case 'blonde':
      return M.HAIR_BLONDE;
    case 'silver':
      return M.HAIR_SILVER;
    case 'buzz':
    case 'dark':
    default:
      return M.HAIR;
  }
}

export function outfitMaterialFor(outfit: LifterAppearance['outfit']): GymMaterialId {
  switch (outfit) {
    case 'crimson':
      return M.LEATHER;
    case 'emerald':
      return M.PLATE_GREEN;
    case 'amber':
      return M.PLATE_YELLOW;
    case 'violet':
      return M.CLOTH_VIOLET;
    case 'obsidian':
      return M.IRON;
    case 'cobalt':
    default:
      return M.SHIRT;
  }
}

function buildCustomAvatarStack(
  key: string,
  appearance: LifterAppearance,
  mode: 'walk' | 'train' | 'curl',
  frame: 0 | 1,
): BakedVoxelStack {
  const g = new VoxelGrid(18, 16, 26);
  const skin = skinMaterialFor(appearance.skin);
  const hair = hairMaterialFor(appearance.hair);
  const shirt = outfitMaterialFor(appearance.outfit);
  const training = mode === 'train';
  const lift = frame ? 22 : 13;
  for (const side of [-1, 1]) {
    const x = side === -1 ? 6 : 10;
    const stride = mode !== 'walk' ? 0 : side * (frame ? 2 : -2);
    g.box(x, 6 + stride, 0, x + 1, 9 + stride, 1, M.SHOE);
    g.box(x, 6 + stride, 1, x + 1, 6 + stride, 1, shirt);
    g.box(x, 6 + stride, 2, x + 1, 7 + stride, 3, skin);
    g.box(x, 6 + stride / 2, 4, x + 1, 8 + stride / 2, 6, M.SHORTS);
    const arm = side === -1 ? 3 : 13;
    g.box(arm, 6, 10, arm + 1, 8, 12, skin);
    if (training) {
      g.box(arm, 8, 11, arm + 1, 10, 13, skin);
      g.box(arm, 10, 13, arm + 1, 11, lift, skin);
      g.box(arm, 10, lift - 2, arm + 1, 11, lift - 2, M.SHORTS);
    } else if (mode === 'curl') {
      const handZ = (side === 1) === Boolean(frame) ? 12 : 7;
      g.box(arm, 6, 8, arm + 1, 8, 10, skin);
      g.box(arm, 8, 8, arm + 1, 10, handZ, skin);
      g.box(arm - 1, 11, handZ, arm + 2, 11, handZ, M.CHROME);
      for (const x of [arm - 1, arm + 2]) g.plateDiscX(x, 11, handZ, 1.5, M.SHORTS);
    } else {
      g.box(arm, 6 - stride / 2, 7, arm + 1, 8 - stride / 2, 10, skin);
      g.box(arm, 6 - stride, 6, arm + 1, 8 - stride, 7, skin);
    }
  }
  g.box(6, 5, 6, 11, 9, 7, M.SHORTS);
  g.box(6, 5, 8, 11, 9, 12, shirt);
  g.box(5, 5, 10, 12, 9, 12, shirt);
  g.box(8, 7, 12, 9, 9, 13, skin);
  for (const y of [5, 9]) {
    g.box(7, y, 9, 7, y, 11, M.BOUTIQUE_CREAM);
    g.box(10, y, 9, 10, y, 11, M.BOUTIQUE_CREAM);
    g.box(8, y, 10, 9, y, 10, M.BOUTIQUE_CREAM);
  }
  // Oversized head with a stepped fringe, ears and simple eyes.
  g.box(5, 4, 14, 12, 10, 19, skin);
  g.box(6, 5, 13, 11, 9, 13, skin);
  g.box(5, 4, 19, 12, 10, 19, hair);
  g.box(5, 4, 15, 12, 5, 18, hair);
  for (const x of [5, 12]) {
    g.box(x, 5, 17, x, 8, 18, hair);
    g.box(x === 5 ? 4 : 13, 7, 15, x === 5 ? 4 : 13, 8, 16, skin);
    g.box(x === 5 ? 7 : 10, 10, 15, x === 5 ? 7 : 10, 10, 16, M.SHORTS);
  }
  if (appearance.hair !== 'buzz') {
    g.box(5, 4, 20, 12, 10, 20, hair);
    g.box(6, 5, 21, 10, 9, 21, hair);
    g.box(5, 9, 18, 8, 10, 18, hair);
  }
  if (appearance.accessory === 'gold_crown') {
    g.box(5, 4, 20, 12, 10, 21, M.BRASS);
    for (const x of [5, 8, 9, 12]) g.box(x, 4, 22, x, 10, 22, M.BRASS);
    g.set(9, 10, 21, M.PLATE_RED);
  } else if (appearance.accessory !== 'none') {
    const band = appearance.accessory === 'headband_teal' ? M.SCREEN : M.HEADBAND;
    g.box(5, 4, 18, 12, 10, 18, band);
    g.box(4, 4, 16, 5, 4, 18, band);
  }
  if (training) {
    g.box(0, 11, lift, 17, 11, lift, M.CHROME);
    for (const x of [1, 16]) {
      g.plateDiscX(x, 11, lift, 2.35, M.PLATE_RED);
      g.set(x, 11, lift, M.CHROME);
    }
  }
  return bakeVoxelGrid(key, g);
}

const stationCache = new Map<string, BakedVoxelStack>();
const avatarCache = new Map<string, BakedVoxelStack>();

export function getStationVoxelStack(
  kind: StationKind,
  variant: StationVariant = 'standard',
): BakedVoxelStack {
  const key = `${kind}:${variant}`;
  const existing = stationCache.get(key);
  if (existing) return existing;

  const grid = applyVariantToGrid(buildStationGrid(kind), variant);
  const baked = bakeVoxelGrid(key, grid);
  stationCache.set(key, baked);
  return baked;
}

export function getAvatarVoxelStack(
  appearance: LifterAppearance,
  mode: 'walk' | 'train' | 'curl',
  frame: 0 | 1,
): BakedVoxelStack {
  const key = `avatar:${appearance.skin}:${appearance.hair}:${appearance.outfit}:${appearance.accessory}:${mode}:${frame}`;
  const existing = avatarCache.get(key);
  if (existing) return existing;

  if (avatarCache.size > 96) {
    const oldest = avatarCache.keys().next().value;
    if (oldest) avatarCache.delete(oldest);
  }
  const baked = buildCustomAvatarStack(key, appearance, mode, frame);
  avatarCache.set(key, baked);
  return baked;
}
