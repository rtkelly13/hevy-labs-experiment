import { getStationIntensity, type GymHevyProjection, type HeatmapMetric } from '@/lib/gym/mapper';
import type { LifterAppearance, SimsStatusReport } from '@/lib/gym/motives';
import type { AmbientNpc } from '@/lib/gym/npcSim';
import { getFloorKindAt } from '@/lib/gym/pathfinding';
import type { AvatarFrameState } from '@/lib/gym/replay';
import {
  DEFAULT_GYM_THEME,
  type FloorKind,
  type GymScene,
  type GymStation,
  type SurroundingStyle,
} from '@/lib/gym/schema';
import {
  getEffectiveYaw,
  PLOT_MARGIN_TILES,
  TILE_VOXELS,
  worldToScreen,
  type VoxelCameraState,
  type YawMode,
} from './camera';
import { buildExteriorProps, getExteriorPropStack, type ExteriorPropInstance } from './exteriorModels';
import { getAvatarVoxelStack, getStationVoxelStack } from './gymModels';
import {
  EXTERIOR_COLORS,
  LIGHT_LAB,
  ART,
  CLUB,
  type ArtDirection,
  GYM_MATERIAL_RAMPS,
  LIGHTING_MOOD_THEMES,
  PLUMBOB_COLORS,
  WORLD_CHROME_COLORS,
  type GymMaterialId,
} from './materials';
import { backdrop, finishSurface } from './artDirection';
import { WALL_HEIGHT, wallTexture } from './architecture';
import { ClubModel, type ClubActor } from './clubModels';
import { BASE_LIGHT, type LightingMix } from './lighting';
import { LightingPass, bloom, windowShafts } from './lightingPass';
import type { BakedVoxelStack } from './voxelGrid';

interface YawCacheEntry {
  canvas: HTMLCanvasElement;
  emissiveCanvas: HTMLCanvasElement | null;
  shadowCanvas: HTMLCanvasElement;
  offsetX: number;
  offsetY: number;
}

const YAW_BUCKETS = 96;
const MAX_CACHE_ENTRIES = 320;
const MAX_CACHE_PIXELS = 16_000_000;
function pixelCost(entry: YawCacheEntry) {
  return entry.canvas.width * entry.canvas.height * (entry.emissiveCanvas ? 3 : 2);
}

function normalizeYawBucket(angle: number): { bucket: number; bucketYaw: number } {
  const twoPi = Math.PI * 2;
  const wrapped = ((angle % twoPi) + twoPi) % twoPi;
  const bucket = Math.round((wrapped / twoPi) * YAW_BUCKETS) % YAW_BUCKETS;
  return { bucket, bucketYaw: (bucket / YAW_BUCKETS) * twoPi };
}

function createOffscreen(
  w: number,
  h: number,
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function floorMaterialFor(kind: FloorKind, checker: boolean): GymMaterialId {
  switch (kind) {
    case 'turf':
      return 3;
    case 'wood':
      return 4;
    case 'concrete':
      return 5;
    case 'mat':
      return 6;
    case 'pool_water':
      return 47;
    case 'pool_deck':
      return 48;
    case 'sauna_wood':
      return 49;
    case 'wet_tile':
      return 50;
    case 'tile':
      return 51;
    case 'rubber':
    default:
      return checker ? 1 : 2;
  }
}

function heatColorForIntensity(intensity: number, metric: HeatmapMetric): string {
  if (metric === 'recency') {
    return intensity > 0.55
      ? WORLD_CHROME_COLORS.heatLive
      : intensity > 0.25
        ? WORLD_CHROME_COLORS.heatCool
        : WORLD_CHROME_COLORS.heatMid;
  }
  if (intensity > 0.72) return WORLD_CHROME_COLORS.heatHot;
  if (intensity > 0.4) return WORLD_CHROME_COLORS.heatMid;
  return WORLD_CHROME_COLORS.heatCool;
}

function drawScreenPoly(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ sx: number; sy: number }>,
  fill: string,
  stroke?: string,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(Math.round(points[0].sx) + 0.5, Math.round(points[0].sy) + 0.5);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(Math.round(points[i].sx) + 0.5, Math.round(points[i].sy) + 0.5);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSimsPlumbob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  mood: SimsStatusReport['plumbobMood'],
  timeMs: number,
) {
  const y = topY + Math.sin(timeMs / 380) * 2.5;
  const colors = PLUMBOB_COLORS[mood];
  const w = 6.5 + Math.sin(timeMs / 340);
  const left = { sx: cx - w, sy: y },
    right = { sx: cx + w, sy: y };
  const crown = { sx: cx, sy: y - 11 },
    tip = { sx: cx, sy: y + 10 };
  const ridge = { sx: cx + Math.sin(timeMs / 440) * 4, sy: y + 2 };
  ctx.save();
  const glow = ctx.createRadialGradient(cx, y, 0, cx, y, 19);
  glow.addColorStop(0, colors.light);
  glow.addColorStop(1, colors.light + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 19, y - 19, 38, 38);
  drawScreenPoly(ctx, [crown, right, tip, left], colors.mid, WORLD_CHROME_COLORS.outline);
  drawScreenPoly(ctx, [crown, ridge, left], colors.light);
  drawScreenPoly(ctx, [tip, ridge, right], colors.dark);
  drawScreenPoly(ctx, [crown, ridge, right], WORLD_CHROME_COLORS.bubbleBg, undefined, 0.32);
  ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
  ctx.fillRect(cx - 2, y - 4, 2, 2);
  ctx.restore();
}

export interface GymVoxelRenderParams {
  ctx: CanvasRenderingContext2D;
  direction: ArtDirection;
  effects: LightingMix;
  viewW: number;
  viewH: number;
  gym: GymScene;
  projection: GymHevyProjection;
  heatmapMetric: HeatmapMetric;
  cam: VoxelCameraState;
  yawMode: YawMode;
  selectedStationId: string | null;
  hoveredTile: { x: number; y: number } | null;
  ghostStation: GymStation | null;
  avatarState: AvatarFrameState | null;
  playerAppearance: LifterAppearance;
  plumbobMood: SimsStatusReport['plumbobMood'];
  ambientNpcs: readonly AmbientNpc[];
  highlightPath: ReadonlyArray<{ x: number; y: number }>;
  livePulseEnabled: boolean;
  timeMs: number;
}

export class GymVoxelRenderer {
  private readonly lighting = new LightingPass();
  private readonly yawCache = new Map<string, YawCacheEntry>();
  private cachePixels = 0;
  private gradedStrips = new WeakMap<BakedVoxelStack, HTMLCanvasElement>();
  private direction: ArtDirection = 'storybook';
  private floorCacheKey = '';
  private floorCanvas: HTMLCanvasElement | null = null;
  private plotCacheKey = '';
  private plotCanvas: HTMLCanvasElement | null = null;

