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
} as const;

interface VariantPaletteSwap {
  iron: GymMaterialId;
  chrome: GymMaterialId;
  leather: GymMaterialId;
  accent: GymMaterialId;
}

const VARIANT_SWAPS: Record<StationVariant, VariantPaletteSwap> = {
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
    else if (m === M.LEATHER) mats[i] = swap.leather;
    else if (m === M.FOAM && variant !== 'boutique_teal') mats[i] = swap.leather;
    else if (m === M.TRIM && variant === 'stealth_black') mats[i] = M.IRON;
    else if (m === M.TRIM && variant === 'boutique_teal') mats[i] = M.BOUTIQUE_CREAM;
  }
  return grid;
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
      g.box(0, 11, 12, 15, 11, 12, M.CHROME);
      g.plateDiscX(1, 11, 12, 2.6, M.PLATE_RED);
      g.plateDiscX(14, 11, 12, 2.6, M.PLATE_RED);
      g.plateDiscX(2, 11, 12, 2.0, M.PLATE_BLUE);
      g.plateDiscX(13, 11, 12, 2.0, M.PLATE_BLUE);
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
      g.box(0, 4, 11, 15, 4, 11, M.CHROME);
      g.plateDiscX(1, 4, 11, 2.4, M.PLATE_BLUE);
      g.plateDiscX(14, 4, 11, 2.4, M.PLATE_BLUE);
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
      g.box(1, 7, 4, 14, 7, 4, M.CHROME);
      g.plateDiscX(2, 7, 4, 2.6, M.PLATE_RED);
      g.plateDiscX(13, 7, 4, 2.6, M.PLATE_RED);
      g.plateDiscX(3, 7, 4, 2.3, M.PLATE_YELLOW);
      g.plateDiscX(12, 7, 4, 2.3, M.PLATE_YELLOW);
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
      g.box(0, 9, 11, 15, 9, 11, M.CHROME);
      g.plateDiscX(1, 9, 11, 2.4, M.PLATE_GREEN);
      g.plateDiscX(14, 9, 11, 2.4, M.PLATE_GREEN);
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
      const g = new VoxelGrid(16, 16, 22);
      g.box(1, 5, 0, 4, 10, 20, M.IRON);
      g.box(11, 5, 0, 14, 10, 20, M.IRON);
      g.box(1, 6, 19, 14, 9, 21, M.CHROME);
      for (let z = 2; z <= 13; z += 2) {
        g.box(2, 6, z, 3, 9, z, M.PLATE_YELLOW);
        g.box(12, 6, z, 13, 9, z, M.PLATE_YELLOW);
      }
      g.box(4, 7, 8, 5, 8, 10, M.CHROME);
      g.box(10, 7, 8, 11, 8, 10, M.CHROME);
      return g;
    }

    case 'lat_pulldown': {
      const g = new VoxelGrid(16, 16, 21);
      g.box(5, 2, 0, 10, 6, 19, M.IRON);
      for (let z = 2; z <= 12; z += 2) {
        g.box(6, 3, z, 9, 5, z, M.BRASS);
      }
      g.box(7, 4, 18, 8, 12, 19, M.CHROME);
      g.box(3, 11, 15, 12, 11, 15, M.CHROME);
      g.box(7, 11, 16, 8, 11, 18, M.IRON);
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
        g.box(x - 1, 8, 5, x, 10, 6, M.CHROME);
        g.set(x, 9, 5, M.IRON);
        g.box(x - 1, 5, 9, x, 7, 10, M.CHROME);
        g.set(x, 6, 9, M.IRON);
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
      g.box(4, 3, 2, 5, 9, 10, M.CHROME);
      g.box(10, 3, 2, 11, 9, 10, M.CHROME);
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
      g.set(7, 3, 5, M.CHROME);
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
      g.box(4, 4, 13, 11, 4, 14, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'ab_mat': {
      const g = new VoxelGrid(16, 16, 7);
      g.box(2, 1, 0, 13, 14, 1, M.FOAM);
      g.plateDiscX(7, 8, 3, 2.0, M.PLATE_RED);
      g.plateDiscX(8, 8, 3, 2.0, M.PLATE_RED);
      g.box(5, 8, 3, 10, 8, 3, M.CHROME);
      return g;
    }

    case 'smoothie_bar': {
      const g = new VoxelGrid(16, 16, 18);
      // Counter base + butcher-block top
      g.box(1, 3, 0, 14, 12, 8, M.IRON);
      g.box(1, 3, 8, 14, 12, 9, M.WOOD);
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
        g.box(x, 10, 16, x + 2, 10, 17, M.CHROME);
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
      g.cylinder(8, 11, 2.3, 8, 12, M.CHROME);
      g.cylinder(8, 11, 2.6, 2, 6, M.LEATHER);
      return g;
    }

    case 'front_desk': {
      const g = new VoxelGrid(16, 16, 15);
      g.box(1, 3, 0, 14, 12, 9, M.WOOD);
      g.box(1, 3, 9, 14, 12, 10, M.TRIM);
      g.box(5, 6, 10, 10, 7, 14, M.IRON);
      g.box(6, 7, 11, 9, 7, 13, M.SCREEN, VOXEL_FLAG_EMISSIVE);
      return g;
    }

    case 'water_cooler': {
      const g = new VoxelGrid(16, 16, 18);
      g.box(5, 5, 0, 10, 10, 10, M.WATER_WHITE);
      g.box(6, 10, 6, 9, 10, 8, M.IRON);
      g.cylinder(8, 8, 2.6, 11, 16, M.WATER_JUG);
      g.cylinder(8, 8, 1.5, 16, 17, M.WATER_JUG);
      return g;
    }

    case 'potted_plant': {
      const g = new VoxelGrid(16, 16, 18);
      g.cylinder(8, 8, 3.2, 0, 5, M.TERRACOTTA);
      g.cylinder(8, 8, 3.6, 5, 6, M.TERRACOTTA);
      g.ellipsoid(8, 8, 10, 4.2, 4.2, 3.8, M.FOLIAGE, 11);
      g.ellipsoid(6, 9, 13, 3.0, 3.0, 2.8, M.FOLIAGE, 23);
      g.ellipsoid(10, 7, 14, 2.8, 2.8, 2.8, M.FOLIAGE, 37);
      return g;
    }

    case 'mirror_wall': {
      const g = new VoxelGrid(16, 16, 22);
      g.box(1, 7, 0, 14, 8, 21, M.TRIM);
      g.box(2, 8, 1, 13, 8, 20, M.MIRROR);
      g.box(2, 7, 1, 13, 7, 20, M.MIRROR);
      return g;
    }
  }
}

