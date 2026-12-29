import { GYM_MATERIAL_RAMPS, VOXEL_FLAG_EMISSIVE, hexToRgb, type GymMaterialId } from './materials';

export interface BakedVoxelStack {
  id: string;
  width: number;
  depth: number;
  slices: number;
  /** Horizontal strip of z-slices: (width * slices) x depth. */
  diffuseStrip: HTMLCanvasElement;
  /** Emissive-only strip (glowing screens, LEDs). */
  emissiveStrip: HTMLCanvasElement;
  /** Solid silhouette strip for fast cast ground shadows. */
  shadowStrip: HTMLCanvasElement;
  hasEmissive: boolean;
  activeSlices: number[];
}

function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

const RAMP_RGB_CACHE: Record<
  GymMaterialId,
  [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ]
> = Object.fromEntries(
  (Object.entries(GYM_MATERIAL_RAMPS) as Array<[string, [string, string, string, string]]>).map(
    ([id, ramp]) => [
      Number(id),
      [hexToRgb(ramp[0]), hexToRgb(ramp[1]), hexToRgb(ramp[2]), hexToRgb(ramp[3])],
    ],
  ),
) as Record<
  GymMaterialId,
  [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ]
>;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sampleRampSmooth(mat: GymMaterialId, intensity: number): [number, number, number] {
  const ramp = RAMP_RGB_CACHE[mat];
  const scaled = clamp01(intensity) * 3;
  const idx = Math.min(2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = ramp[idx];
  const b = ramp[idx + 1];
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac];
}

// Normalized directional sunlight (upper-south-west)
const SUN_LEN = Math.hypot(-0.56, 0.42, 0.72);
const SUN_X = -0.56 / SUN_LEN;
const SUN_Y = 0.42 / SUN_LEN;
const SUN_Z = 0.72 / SUN_LEN;

const COOL_SHADOW_R = 46;
const COOL_SHADOW_G = 52;
const COOL_SHADOW_B = 88;
const SUN_CREAM_R = 255;
const SUN_CREAM_G = 244;
const SUN_CREAM_B = 216;
const SHADOW_R = 22;
const SHADOW_G = 24;
const SHADOW_B = 42;

export class VoxelGrid {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly materials: Uint8Array;
  readonly flags: Uint8Array;

  constructor(width: number, depth: number, height: number) {
    this.width = Math.max(1, Math.round(width));
    this.depth = Math.max(1, Math.round(depth));
    this.height = Math.max(1, Math.round(height));
    const total = this.width * this.depth * this.height;
    this.materials = new Uint8Array(total);
    this.flags = new Uint8Array(total);
  }

  private index(x: number, y: number, z: number): number {
    return z * this.width * this.depth + y * this.width + x;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.depth && z >= 0 && z < this.height;
  }

  set(x: number, y: number, z: number, mat: GymMaterialId, flags = 0): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (!this.inBounds(ix, iy, iz)) return;
    const idx = this.index(ix, iy, iz);
    this.materials[idx] = mat;
    this.flags[idx] = mat === 0 ? 0 : flags;
  }

  get(x: number, y: number, z: number): GymMaterialId {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (!this.inBounds(ix, iy, iz)) return 0;
    return this.materials[this.index(ix, iy, iz)] as GymMaterialId;
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    mat: GymMaterialId,
    flags = 0,
  ): void {
    const minX = Math.max(0, Math.round(Math.min(x0, x1)));
    const maxX = Math.min(this.width - 1, Math.round(Math.max(x0, x1)));
    const minY = Math.max(0, Math.round(Math.min(y0, y1)));
    const maxY = Math.min(this.depth - 1, Math.round(Math.max(y0, y1)));
    const minZ = Math.max(0, Math.round(Math.min(z0, z1)));
    const maxZ = Math.min(this.height - 1, Math.round(Math.max(z0, z1)));
    const fl = mat === 0 ? 0 : flags;

    for (let z = minZ; z <= maxZ; z++) {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = this.index(x, y, z);
          this.materials[idx] = mat;
          this.flags[idx] = fl;
        }
      }
    }
  }

  cylinder(
    cx: number,
    cy: number,
    radius: number,
    z0: number,
    z1: number,
    mat: GymMaterialId,
    flags = 0,
  ): void {
    const minZ = Math.round(Math.min(z0, z1));
    const maxZ = Math.round(Math.max(z0, z1));
    const r2 = radius * radius;
    for (let z = minZ; z <= maxZ; z++) {
      for (let y = Math.floor(cy - radius - 1); y <= Math.ceil(cy + radius + 1); y++) {
        const dy = y + 0.5 - cy;
        for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius + 1); x++) {
          const dx = x + 0.5 - cx;
          if (dx * dx + dy * dy <= r2) {
            this.set(x, y, z, mat, flags);
          }
        }
      }
    }
  }

  /** Horizontal plate disc oriented along the X axis (for Olympic barbell plates). */
  plateDiscX(x: number, cy: number, cz: number, radius: number, mat: GymMaterialId): void {
    const r2 = radius * radius;
    for (let z = Math.floor(cz - radius - 1); z <= Math.ceil(cz + radius + 1); z++) {
      const dz = z - cz;
      for (let y = Math.floor(cy - radius - 1); y <= Math.ceil(cy + radius + 1); y++) {
        const dy = y - cy;
        if (dy * dy + dz * dz <= r2) {
          this.set(x, y, z, mat);
        }
      }
    }
  }

  ellipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    mat: GymMaterialId,
    ditherSeed = 0,
  ): void {
    const invRx = 1 / Math.max(0.5, rx);
    const invRy = 1 / Math.max(0.5, ry);
    const invRz = 1 / Math.max(0.5, rz);
    for (let z = Math.floor(cz - rz - 1); z <= Math.ceil(cz + rz + 1); z++) {
      const dz = (z + 0.5 - cz) * invRz;
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
        const dy = (y + 0.5 - cy) * invRy;
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          const dx = (x + 0.5 - cx) * invRx;
          const d2 = dx * dx + dy * dy + dz * dz;
          const threshold = ditherSeed === 0 ? 1.0 : 0.84 + hash3(x, y, z, ditherSeed) * 0.34;
          if (d2 <= threshold) {
            this.set(x, y, z, mat);
          }
        }
      }
    }
  }
}