  /**
   * Bakes the exterior neighborhood ground plane (car park asphalt + stalls,
   * raised sidewalk apron, garden lawn, city crosswalks, or industrial yard).
   */
  private ensureExteriorPlotCanvas(gym: GymScene, style: SurroundingStyle): HTMLCanvasElement {
    const key = `${this.direction}:${gym.id}:${gym.grid.width}x${gym.grid.height}:${style}`;
    if (this.plotCanvas && this.plotCacheKey === key) {
      return this.plotCanvas;
    }

    const totalW = (gym.grid.width + PLOT_MARGIN_TILES * 2) * TILE_VOXELS;
    const totalH = (gym.grid.height + PLOT_MARGIN_TILES * 2) * TILE_VOXELS;
    const { canvas, ctx } = createOffscreen(totalW, totalH);

    const gX0 = PLOT_MARGIN_TILES * TILE_VOXELS;
    const gY0 = PLOT_MARGIN_TILES * TILE_VOXELS;
    const gW = gym.grid.width * TILE_VOXELS;
    const gH = gym.grid.height * TILE_VOXELS;
    const gX1 = gX0 + gW;
    const gY1 = gY0 + gH;

    const a = ART[this.direction];
    // A deterministic scatter keeps the terrain fixed through camera and lighting changes.
    let seed = 731;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const garden = style === 'suburban_garden',
      yard = style === 'industrial_yard';
    const rect = (color: string, x: number, y: number, w: number, h: number, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
      ctx.globalAlpha = 1;
    };
    const e = EXTERIOR_COLORS;
    rect(garden ? e.lawnA : yard ? e.yardA : a.road, 0, 0, totalW, totalH);
    if (garden) {
      for (let x = 0; x < totalW; x += 24) rect(e.lawnB, x, 0, 12, totalH, 0.45);
      for (let i = 0; i < 145; i++) {
        const x = random() * totalW,
          y = random() * totalH;
        rect(e.lawnB, x - 2, y + 1, 6, 3);
        rect(i % 2 ? e.lawnFlower : a.curb, x, y, 2, 2);
        rect(e.lawnFlower, x + 3, y - 1, 1, 2);
      }
      rect(e.drivewayA, gX1 + 8, gY0, 48, gH + 64);
      for (let y = gY0; y < totalH; y += 16) rect(e.drivewayB, gX1 + 8, y, 48, 1);
      for (let i = 0; i < 5; i++) {
        const x = gX0 + gW * 0.45 - 11 + 2 * (i % 2);
        rect(a.ink, x, gY1 + 6 + i * 12, 20, 10, 0.4);
        rect(e.gardenPath, x, gY1 + 5 + i * 12, 20, 9);
      }
    } else {
      if (yard) {
        for (let y = 0; y < totalH; y += 32) rect(e.yardB, 0, y, totalW, 1);
        for (let x = 0; x < totalW; x += 32) rect(e.yardB, x, 0, 1, totalH);
        for (const y of [gY0 - 12, gY1 + 11]) {
          rect(a.ink, gX0, y, gW, 6);
          for (let i = 0; i < 6; i++)
            for (let x = gX0; x < gX1 - 5; x += 10) rect(e.paintYellow, x + i, y + i, 5, 1);
        }
      } else {
        // Kerb reveal, concrete panels and inset drainage slots.
        rect(a.ink, gX0 - 23, gY0 - 23, gW + 46, gH + 46);
        rect(a.curb, gX0 - 21, gY0 - 21, gW + 42, gH + 42);
        rect(e.sidewalkA, gX0 - 18, gY0 - 18, gW + 36, gH + 36);
        for (let x = gX0 - 16; x <= gX1 + 16; x += 16) rect(e.sidewalkSeam, x, gY0 - 20, 1, gH + 40);
        for (let y = gY0 - 16; y <= gY1 + 16; y += 16) rect(e.sidewalkSeam, gX0 - 20, y, gW + 40, 1);
        for (const y of [gY0 - 28, gY1 + 22]) {
          for (let x = gX0 + 4; x < gX1; x += 63) {
            rect(a.ink, x, y, 10, 6);
            for (let i = 1; i < 10; i += 2) rect(e.sidewalkSeam, x + i, y + 1, 1, 4);
          }
        }
      }
      for (let i = 0; i < 18; i++) {
        const x = random() * totalW,
          y = random() * totalH;
        if (x > 40 && x < totalW - 40 && y > 40 && y < totalH - 40) continue;
        for (let j = 0; j < 6; j++) rect(a.ink, x + random() * 9, y + random() * 6, 5, 3, 0.13);
        let dy = 0;
        for (let j = 0; j < 16; j++) {
          dy += random() > 0.33 ? 1 : -1;
          rect(a.ink, x + j, y + dy, 1, 2, 0.54);
        }
      }
      if (style === 'retail_carpark') {
        for (let x = gX0; x < gX1; x += 32) {
          rect(e.paintWhite, x, gY1 + 26, 1, 37);
          rect(a.ink, x + 10, gY1 + 25, 13, 3);
          rect(e.paintYellow, x + 10, gY1 + 25, 13, 2);
        }
        rect(e.paintWhite, gX1, gY1 + 26, 1, 37);
        for (let y = gY0; y <= gY1; y += 32) rect(e.paintWhite, gX1 + 26, y, 37, 1);
        for (let j = 0; j < 5; j++) rect(e.paintYellow, gX0 + gW * 0.45 - 11 + j * 5, gY1 + 26, 3, 36);
      } else if (style === 'city_street') {
        for (let x = 3; x < totalW; x += 23) rect(e.paintYellow, x, gY1 + 44, 13, 2);
        for (let y = 3; y < gY1; y += 23) rect(e.paintYellow, gX1 + 44, y, 2, 13);
        for (let j = 0; j < 6; j++) rect(e.paintWhite, gX0 + gW * 0.45 - 14 + j * 5, gY1 + 24, 3, 37);
      }
    }
    for (let i = 0; i < (totalW * totalH) / 19; i++) {
      rect(i % 3 ? a.ink : a.curb, random() * totalW, random() * totalH, i % 3 ? 1 : 2, 1, 0.16);
    }
    if (this.direction === 'print') {
      for (let i = 0; i < totalW; i += 4) for (let j = 0; j < 20; j++) rect(a.ink, i + j, j, 1, 1, 0.45);
    }

    finishSurface(ctx, this.direction);
    this.plotCanvas = canvas;
    this.plotCacheKey = key;
    return canvas;
  }