function skinMaterialFor(skin: LifterAppearance['skin']): GymMaterialId {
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

function hairMaterialFor(hair: LifterAppearance['hair']): GymMaterialId {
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

function outfitMaterialFor(outfit: LifterAppearance['outfit']): GymMaterialId {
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
  mode: 'walk' | 'train',
  frame: 0 | 1,
): BakedVoxelStack {
  const g = new VoxelGrid(14, 14, 22);
  const skinMat = skinMaterialFor(appearance.skin);
  const hairMat = hairMaterialFor(appearance.hair);
  const shirtMat = outfitMaterialFor(appearance.outfit);

  const leftY = mode === 'walk' ? (frame === 0 ? 5 : 8) : 6;
  const rightY = mode === 'walk' ? (frame === 0 ? 8 : 5) : 6;
  g.box(4, leftY, 0, 5, leftY + 1, 1, M.SHOE);
  g.box(4, leftY, 2, 5, leftY + 1, 5, M.SHORTS);
  g.box(8, rightY, 0, 9, rightY + 1, 1, M.SHOE);
  g.box(8, rightY, 2, 9, rightY + 1, 5, M.SHORTS);

  // Torso tank top
  g.box(4, 5, 5, 9, 8, 11, shirtMat);

  // Arms + optional barbell lift
  if (mode === 'train') {
    const liftZ = frame === 0 ? 15 : 18;
    g.box(2, 6, 10, 3, 7, liftZ, skinMat);
    g.box(10, 6, 10, 11, 7, liftZ, skinMat);
    g.box(0, 6, liftZ, 13, 6, liftZ, M.CHROME);
    g.plateDiscX(1, 6, liftZ, 1.6, M.PLATE_RED);
    g.plateDiscX(12, 6, liftZ, 1.6, M.PLATE_RED);
  } else {
    g.box(2, 6, 6, 3, 7, 10, skinMat);
    g.box(10, 6, 6, 11, 7, 10, skinMat);
  }

  // Head + hair + accessory
  g.box(4, 5, 12, 9, 8, 16, skinMat);
  if (appearance.hair === 'buzz') {
    g.box(4, 5, 16, 9, 8, 16, hairMat);
  } else {
    g.box(4, 5, 16, 9, 8, 17, hairMat);
  }

  if (appearance.accessory === 'headband_red') {
    g.box(4, 5, 15, 9, 8, 15, M.HEADBAND);
  } else if (appearance.accessory === 'headband_teal') {
    g.box(4, 5, 15, 9, 8, 15, M.SCREEN, VOXEL_FLAG_EMISSIVE);
  } else if (appearance.accessory === 'gold_crown') {
    g.box(4, 5, 18, 9, 8, 18, M.BRASS);
    g.set(4, 5, 19, M.BRASS);
    g.set(6, 5, 19, M.BRASS);
    g.set(9, 5, 19, M.BRASS);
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
  mode: 'walk' | 'train',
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