export function bakeVoxelGrid(id: string, grid: VoxelGrid): BakedVoxelStack {
  const { width, depth, height, materials, flags } = grid;
  const stripWidth = width * height;

  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = stripWidth;
  diffuseCanvas.height = depth;
  const diffuseCtx = diffuseCanvas.getContext('2d');

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = stripWidth;
  emissiveCanvas.height = depth;
  const emissiveCtx = emissiveCanvas.getContext('2d');

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = stripWidth;
  shadowCanvas.height = depth;
  const shadowCtx = shadowCanvas.getContext('2d');

  if (!diffuseCtx || !emissiveCtx || !shadowCtx) {
    return {
      id,
      width,
      depth,
      slices: height,
      diffuseStrip: diffuseCanvas,
      emissiveStrip: emissiveCanvas,
      shadowStrip: shadowCanvas,
      hasEmissive: false,
      activeSlices: [],
    };
  }

  const diffuseImg = diffuseCtx.createImageData(stripWidth, depth);
  const emissiveImg = emissiveCtx.createImageData(stripWidth, depth);
  const shadowImg = shadowCtx.createImageData(stripWidth, depth);

  const dData = diffuseImg.data;
  const eData = emissiveImg.data;
  const sData = shadowImg.data;

  const solid = (x: number, y: number, z: number): boolean => {
    if (x < 0 || x >= width || y < 0 || y >= depth || z < 0 || z >= height) return false;
    return materials[z * width * depth + y * width + x] !== 0;
  };

  let hasEmissive = false;
  const activeSlices: number[] = [];

  for (let z = 0; z < height; z++) {
    let sliceHasSolid = false;
    const xBase = z * width;

    for (let y = 0; y < depth; y++) {
      const rowOffset = y * stripWidth;
      for (let x = 0; x < width; x++) {
        const idx = z * width * depth + y * width + x;
        const mat = materials[idx] as GymMaterialId;
        if (mat === 0) continue;

        sliceHasSolid = true;
        const fl = flags[idx];
        const pixelIdx = (rowOffset + xBase + x) * 4;

        // 1. Cast shadow silhouette strip
        sData[pixelIdx] = SHADOW_R;
        sData[pixelIdx + 1] = SHADOW_G;
        sData[pixelIdx + 2] = SHADOW_B;
        sData[pixelIdx + 3] = 255;

        // 2. 6-neighbor surface normal
        const sXm = solid(x - 1, y, z) ? 1 : 0;
        const sXp = solid(x + 1, y, z) ? 1 : 0;
        const sYm = solid(x, y - 1, z) ? 1 : 0;
        const sYp = solid(x, y + 1, z) ? 1 : 0;
        const sZm = solid(x, y, z - 1) ? 1 : 0;
        const sZp = solid(x, y, z + 1) ? 1 : 0;

        let nx = sXm - sXp;
        let ny = sYm - sYp;
        let nz = sZm - sZp;
        const nLen = Math.hypot(nx, ny, nz);
        if (nLen > 0.001) {
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;
        } else {
          nx = 0;
          ny = 0;
          nz = 1;
        }
        const sunDot = nx * SUN_X + ny * SUN_Y + nz * SUN_Z;

        // 3. Multi-tap 3D Voxel Ambient Occlusion
        let above1 = 0;
        let above2 = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (solid(x + ox, y + oy, z + 1)) above1++;
            if (solid(x + ox, y + oy, z + 2)) above2++;
          }
        }
        const sideCount = sXm + sXp + sYm + sYp;
        const groundAo = z === 0 ? -0.14 : z === 1 ? -0.05 : 0;
        const topLift = sZp === 0 ? (above1 === 0 ? 0.14 : 0.06) : 0;
        // Sample the open side of a vertical face so projecting shelves and
        // foliage shadow the face below them without darkening solid columns.
        let eave = 0;
        if (sZp && sideCount < 4) {
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            if (solid(x + dx, y + dy, z)) continue;
            if (solid(x + dx, y + dy, z + 1)) eave += 0.14;
            else if (solid(x + dx, y + dy, z + 3)) eave += 0.07;
          }
        }
        const overhangAo = -(above1 / 9) * 0.14 - (above2 / 9) * 0.06 - Math.min(0.23, eave);
        const cornerAo = sideCount === 4 ? -0.1 : 0;

        let intensity = 0.54 + sunDot * 0.36 + topLift + overhangAo + cornerAo + groundAo;

        // Material-specific subtle micro-variation
        if (mat === 10 || mat === 30) {
          const glint = (x + y + z * 2) % 7;
          intensity += glint === 0 ? 0.26 : glint === 1 ? -0.09 : 0.06;
        } else if (mat === 44 || mat === 23) {
          intensity = 0.35 + z * 0.014 + ((x + y + Math.floor(z / 2)) % 10 < 2 ? 0.31 : 0);
        } else if (mat === 11 || mat === 12) {
          intensity += sZp === 0 && sideCount < 4 ? 0.12 : -0.04;
        } else if (mat === 22 || mat === 42 || mat === 43) {
          intensity += (hash3(x >> 1, y >> 1, z >> 1, 79) - 0.5) * 0.16;
        } else if (mat === 4 || mat === 8) {
          intensity += (hash3(x >> 3, y, z, 67) - 0.5) * 0.13;
        } else if (mat === 18) {
          intensity = Math.max(0.82, intensity + 0.35);
        }

        const clampedI = clamp01(intensity);
        let [r, g, b] = sampleRampSmooth(mat, clampedI);

        // Hue-shifted shadows toward cool indigo & sunlit tops toward warm cream
        if (clampedI < 0.4 && mat !== 18) {
          const factor = ((0.4 - clampedI) / 0.4) * 0.24;
          r = r * (1 - factor) + COOL_SHADOW_R * factor;
          g = g * (1 - factor) + COOL_SHADOW_G * factor;
          b = b * (1 - factor) + COOL_SHADOW_B * factor;
        } else if (clampedI > 0.72 && sZp === 0 && mat !== 9 && mat !== 18) {
          const sunFactor = ((clampedI - 0.72) / 0.28) * 0.14;
          r = r * (1 - sunFactor) + SUN_CREAM_R * sunFactor;
          g = g * (1 - sunFactor) + SUN_CREAM_G * sunFactor;
          b = b * (1 - sunFactor) + SUN_CREAM_B * sunFactor;
        }

        dData[pixelIdx] = Math.max(0, Math.min(255, Math.round(r)));
        dData[pixelIdx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        dData[pixelIdx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        dData[pixelIdx + 3] = 255;

        if ((fl & VOXEL_FLAG_EMISSIVE) !== 0) {
          hasEmissive = true;
          const emTone = RAMP_RGB_CACHE[mat][3];
          eData[pixelIdx] = emTone[0];
          eData[pixelIdx + 1] = emTone[1];
          eData[pixelIdx + 2] = emTone[2];
          eData[pixelIdx + 3] = 255;
        }
      }
    }

    if (sliceHasSolid) {
      activeSlices.push(z);
    }
  }

  diffuseCtx.putImageData(diffuseImg, 0, 0);
  emissiveCtx.putImageData(emissiveImg, 0, 0);
  shadowCtx.putImageData(shadowImg, 0, 0);

  return {
    id,
    width,
    depth,
    slices: height,
    diffuseStrip: diffuseCanvas,
    emissiveStrip: emissiveCanvas,
    shadowStrip: shadowCanvas,
    hasEmissive,
    activeSlices,
  };
}