  private ensureFloorCanvas(gym: GymScene): HTMLCanvasElement {
    const key = `${this.direction}:${gym.id}:${gym.updatedAt}:${gym.grid.width}x${gym.grid.height}:${gym.grid.defaultFloor}:${gym.floors.length}`;
    if (this.floorCanvas && this.floorCacheKey === key) {
      return this.floorCanvas;
    }

    const pw = gym.grid.width * TILE_VOXELS;
    const ph = gym.grid.height * TILE_VOXELS;
    const { canvas, ctx } = createOffscreen(pw, ph);

    for (let gy = 0; gy < gym.grid.height; gy++) {
      for (let gx = 0; gx < gym.grid.width; gx++) {
        const kind = getFloorKindAt(gym, gx, gy);
        if (kind === 'void') continue;
        const checker = (gx + gy) % 2 === 0;
        const mat = floorMaterialFor(kind, checker);
        const ramp = GYM_MATERIAL_RAMPS[mat];
        const x0 = gx * TILE_VOXELS;
        const y0 = gy * TILE_VOXELS;

        if (this.direction === 'club') {
          ctx.fillStyle = CLUB.floor[kind];
          ctx.fillRect(x0, y0, 16, 16);
          ctx.globalAlpha = 0.055;
          ctx.fillStyle = checker ? CLUB.stoneDark : CLUB.ink;
          ctx.fillRect(x0, y0, 16, 16);
          ctx.fillStyle = CLUB.ink;
          if (kind === 'wood' || kind === 'sauna_wood') {
            ctx.globalAlpha = 0.28;
            for (const offset of [0, 4, 8, 12]) ctx.fillRect(x0, y0 + offset, 16, 1);
          } else if (kind === 'turf') {
            ctx.globalAlpha = 0.4;
            ctx.fillRect(x0 + 7, y0, 1, gy % 3 === 0 ? 16 : 4);
          } else if (kind === 'pool_water') {
            ctx.globalAlpha = 0.32;
            ctx.fillRect(x0 + 2, y0 + 7, 12, 1);
            ctx.fillRect(x0 + 4, y0 + 12, 8, 1);
          } else if (kind === 'tile' || kind === 'wet_tile') {
            ctx.globalAlpha = 0.2;
            ctx.fillRect(x0, y0 + 15, 16, 1);
            ctx.fillRect(x0 + 15, y0, 1, 16);
          }
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = ramp[2];
          ctx.fillRect(x0, y0, TILE_VOXELS, TILE_VOXELS);

          ctx.globalAlpha = checker ? 0.09 : 0.16;
          ctx.fillStyle = ART[this.direction].ink;
          ctx.fillRect(x0, y0, 16, 16);
          ctx.globalAlpha = 0.48;
          ctx.fillStyle = ramp[0];
          ctx.fillRect(x0, y0 + TILE_VOXELS - 1, TILE_VOXELS, 1);
          ctx.fillRect(x0 + TILE_VOXELS - 1, y0, 1, TILE_VOXELS);

          ctx.globalAlpha = 1;
        }
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const x = gx + dx,
            y = gy + dy;
          if (
            x >= 0 &&
            y >= 0 &&
            x < gym.grid.width &&
            y < gym.grid.height &&
            getFloorKindAt(gym, x, y) === kind
          )
            continue;
          ctx.fillStyle = kind === 'rubber' ? ART[this.direction].ink : ART[this.direction].curb;
          ctx.fillRect(x0 + (dx > 0 ? 15 : 0), y0 + (dy > 0 ? 15 : 0), dx ? 1 : 16, dy ? 1 : 16);
        }
        if (this.direction === 'club') continue;
        if (kind === 'rubber') {
          ctx.fillStyle = ramp[3];
          ctx.fillRect(x0 + 3, y0 + 4, 1, 1);
          ctx.fillRect(x0 + 10, y0 + 11, 1, 1);
          ctx.fillRect(x0 + 12, y0 + 3, 1, 1);
        } else if (kind === 'turf') {
          ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
          ctx.globalAlpha = 0.4;
          ctx.fillRect(x0 + 7, y0 + 1, 1, gy % 3 === 0 ? 14 : 4);
          if (gy % 3 === 0) ctx.fillRect(x0 + 5, y0 + 8, 5, 1);
          ctx.globalAlpha = 1;
        } else if (kind === 'wood' || kind === 'sauna_wood') {
          ctx.globalAlpha = checker ? 0.09 : 0.16;
          ctx.fillStyle = ART[this.direction].ink;
          ctx.fillRect(x0, y0, 16, 16);
          ctx.globalAlpha = 0.48;
          ctx.fillStyle = ramp[0];
          ctx.fillRect(x0, y0 + 5, TILE_VOXELS, 1);
          ctx.fillRect(x0, y0 + 10, TILE_VOXELS, 1);
          ctx.fillStyle = ramp[3];
          ctx.fillRect(x0 + 2, y0 + 2, 5, 1);
          ctx.fillRect(x0 + 8, y0 + 7, 5, 1);
        } else if (kind === 'pool_water') {
          ctx.fillStyle = ramp[3];
          ctx.globalAlpha = 0.65;
          ctx.fillRect(x0 + 2, y0 + 7, 12, 1);
          ctx.fillRect(x0 + 5, y0 + 12, 6, 1);
          ctx.globalAlpha = 1;
        }
      }
    }

    // Welcome mat at the front gym doorway threshold
    const doorX = Math.floor(pw * 0.45);
    ctx.fillStyle = WORLD_CHROME_COLORS.outline;
    ctx.fillRect(doorX - 10, ph - 10, 20, 8);
    ctx.fillStyle = EXTERIOR_COLORS.paintYellow;
    ctx.fillRect(doorX - 8, ph - 8, 16, 4);

    finishSurface(ctx, this.direction);
    this.floorCanvas = canvas;
    this.floorCacheKey = key;
    return canvas;
  }

  private getOrBakeYawEntry(
    stack: BakedVoxelStack,
    combinedYaw: number,
    squash: number,
    sliceSpread: number,
    zoom: number,
  ): YawCacheEntry {
    const { bucket, bucketYaw } = normalizeYawBucket(combinedYaw);
    const qZoom = Math.max(0.5, Math.round(zoom * 12) / 12);
    const cosPhi = Math.sqrt(Math.max(0.04, 1 - squash * squash));
    const liftPerSlice = Math.abs(cosPhi * qZoom * sliceSpread);
    const subSteps = sliceSpread <= 1.05 ? Math.max(2, Math.ceil(liftPerSlice * 1.3)) : 1;

    const key = `${stack.id}:${bucket}:${Math.round(squash * 100)}:${Math.round(sliceSpread * 100)}:${subSteps}:${Math.round(qZoom * 12)}`;
    const cached = this.yawCache.get(key);
    if (cached) {
      this.yawCache.delete(key);
      this.yawCache.set(key, cached);
      return cached;
    }

    const cos = Math.cos(bucketYaw);
    const sin = Math.sin(bucketYaw);
    const cosZ = cos * qZoom;
    const sinZ = sin * qZoom;
    const sw = stack.width;
    const sh = stack.depth;
    const halfW = Math.ceil((Math.abs(cosZ) * sw + Math.abs(sinZ) * sh) * 0.5) + 3;
    const halfH = Math.ceil((Math.abs(sinZ) * sw + Math.abs(cosZ) * sh) * 0.5 * squash) + 3;
    const maxSlice =
      stack.activeSlices.length > 0
        ? stack.activeSlices[stack.activeSlices.length - 1]
        : Math.max(0, stack.slices - 1);
    const maxLift = Math.ceil((maxSlice + 1) * sliceSpread * cosPhi * qZoom) + 3;

    const cw = halfW * 2 + Math.ceil(maxSlice * 0.32 * qZoom);
    const ch = halfH * 2 + maxLift + Math.ceil(maxSlice * 0.14 * qZoom);
    const offsetX = halfW;
    const offsetY = halfH + maxLift;

    const drawStrip = (targetCtx: CanvasRenderingContext2D, strip: HTMLCanvasElement) => {
      for (let i = 0; i < stack.activeSlices.length; i++) {
        const slice = stack.activeSlices[i];
        for (let step = 0; step < subSteps; step++) {
          const lift = (slice + step / subSteps) * sliceSpread * cosPhi * qZoom;
          targetCtx.setTransform(cosZ, sinZ * squash, -sinZ, cosZ * squash, offsetX, offsetY - lift);
          targetCtx.drawImage(strip, slice * sw, 0, sw, sh, -sw * 0.5, -sh * 0.5, sw, sh);
        }
      }
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const diff = createOffscreen(cw, ch);
    let graded = this.gradedStrips.get(stack);
    if (!graded) {
      const strip = createOffscreen(stack.diffuseStrip.width, stack.diffuseStrip.height);
      strip.ctx.drawImage(stack.diffuseStrip, 0, 0);
      finishSurface(strip.ctx, this.direction, true);
      graded = strip.canvas;
      this.gradedStrips.set(stack, graded);
    }
    drawStrip(diff.ctx, graded);
    if (this.direction === 'print') {
      const mask = createOffscreen(cw, ch);
      mask.ctx.drawImage(diff.canvas, 0, 0);
      mask.ctx.globalCompositeOperation = 'source-in';
      mask.ctx.fillStyle = ART.print.ink;
      mask.ctx.fillRect(0, 0, cw, ch);
      diff.ctx.globalCompositeOperation = 'destination-over';
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        diff.ctx.drawImage(mask.canvas, dx, dy);
    }

    let emissiveCanvas: HTMLCanvasElement | null = null;
    if (stack.hasEmissive) {
      const em = createOffscreen(cw, ch);
      drawStrip(em.ctx, stack.emissiveStrip);
      emissiveCanvas = em.canvas;
    }

    const shCanvas = createOffscreen(cw, ch);
    shCanvas.ctx.save();
    for (let i = 0; i < stack.activeSlices.length; i += 2) {
      const slice = stack.activeSlices[i];
      shCanvas.ctx.setTransform(
        cosZ,
        sinZ * squash,
        -sinZ,
        cosZ * squash,
        offsetX + slice * 0.32 * qZoom,
        offsetY + slice * 0.14 * qZoom,
      );
      shCanvas.ctx.drawImage(stack.shadowStrip, slice * sw, 0, sw, sh, -sw * 0.5, -sh * 0.5, sw, sh);
    }
    shCanvas.ctx.restore();

    const entry: YawCacheEntry = {
      canvas: diff.canvas,
      emissiveCanvas,
      shadowCanvas: shCanvas.canvas,
      offsetX,
      offsetY,
    };

    this.cachePixels += pixelCost(entry);
    while (this.yawCache.size >= MAX_CACHE_ENTRIES || this.cachePixels > MAX_CACHE_PIXELS) {
      const oldest = this.yawCache.entries().next().value;
      if (!oldest) break;
      this.cachePixels -= pixelCost(oldest[1]);
      this.yawCache.delete(oldest[0]);
    }
    this.yawCache.set(key, entry);
    return entry;
  }

  /**
   * Draws a chunky 3-stratum diorama cutaway plinth beneath the entire exterior
   * neighborhood plot (concrete curb -> clay/gravel sub-base -> dark bedrock).
   */
  private drawNeighborhoodPlinth(
    ctx: CanvasRenderingContext2D,
    gym: GymScene,
    cam: VoxelCameraState,
    viewW: number,
    viewH: number,
    yaw: number,
    hasSurroundings: boolean,
  ) {
    const pad = hasSurroundings ? PLOT_MARGIN_TILES * TILE_VOXELS : 0;
    const minX = -pad;
    const minY = -pad;
    const maxX = gym.grid.width * TILE_VOXELS + pad;
    const maxY = gym.grid.height * TILE_VOXELS + pad;

    const frontX = Math.sin(yaw) >= 0 ? maxX : minX;
    const frontY = Math.cos(yaw) >= 0 ? maxY : minY;

    const p = (wx: number, wy: number, wz: number) => worldToScreen(wx, wy, wz, cam, viewW, viewH, yaw);

    const a = ART[this.direction];
    const corners = [p(minX, minY, -16), p(maxX, minY, -16), p(maxX, maxY, -16), p(minX, maxY, -16)];
    for (const d of [12, 8, 4]) {
      drawScreenPoly(
        ctx,
        corners.map(({ sx, sy }) => ({ sx: sx + d * 0.3, sy: sy + d })),
        a.ink,
        undefined,
        0.09,
      );
    }
    for (const side of [0, 1]) {
      const q = (u: number, z: number) => (side ? p(u, frontY, z) : p(frontX, u, z));
      const start = side ? minX : minY,
        end = side ? maxX : maxY;
      const band = (u: number, v: number, top: number, bottom: number, color: string, alpha = 1) =>
        drawScreenPoly(ctx, [q(u, top), q(v, top), q(v, bottom), q(u, bottom)], color, undefined, alpha);
      if (this.direction === 'club') {
        band(start, end, 0, -15, a.shade);
        band(start, end, 0, -4, CLUB.concrete);
        band(start, end, -4, -6, CLUB.stoneDark);
        band(start, end, -6, -12, CLUB.concreteDark);
        band(start, end, -12, -15, CLUB.ink);
        if (!side) band(start, end, 0, -15, CLUB.ink, 0.16);
        continue;
      }
      band(start, end, 0, -16, a.ink);
      band(start, end, 0, -4, a.curb);
      band(start, end, -5, -13, a.base);
      band(start, end, -12, -13, a.ink, 0.38);
      for (let u = start; u < end; u += 16) {
        band(u, u + 1, 0, -4, a.ink, 0.65);
        if (this.direction === 'toy') {
          band(u + 3, u + 13, -6, -10, a.curb, 0.5);
        } else {
          const depth = -6 - ((u / 16 + 4) % 4);
          band(u + 4, u + 9, depth, depth - 2, a.curb, 0.4);
          band(u + 10, u + 14, -10, -12, a.ink, 0.34);
          band(u, u + 2, -5, -9, a.ink, 0.32);
        }
      }
      if (!side) band(start, end, 0, -16, a.ink, 0.28);
    }
  }

  private walls = new Map<string, HTMLCanvasElement>();

  private drawCutawayRoomWalls(
    ctx: CanvasRenderingContext2D,
    gym: GymScene,
    cam: VoxelCameraState,
    viewW: number,
    viewH: number,
    yaw: number,
    direction: ArtDirection,
  ) {
    const theme = gym.theme ?? DEFAULT_GYM_THEME;
    const a = ART[direction];
    const W = gym.grid.width * TILE_VOXELS,
      H = gym.grid.height * TILE_VOXELS;
    const backX = Math.sin(yaw) >= 0 ? 0 : W,
      backY = Math.cos(yaw) >= 0 ? 0 : H;
    for (const alongY of [true, false]) {
      const length = alongY ? H : W;
      const reverse = alongY ? Math.sin(yaw) > 0 : Math.cos(yaw) < 0;
      const p = (x: number, z: number, out = 0) => {
        const u = reverse ? length - x : x;
        return worldToScreen(
          alongY ? backX + (backX ? out : -out) : u,
          alongY ? u : backY + (backY ? out : -out),
          z,
          cam,
          viewW,
          viewH,
          yaw,
        );
      };
      const key = [length, alongY, direction, theme.wallStyle, theme.accent, theme.lighting].join('/');
      let wall = this.walls.get(key);
      if (!wall) {
        if (this.walls.size >= 8) this.walls.clear();
        wall = wallTexture(length, alongY, theme, direction);
        this.walls.set(key, wall);
      }
      const z = WALL_HEIGHT;
      const start = p(0, z),
        end = p(length, z),
        foot = p(0, 0);
      const near = start.sy > end.sy ? 0 : length;
      drawScreenPoly(ctx, [p(near, 0), p(near, 0, 5), p(near, z, 5), p(near, z)], a.timber, a.ink);
      if (Math.abs(end.sx - start.sx) > 0.1) {
        ctx.save();
        ctx.transform(
          (end.sx - start.sx) / length,
          (end.sy - start.sy) / length,
          0,
          (foot.sy - start.sy) / z,
          start.sx,
          start.sy,
        );
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(wall, 0, 0, length, z);
        ctx.restore();
      }
      drawScreenPoly(ctx, [start, end, p(length, z, 5), p(0, z, 5)], a.curb, a.ink);
      if (direction === 'club') continue;
      for (let x = 8; x < length; x += 16)
        drawScreenPoly(
          ctx,
          [p(x, z), p(x + 1, z), p(x + 1, z, 5), p(x, z, 5)],
          a.timber,
          undefined,
          0.6,
        );
    }
  }

  public render(params: GymVoxelRenderParams): void {
    const {
      ctx,
      viewW,
      viewH,
      direction,
      gym,
      projection,
      effects,
      heatmapMetric,
      cam,
      yawMode,
      selectedStationId,
      hoveredTile,
      ghostStation,
      avatarState,
      playerAppearance,
      plumbobMood,
      ambientNpcs,
      highlightPath,
      livePulseEnabled,
      timeMs,
    } = params;

    const theme = gym.theme ?? DEFAULT_GYM_THEME;
    const surroundings = theme.surroundings ?? 'retail_carpark';
    const hasSurroundings = surroundings !== 'minimal';
    const lightColors = LIGHTING_MOOD_THEMES[theme.lighting];

    const yaw = getEffectiveYaw(cam, yawMode);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const cosZ = cos * cam.zoom;
    const sinZ = sin * cam.zoom;

    ctx.save();
    if (this.direction !== direction) {
      this.direction = direction;
      this.yawCache.clear();
      this.cachePixels = 0;
      this.gradedStrips = new WeakMap();
    }
    const density = ctx.getTransform().a;
    ctx.imageSmoothingEnabled = direction === 'club';
    backdrop(ctx, viewW, viewH, direction, timeMs);

    // 2. Chunky stratified diorama plinth under the whole neighborhood plot
    this.drawNeighborhoodPlinth(ctx, gym, cam, viewW, viewH, yaw, hasSurroundings);

    // 3. Exterior neighborhood ground plane (car park, garden, city street, or industrial yard)
    if (hasSurroundings) {
      const plotCanvas = this.ensureExteriorPlotCanvas(gym, surroundings);
      const padVoxels = PLOT_MARGIN_TILES * TILE_VOXELS;
      const plotOrigin = worldToScreen(-padVoxels, -padVoxels, -0.4, cam, viewW, viewH, yaw);
      ctx.save();
      ctx.transform(cosZ, sinZ * cam.squash, -sinZ, cosZ * cam.squash, plotOrigin.sx, plotOrigin.sy);
      ctx.drawImage(plotCanvas, 0, 0);
      ctx.restore();
    }

    // 4. Exterior props behind the gym back walls (split by depth relative to room center!)
    const exteriorProps = buildExteriorProps(gym, surroundings);

    // 6. Baked interior gym voxel floor (raised slightly above exterior sidewalk)
    const floorCanvas = this.ensureFloorCanvas(gym);
    const origin0 = worldToScreen(0, 0, 0, cam, viewW, viewH, yaw);
    ctx.save();
    ctx.transform(cosZ, sinZ * cam.squash, -sinZ, cosZ * cam.squash, origin0.sx, origin0.sy);
    ctx.drawImage(floorCanvas, 0, 0);
    const w = gym.grid.width * TILE_VOXELS,
      h = gym.grid.height * TILE_VOXELS;
    // Recesses at the two standing walls and light shafts clipped to the floor.
    ctx.save();
    if (sin < 0) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    if (cos < 0) {
      ctx.translate(0, h);
      ctx.scale(1, -1);
    }
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    for (const side of [0, 1]) {
      const shade = ctx.createLinearGradient(0, 0, side ? 0 : 12, side ? 12 : 0);
      shade.addColorStop(0, ART[direction].ink);
      shade.addColorStop(1, 'transparent');
      ctx.globalAlpha = direction === 'club' ? 0.32 : 0.54;
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.transform(1, 0.32, 0, 1, 0, 0);
    const spill = ctx.createLinearGradient(0, 0, w * 0.8, 0);
    spill.addColorStop(0, ART[direction].light);
    spill.addColorStop(1, 'transparent');
    ctx.fillStyle = spill;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha =
      direction === 'dusk'
        ? 0.42
        : direction === 'print'
          ? 0.09
          : theme.lighting === 'golden'
            ? 0.3
            : 0.15;
    if (direction === 'club') ctx.globalAlpha *= 0.55;
    for (let y = 7; y < h; y += 16) ctx.fillRect(0, y, w * 0.8, 13);
    ctx.restore();
    ctx.restore();

    // 7. Thermal heatmap tiles & cursor overlays
    const stationByTile = new Map<string, GymStation>();
    for (const s of gym.stations) {
      stationByTile.set(`${s.x},${s.y}`, s);
    }
    const pathTiles = new Set(highlightPath.map((pt) => `${pt.x},${pt.y}`));
    const pulsePhase = (timeMs / 420) % (Math.PI * 2);

    const drawTileOverlay = (gx: number, gy: number, color: string, alpha: number) => {
      const x0 = gx * TILE_VOXELS;
      const y0 = gy * TILE_VOXELS;
      drawScreenPoly(
        ctx,
        [
          worldToScreen(x0, y0, 0.2, cam, viewW, viewH, yaw),
          worldToScreen(x0 + TILE_VOXELS, y0, 0.2, cam, viewW, viewH, yaw),
          worldToScreen(x0 + TILE_VOXELS, y0 + TILE_VOXELS, 0.2, cam, viewW, viewH, yaw),
          worldToScreen(x0, y0 + TILE_VOXELS, 0.2, cam, viewW, viewH, yaw),
        ],
        color,
        color,
        alpha,
      );
    };

    for (let gy = 0; gy < gym.grid.height; gy++) {
      for (let gx = 0; gx < gym.grid.width; gx++) {
        const key = `${gx},${gy}`;
        const station = stationByTile.get(key);
        const stats = station ? projection.byStationId[station.id] : undefined;
        const intensity = getStationIntensity(stats, projection, heatmapMetric);
        const onPath = pathTiles.has(key);

        if (onPath) {
          drawTileOverlay(gx, gy, WORLD_CHROME_COLORS.replayPath, 0.34);
        } else if (intensity > 0.02) {
          const centre = worldToScreen(
            (gx + 0.5) * TILE_VOXELS,
            (gy + 0.5) * TILE_VOXELS,
            0.3,
            cam,
            viewW,
            viewH,
            yaw,
          );
          ctx.save();
          ctx.translate(centre.sx, centre.sy);
          ctx.scale(1, cam.squash);
          ctx.beginPath();
          ctx.arc(0, 0, cam.zoom * 9, 0, Math.PI * 2);
          ctx.lineWidth = cam.zoom * (0.9 + intensity * 0.85);
          ctx.strokeStyle = heatColorForIntensity(intensity, heatmapMetric);
          ctx.globalAlpha = 0.56 + 0.43 * intensity;
          ctx.stroke();
          ctx.restore();
          const boost = livePulseEnabled || heatmapMetric === 'recency' ? 0.1 * Math.sin(pulsePhase) : 0;
          drawTileOverlay(
            gx,
            gy,
            heatColorForIntensity(intensity, heatmapMetric),
            0.08 + intensity * 0.2 + boost * 0.4,
          );
        }

        if (station && station.id === selectedStationId) {
          drawTileOverlay(gx, gy, WORLD_CHROME_COLORS.cursorSelect, 0.35);
        } else if (hoveredTile && hoveredTile.x === gx && hoveredTile.y === gy) {
          drawTileOverlay(gx, gy, WORLD_CHROME_COLORS.cursorHover, 0.26);
        }
      }
    }

    // 8. Gather all 3D voxel stacks (interior stations + exterior cars/lamps/trees + avatars)
    interface StackRenderItem {
      stack: BakedVoxelStack;
      station?: GymStation;
      actor?: ClubActor;
      prop?: ExteriorPropInstance;
      localYaw: number;
      depth: number;
      sx: number;
      sy: number;
      alpha: number;
      selected: boolean;
      label?: string;
      speechBubble?: string | null;
      pulseColor?: string;
      showPlumbob?: boolean;
      behind?: boolean;
      castsLightPool?: boolean;
    }

    const items: StackRenderItem[] = [];

    for (const prop of exteriorProps) {
      const wx = (prop.tx + 0.5) * TILE_VOXELS;
      const wy = (prop.ty + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, -0.3, cam, viewW, viewH, yaw);
      items.push({
        prop,
        stack: getExteriorPropStack(
          direction === 'toy' && prop.kind === 'street_tree' ? 'topiary' : prop.kind,
        ),
        localYaw: prop.rotation,
        depth: proj.depth,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 1,
        selected: false,
        behind:
          (wx < 0 && sin >= 0) ||
          (wx > gym.grid.width * TILE_VOXELS && sin < 0) ||
          (wy < 0 && cos >= 0) ||
          (wy > gym.grid.height * TILE_VOXELS && cos < 0),
        castsLightPool: prop.castsLightPool,
      });
    }

    for (const station of gym.stations) {
      const wx = (station.x + 0.5) * TILE_VOXELS;
      const wy = (station.y + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, 0, cam, viewW, viewH, yaw);
      const stats = projection.byStationId[station.id];
      const intensity = getStationIntensity(stats, projection, heatmapMetric);
      items.push({
        station,
        stack: getStationVoxelStack(station.kind, station.variant ?? 'standard'),
        localYaw: -station.rotation * (Math.PI * 0.5),
        depth: proj.depth,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 1,
        selected: station.id === selectedStationId,
        label: station.label ?? station.kind.replace(/_/g, ' ').toUpperCase(),
        pulseColor:
          (livePulseEnabled || heatmapMetric === 'recency') && intensity > 0.15
            ? heatColorForIntensity(intensity, heatmapMetric)
            : undefined,
      });
    }

    if (ghostStation) {
      const wx = (ghostStation.x + 0.5) * TILE_VOXELS;
      const wy = (ghostStation.y + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, 0, cam, viewW, viewH, yaw);
      items.push({
        station: ghostStation,
        stack: getStationVoxelStack(ghostStation.kind, ghostStation.variant ?? 'standard'),
        localYaw: -ghostStation.rotation * (Math.PI * 0.5),
        depth: proj.depth + 0.5,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 0.55,
        selected: false,
      });
    }

    const animToggle = (Math.floor(timeMs / (avatarState?.mode === 'train' ? 620 : 190)) % 2) as 0 | 1;

    for (const [index, npc] of ambientNpcs.entries()) {
      if (avatarState && Math.hypot(npc.x - avatarState.x, npc.y - avatarState.y) < 0.55) continue;
      const wx = (npc.x + 0.5) * TILE_VOXELS;
      const wy = (npc.y + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, 0, cam, viewW, viewH, yaw);
      items.push({
        actor: {
          look: npc.appearance,
          motion: npc.mode === 'train' && index !== 1 ? 'curl' : npc.mode,
          phase: timeMs / (npc.mode === 'walk' ? 121 : 330) + index * 1.7,
        },
        stack: getAvatarVoxelStack(
          npc.appearance,
          npc.mode === 'train' && index !== 1 ? 'curl' : npc.mode,
          (Math.floor(timeMs / (npc.mode === 'walk' ? 190 : 610) + index * 0.67) % 2) as 0 | 1,
        ),
        localYaw: npc.facingLeft ? Math.PI * 0.5 : 0,
        depth: proj.depth + 1.5,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 1,
        selected: false,
      });
    }

    if (avatarState) {
      const wx = (avatarState.x + 0.5) * TILE_VOXELS;
      const wy = (avatarState.y + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, 0, cam, viewW, viewH, yaw);
      const avatarMode = avatarState.mode === 'train' ? 'train' : 'walk';
      items.push({
        actor: {
          look: playerAppearance,
          motion: avatarMode,
          phase: timeMs / (avatarMode === 'walk' ? 121 : 360),
        },
        stack: getAvatarVoxelStack(playerAppearance, avatarMode, animToggle),
        localYaw: avatarState.facingLeft ? Math.PI * 0.5 : 0,
        depth: proj.depth + 2.2,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 1,
        selected: false,
        speechBubble: avatarState.speechBubble,
        showPlumbob: true,
      });
    }

    items.sort((a, b) => a.depth - b.depth);

    // The exploded view always shows the underlying voxel construction.
    const club = direction === 'club' && cam.sliceSpread === 1;
    // 9. Cast ground shadow pass
    ctx.save();
    const pad = hasSurroundings ? PLOT_MARGIN_TILES * TILE_VOXELS : 0;
    ctx.beginPath();
    for (const [x, y] of [
      [-pad, -pad],
      [w + pad, -pad],
      [w + pad, h + pad],
      [-pad, h + pad],
    ]) {
      const pt = worldToScreen(x, y, 0, cam, viewW, viewH, yaw);
      ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = direction === 'print' ? 0.42 : lightColors.shadowAlpha;
    if (direction === 'storybook') {
      ctx.shadowBlur = cam.zoom * 2 * density;
      ctx.shadowColor = ART.storybook.ink;
    }
    for (const item of items) {
      if (item.alpha < 1) continue;
      if (effects.contact) {
        ctx.save();
        ctx.translate(item.sx, item.sy);
        ctx.scale(cam.zoom, cam.zoom * cam.squash);
        const radius = item.actor ? 5 : Math.min(14, item.stack.width * 0.62);
        const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        contact.addColorStop(0, LIGHT_LAB.ink);
        contact.addColorStop(0.45, LIGHT_LAB.ink + 'a0');
        contact.addColorStop(1, LIGHT_LAB.ink + '00');
        ctx.fillStyle = contact;
        ctx.globalAlpha = effects.contact * 0.008;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
        ctx.restore();
      }
      if (club) {
        ctx.save();
        ctx.translate(item.sx, item.sy);
        ctx.scale(cam.zoom, cam.zoom * cam.squash);
        const radius = item.actor ? 5.5 : item.stack.id === 'street_tree' ? 20 : item.stack.width * 0.68;
        if (item.prop?.kind === 'street_tree') ctx.translate(4, 2);
        ctx.fillStyle = CLUB.ink;
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.1;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 0.6, radius * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      const entry = this.getOrBakeYawEntry(
        item.stack,
        yaw + item.localYaw,
        cam.squash,
        cam.sliceSpread,
        cam.zoom * density,
      );

      ctx.drawImage(
        entry.shadowCanvas,
        (Math.round(item.sx * density) - entry.offsetX) / density,
        (Math.round(item.sy * density) - entry.offsetY) / density,
        entry.canvas.width / density,
        entry.canvas.height / density,
      );
    }
    ctx.restore();

    // 10. Warm volumetric ground light pools under streetlamps & neon signs in Golden/Night moods
    if (direction === 'dusk' || theme.lighting === 'night' || theme.lighting === 'golden') {
      const poolStrength = direction === 'dusk' ? 0.63 : theme.lighting === 'night' ? 0.31 : 0.19;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const item of items) {
        if (!item.castsLightPool) continue;
        const rad =
          (item.stack.id === 'bollard' ? 10 : item.stack.id === 'entrance' ? 36 : 24) * cam.zoom;
        const grad = ctx.createRadialGradient(item.sx, item.sy, 0, item.sx, item.sy, rad);
        grad.addColorStop(0, EXTERIOR_COLORS.lampGlow);
        grad.addColorStop(1, 'transparent');
        ctx.globalAlpha = poolStrength;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(item.sx, item.sy, rad, rad * cam.squash, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const drawClubModel = (item: StackRenderItem) => {
      ctx.save();
      ctx.translate(item.sx, item.sy);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.globalAlpha = item.alpha;
      const model = new ClubModel(ctx, yaw + item.localYaw, cam.squash);
      if (item.actor) model.actor(item.actor);
      else if (item.station) model.station(item.station);
      else if (item.prop)
        model.exterior(item.prop.kind, Math.abs(Math.round(item.prop.tx * 7 + item.prop.ty * 11)));
      ctx.restore();
    };
    const drawItem = (item: StackRenderItem) => {
      if (item.pulseColor) {
        const ring = pulsePhase / (Math.PI * 2);
        ctx.save();
        ctx.strokeStyle = item.pulseColor;
        ctx.globalAlpha = (1 - ring) * 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(
          item.sx,
          item.sy,
          (8 + ring * 16) * (cam.zoom / 2),
          (8 + ring * 16) * (cam.zoom / 2) * cam.squash,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.restore();
      }

      const entry = club
        ? null
        : this.getOrBakeYawEntry(
            item.stack,
            yaw + item.localYaw,
            cam.squash,
            cam.sliceSpread,
            cam.zoom * density,
          );
      ctx.save();
      ctx.globalAlpha = item.alpha;
      if (!entry) drawClubModel(item);
      else
        ctx.drawImage(
          entry.canvas,
          (Math.round(item.sx * density) - entry.offsetX) / density,
          (Math.round(item.sy * density) - entry.offsetY) / density,
          entry.canvas.width / density,
          entry.canvas.height / density,
        );
      if (item.castsLightPool && (direction === 'dusk' || theme.lighting === 'night')) {
        const street = item.stack.id === 'street_lamp';
        const lift =
          (street ? 25 : item.stack.id === 'bollard' ? 8 : 16) *
          cam.zoom *
          Math.sqrt(1 - cam.squash ** 2) *
          cam.sliceSpread;
        const x = item.sx + (street ? 4 * Math.cos(yaw + item.localYaw) * cam.zoom : 0);
        const y =
          item.sy - lift + (street ? 4 * Math.sin(yaw + item.localYaw) * cam.zoom * cam.squash : 0);
        const r = cam.zoom * (street ? 14 : 9);
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(x, y, 0, x, y, r);
        halo.addColorStop(0, ART[direction].light);
        halo.addColorStop(1, 'transparent');
        ctx.fillStyle = halo;
        ctx.globalAlpha = direction === 'dusk' ? 0.5 : 0.22;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        if (street)
          drawScreenPoly(
            ctx,
            [
              { sx: x - 2, sy: y },
              { sx: x + 2, sy: y },
              { sx: x + r, sy: item.sy },
              { sx: x - r, sy: item.sy },
            ],
            ART[direction].light,
            undefined,
            direction === 'dusk' ? 0.16 : 0.07,
          );
      }
      if (effects.bloom && item.castsLightPool) {
        const lamp = item.prop?.kind === 'street_lamp';
        const height = lamp
          ? 25
          : item.prop?.kind === 'bollard'
            ? 8
            : item.prop?.kind === 'entrance'
              ? 22
              : 15;
        const x = item.sx + (lamp ? 5 * Math.cos(yaw + item.localYaw) * cam.zoom : 0);
        const y =
          item.sy -
          height * cam.zoom * Math.sqrt(1 - cam.squash ** 2) * cam.sliceSpread +
          (lamp ? 5 * Math.sin(yaw + item.localYaw) * cam.zoom * cam.squash : 0);
        bloom(ctx, x, y, (lamp ? 30 : 17) * cam.zoom, effects.bloom, effects.warmth < 0);
      }
      if (entry?.emissiveCanvas) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha =
          (direction === 'dusk' ? 0.46 : direction === 'print' ? 0.06 : 0.26) *
          item.alpha *
          lightColors.emissiveBoost;
        ctx.drawImage(
          entry.emissiveCanvas,
          (Math.round(item.sx * density) - entry.offsetX) / density,
          (Math.round(item.sy * density) - entry.offsetY) / density,
          entry.canvas.width / density,
          entry.canvas.height / density,
        );
      }
      ctx.restore();
    };
    for (const item of items) if (item.behind) drawItem(item);
    this.drawCutawayRoomWalls(ctx, gym, cam, viewW, viewH, yaw, direction);
    if (effects.haze) {
      ctx.save();
      const fog = ctx.createLinearGradient(0, 0, 0, viewH * 0.65);
      const tone = effects.warmth > 0 ? LIGHT_LAB.white : LIGHT_LAB.haze;
      fog.addColorStop(0, tone);
      fog.addColorStop(0.43, tone + 'b8');
      fog.addColorStop(1, tone + '00');
      ctx.globalAlpha = effects.haze * 0.0075;
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
    windowShafts(ctx, viewW, viewH, cam, yaw, w, h, effects);
    if (effects.bloom) {
      const sign = worldToScreen(w / 2, cos >= 0 ? 0 : h, 19, cam, viewW, viewH, yaw);
      bloom(ctx, sign.sx, sign.sy, cam.zoom * 34, effects.bloom * 0.65, effects.warmth < 0);
    }
    for (const item of items) if (!item.behind) drawItem(item);

    ctx.save();
    ctx.fillStyle = lightColors.overlayColor;
    ctx.globalAlpha =
      lightColors.overlayAlpha * (direction === 'dusk' || theme.lighting !== 'night' ? 1 : 0.36);
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();

    if (direction === 'dusk' || direction === 'storybook') {
      ctx.save();
      ctx.fillStyle = ART[direction].light;
      for (let i = 0; i < 41; i++) {
        const t = timeMs * 0.0006 + i;
        const pt = worldToScreen(
          ((i * 71) % w) + 4 * Math.cos(t),
          (i * 31) % h,
          17 + 9 * Math.sin(t),
          cam,
          viewW,
          viewH,
          yaw,
        );
        ctx.globalAlpha = (0.45 + 0.4 * Math.cos(t)) * (direction === 'dusk' ? 1 : 0.5);
        ctx.fillRect(pt.sx, pt.sy, 1.5, 1.5);
      }
      ctx.restore();
    }
    if (effects !== BASE_LIGHT) this.lighting.finish(ctx, viewW, viewH, effects);
    // Keep selection text in the inspector until the pointer is over the station.
    for (const item of items) {
      const headTopY = item.sy - 23 * Math.sqrt(1 - cam.squash ** 2) * cam.zoom * cam.sliceSpread;

      if (item.showPlumbob && !club) {
        drawSimsPlumbob(ctx, item.sx, headTopY - 12 - (club ? cam.zoom * 5 : 0), plumbobMood, timeMs);
      }

      const bubbleText =
        item.speechBubble ??
        (item.selected &&
        hoveredTile &&
        stationByTile.get(`${hoveredTile.x},${hoveredTile.y}`)?.id === selectedStationId
          ? item.label
          : null);
      if (!bubbleText) continue;
      const clean = bubbleText.length > 34 ? `${bubbleText.slice(0, 33)}…` : bubbleText;
      ctx.save();
      ctx.font = 'bold 11px monospace';
      const tw = Math.ceil(ctx.measureText(clean).width);
      const bw = tw + 12;
      const bh = 18;
      const bx = Math.round(item.sx - bw / 2);
      const by = Math.round(headTopY - (item.showPlumbob && !club ? 44 : 18));
      ctx.fillStyle = WORLD_CHROME_COLORS.outline;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 5);
      ctx.fill();
      ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean, Math.round(item.sx), by + bh / 2);
      ctx.restore();
    }

    ctx.restore();
  }
}
