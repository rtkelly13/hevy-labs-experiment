import { getStationIntensity, type GymHevyProjection, type HeatmapMetric } from '@/lib/gym/mapper';
import type { LifterAppearance, SimsStatusReport } from '@/lib/gym/motives';
import type { AmbientNpc } from '@/lib/gym/npcSim';
import { getFloorKindAt } from '@/lib/gym/pathfinding';
import type { AvatarFrameState } from '@/lib/gym/replay';
import {
  DEFAULT_GYM_THEME,
  type FloorKind,
  type GymSpec,
  type GymStation,
  type SurroundingStyle,
} from '@/lib/gym/schema';
import {
  getEffectiveYaw,
  TILE_VOXELS,
  worldToScreen,
  type VoxelCameraState,
  type YawMode,
} from './camera';
import { buildExteriorProps, getExteriorPropStack } from './exteriorModels';
import { getAvatarVoxelStack, getStationVoxelStack } from './gymModels';
import {
  EXTERIOR_COLORS,
  GYM_ACCENT_COLORS,
  GYM_MATERIAL_RAMPS,
  LIGHTING_MOOD_THEMES,
  PLUMBOB_COLORS,
  WALL_STYLE_THEMES,
  WORLD_CHROME_COLORS,
  type GymMaterialId,
} from './materials';
import type { BakedVoxelStack } from './voxelGrid';

interface YawCacheEntry {
  canvas: HTMLCanvasElement;
  emissiveCanvas: HTMLCanvasElement | null;
  shadowCanvas: HTMLCanvasElement;
  offsetX: number;
  offsetY: number;
}

const YAW_BUCKETS = 96;
const MAX_CACHE_ENTRIES = 1000;
const PLOT_MARGIN_TILES = 4;

function normalizeYawBucket(angle: number): { bucket: number; bucketYaw: number } {
  const twoPi = Math.PI * 2;
  const wrapped = ((angle % twoPi) + twoPi) % twoPi;
  const bucket = Math.round((wrapped / twoPi) * YAW_BUCKETS) % YAW_BUCKETS;
  return { bucket, bucketYaw: (bucket / YAW_BUCKETS) * twoPi };
}

function createOffscreen(w: number, h: number): {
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
  const bob = Math.sin(timeMs / 280) * 3;
  const spinW = 4.5 + Math.abs(Math.cos(timeMs / 520)) * 3.5;
  const h = 10;
  const y = Math.round(topY + bob);
  const colors = PLUMBOB_COLORS[mood];

  ctx.save();
  drawScreenPoly(
    ctx,
    [
      { sx: cx, sy: y - h },
      { sx: cx, sy: y + h },
      { sx: cx - spinW, sy: y },
    ],
    colors.light,
    WORLD_CHROME_COLORS.outline,
  );
  drawScreenPoly(
    ctx,
    [
      { sx: cx, sy: y - h },
      { sx: cx + spinW, sy: y },
      { sx: cx, sy: y + h },
    ],
    colors.mid,
    WORLD_CHROME_COLORS.outline,
  );
  ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
  ctx.fillRect(Math.round(cx - spinW * 0.35), Math.round(y - 3), 2, 3);
  ctx.restore();
}

export interface GymVoxelRenderParams {
  ctx: CanvasRenderingContext2D;
  viewW: number;
  viewH: number;
  gym: GymSpec;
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
  private readonly yawCache = new Map<string, YawCacheEntry>();
  private floorCacheKey = '';
  private floorCanvas: HTMLCanvasElement | null = null;
  private plotCacheKey = '';
  private plotCanvas: HTMLCanvasElement | null = null;

  /**
   * Bakes the exterior neighborhood ground plane (car park asphalt + stalls,
   * raised sidewalk apron, garden lawn, city crosswalks, or industrial yard).
   */
  private ensureExteriorPlotCanvas(
    gym: GymSpec,
    style: SurroundingStyle,
  ): HTMLCanvasElement {
    const key = `${gym.id}:${gym.grid.width}x${gym.grid.height}:${style}`;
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

    // 1. Base terrain across whole exterior plot
    for (let ty = 0; ty < gym.grid.height + PLOT_MARGIN_TILES * 2; ty++) {
      for (let tx = 0; tx < gym.grid.width + PLOT_MARGIN_TILES * 2; tx++) {
        const checker = (tx + ty) % 2 === 0;
        const px = tx * TILE_VOXELS;
        const py = ty * TILE_VOXELS;

        if (style === 'suburban_garden') {
          ctx.fillStyle = checker ? EXTERIOR_COLORS.lawnA : EXTERIOR_COLORS.lawnB;
          ctx.fillRect(px, py, TILE_VOXELS, TILE_VOXELS);
          if ((tx * 7 + ty * 13) % 9 === 0) {
            ctx.fillStyle = EXTERIOR_COLORS.lawnFlower;
            ctx.fillRect(px + 5, py + 7, 2, 2);
          }
        } else if (style === 'industrial_yard') {
          ctx.fillStyle = checker ? EXTERIOR_COLORS.yardA : EXTERIOR_COLORS.yardB;
          ctx.fillRect(px, py, TILE_VOXELS, TILE_VOXELS);
          ctx.fillStyle = EXTERIOR_COLORS.sidewalkSeam;
          ctx.fillRect(px, py + 15, 16, 1);
          ctx.fillRect(px + 15, py, 1, 16);
        } else {
          // Asphalt for retail_carpark and city_street
          ctx.fillStyle = checker ? EXTERIOR_COLORS.asphaltA : EXTERIOR_COLORS.asphaltB;
          ctx.fillRect(px, py, TILE_VOXELS, TILE_VOXELS);
          ctx.fillStyle = EXTERIOR_COLORS.asphaltSpeck;
          ctx.fillRect(px + ((tx * 5) % 12) + 2, py + ((ty * 7) % 12) + 2, 1, 1);
          ctx.fillRect(px + ((tx * 11) % 11) + 3, py + ((ty * 3) % 11) + 3, 1, 1);
        }
      }
    }

    // 2. Sidewalk apron / patio hugging the gym building
    if (style === 'retail_carpark' || style === 'city_street') {
      const swPad = TILE_VOXELS + 4;
      ctx.fillStyle = EXTERIOR_COLORS.sidewalkA;
      ctx.fillRect(gX0 - swPad, gY0 - swPad, gW + swPad * 2, gH + swPad * 2);

      // Paving slab lines
      ctx.fillStyle = EXTERIOR_COLORS.sidewalkSeam;
      for (let x = gX0 - swPad; x <= gX1 + swPad; x += TILE_VOXELS) {
        ctx.fillRect(x, gY0 - swPad, 1, gH + swPad * 2);
      }
      for (let y = gY0 - swPad; y <= gY1 + swPad; y += TILE_VOXELS) {
        ctx.fillRect(gX0 - swPad, y, gW + swPad * 2, 1);
      }
      // Crisp outer curb edge
      ctx.strokeStyle = WORLD_CHROME_COLORS.outline;
      ctx.lineWidth = 2;
      ctx.strokeRect(gX0 - swPad, gY0 - swPad, gW + swPad * 2, gH + swPad * 2);
    } else if (style === 'suburban_garden') {
      // Gravel driveway on east side + stepping-stone walkway at south entrance
      ctx.fillStyle = EXTERIOR_COLORS.drivewayA;
      ctx.fillRect(gX1 + 8, gY0, TILE_VOXELS * 3, gH + TILE_VOXELS * 4);
      ctx.fillStyle = EXTERIOR_COLORS.drivewayB;
      for (let y = gY0; y < totalH; y += 16) {
        ctx.fillRect(gX1 + 8, y, TILE_VOXELS * 3, 1);
      }
      // Stepping stones leading to entrance
      const midX = gX0 + Math.floor(gW * 0.45);
      for (let step = 0; step < 5; step++) {
        ctx.fillStyle = EXTERIOR_COLORS.gardenPath;
        ctx.fillRect(midX - 10, gY1 + 6 + step * 12, 20, 8);
      }
    }

    // 3. Road markings, parking bays, crosswalks & hazard stripes
    if (style === 'retail_carpark') {
      // Painted parking stalls along South apron
      const bayTop = gY1 + TILE_VOXELS + 10;
      const bayHeight = TILE_VOXELS * 2 + 6;
      ctx.fillStyle = EXTERIOR_COLORS.paintWhite;
      // Top parking stop bar
      ctx.fillRect(gX0, bayTop, gW - TILE_VOXELS, 2);
      for (let stall = 0; stall <= Math.floor(gym.grid.width / 2); stall++) {
        const sx = gX0 + stall * (TILE_VOXELS * 2);
        if (sx <= gX1) {
          ctx.fillRect(sx, bayTop, 2, bayHeight);
        }
      }
      // Oil stain detail in stall #2
      ctx.fillStyle = EXTERIOR_COLORS.asphaltOil;
      ctx.fillRect(gX0 + TILE_VOXELS * 2 + 8, bayTop + 14, 14, 10);

      // Zebra crosswalk from lot to gym entrance
      const crossX = gX1 - TILE_VOXELS * 2;
      ctx.fillStyle = EXTERIOR_COLORS.paintYellow;
      for (let s = 0; s < 5; s++) {
        ctx.fillRect(crossX + s * 6, bayTop + 4, 3, 24);
      }

      // Side parking bays on East edge
      const eastLeft = gX1 + TILE_VOXELS + 10;
      ctx.fillStyle = EXTERIOR_COLORS.paintWhite;
      ctx.fillRect(eastLeft, gY0, 2, gH - TILE_VOXELS);
      for (let r = 0; r <= Math.floor(gym.grid.height / 2); r++) {
        const sy = gY0 + r * (TILE_VOXELS * 2);
        if (sy <= gY1) {
          ctx.fillRect(eastLeft, sy, TILE_VOXELS * 2 + 4, 2);
        }
      }
    } else if (style === 'city_street') {
      // Dashed yellow street center line along south road
      const roadMidY = gY1 + TILE_VOXELS * 2 + 12;
      ctx.fillStyle = EXTERIOR_COLORS.paintYellow;
      for (let x = 8; x < totalW - 8; x += 24) {
        ctx.fillRect(x, roadMidY, 14, 2);
      }
      // White urban pedestrian crosswalk
      const cwX = gX0 + Math.floor(gW * 0.42);
      ctx.fillStyle = EXTERIOR_COLORS.paintWhite;
      for (let stripe = 0; stripe < 5; stripe++) {
        ctx.fillRect(cwX + stripe * 7, gY1 + TILE_VOXELS + 8, 4, 34);
      }
    } else if (style === 'industrial_yard') {
      // Safety yellow & black hazard apron at outdoor strongman yard
      const hazY = gY1 + 6;
      for (let x = gX0; x < gX1; x += 8) {
        ctx.fillStyle = (x / 8) % 2 === 0 ? EXTERIOR_COLORS.paintYellow : WORLD_CHROME_COLORS.outline;
        ctx.fillRect(x, hazY, 8, 4);
      }
    }

    this.plotCanvas = canvas;
    this.plotCacheKey = key;
    return canvas;
  }

  private ensureFloorCanvas(gym: GymSpec): HTMLCanvasElement {
    const key = `${gym.id}:${gym.updatedAt}:${gym.grid.width}x${gym.grid.height}:${gym.grid.defaultFloor}:${gym.floors.length}`;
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

        ctx.fillStyle = checker ? ramp[2] : ramp[1];
        ctx.fillRect(x0, y0, TILE_VOXELS, TILE_VOXELS);

        ctx.fillStyle = ramp[0];
        ctx.fillRect(x0, y0 + TILE_VOXELS - 1, TILE_VOXELS, 1);
        ctx.fillRect(x0 + TILE_VOXELS - 1, y0, 1, TILE_VOXELS);

        if (kind === 'rubber') {
          ctx.fillStyle = ramp[3];
          ctx.fillRect(x0 + 3, y0 + 4, 1, 1);
          ctx.fillRect(x0 + 10, y0 + 11, 1, 1);
          ctx.fillRect(x0 + 12, y0 + 3, 1, 1);
        } else if (kind === 'turf' && gx % 2 === 0) {
          ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
          ctx.globalAlpha = 0.4;
          ctx.fillRect(x0 + 7, y0 + 1, 2, TILE_VOXELS - 2);
          ctx.globalAlpha = 1;
        } else if (kind === 'wood') {
          ctx.fillStyle = ramp[0];
          ctx.fillRect(x0, y0 + 5, TILE_VOXELS, 1);
          ctx.fillRect(x0, y0 + 10, TILE_VOXELS, 1);
          ctx.fillStyle = ramp[3];
          ctx.fillRect(x0 + 2, y0 + 2, 5, 1);
          ctx.fillRect(x0 + 8, y0 + 7, 5, 1);
        }
      }
    }

    // Welcome mat at the front gym doorway threshold
    const doorX = Math.floor(pw * 0.45);
    ctx.fillStyle = WORLD_CHROME_COLORS.outline;
    ctx.fillRect(doorX - 10, ph - 10, 20, 8);
    ctx.fillStyle = EXTERIOR_COLORS.paintYellow;
    ctx.fillRect(doorX - 8, ph - 8, 16, 4);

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
    const subSteps =
      sliceSpread <= 1.05 ? Math.min(4, Math.max(2, Math.ceil(liftPerSlice))) : 1;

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

    const cw = Math.max(2, halfW * 2);
    const ch = Math.max(2, halfH * 2 + maxLift);
    const offsetX = halfW;
    const offsetY = halfH + maxLift;

    const drawStrip = (targetCtx: CanvasRenderingContext2D, strip: HTMLCanvasElement) => {
      for (let i = 0; i < stack.activeSlices.length; i++) {
        const slice = stack.activeSlices[i];
        for (let step = 0; step < subSteps; step++) {
          const lift = (slice + step / subSteps) * sliceSpread * cosPhi * qZoom;
          targetCtx.setTransform(
            cosZ,
            sinZ * squash,
            -sinZ,
            cosZ * squash,
            offsetX,
            offsetY - lift,
          );
          targetCtx.drawImage(strip, slice * sw, 0, sw, sh, -sw * 0.5, -sh * 0.5, sw, sh);
        }
      }
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const diff = createOffscreen(cw, ch);
    drawStrip(diff.ctx, stack.diffuseStrip);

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
      shCanvas.ctx.drawImage(
        stack.shadowStrip,
        slice * sw,
        0,
        sw,
        sh,
        -sw * 0.5,
        -sh * 0.5,
        sw,
        sh,
      );
    }
    shCanvas.ctx.restore();

    const entry: YawCacheEntry = {
      canvas: diff.canvas,
      emissiveCanvas,
      shadowCanvas: shCanvas.canvas,
      offsetX,
      offsetY,
    };

    if (this.yawCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.yawCache.keys().next().value;
      if (oldest !== undefined) {
        this.yawCache.delete(oldest);
      }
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
    gym: GymSpec,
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

    const p = (wx: number, wy: number, wz: number) =>
      worldToScreen(wx, wy, wz, cam, viewW, viewH, yaw);

    const strata: ReadonlyArray<{ z0: number; z1: number; left: string; right: string }> = [
      { z0: 0, z1: -3, left: EXTERIOR_COLORS.plinthConcrete, right: WORLD_CHROME_COLORS.slabRight },
      { z0: -3, z1: -7, left: EXTERIOR_COLORS.plinthClay, right: EXTERIOR_COLORS.plinthClay },
      { z0: -7, z1: -11, left: EXTERIOR_COLORS.plinthBedrock, right: EXTERIOR_COLORS.plinthBedrock },
    ];

    for (const s of strata) {
      drawScreenPoly(
        ctx,
        [p(frontX, minY, s.z0), p(frontX, maxY, s.z0), p(frontX, maxY, s.z1), p(frontX, minY, s.z1)],
        s.right,
        WORLD_CHROME_COLORS.outline,
      );
      drawScreenPoly(
        ctx,
        [p(minX, frontY, s.z0), p(maxX, frontY, s.z0), p(maxX, frontY, s.z1), p(minX, frontY, s.z1)],
        s.left,
        WORLD_CHROME_COLORS.outline,
      );
    }
  }

  private drawCutawayRoomWalls(
    ctx: CanvasRenderingContext2D,
    gym: GymSpec,
    cam: VoxelCameraState,
    viewW: number,
    viewH: number,
    yaw: number,
  ) {
    const theme = gym.theme ?? DEFAULT_GYM_THEME;
    const wallColors = WALL_STYLE_THEMES[theme.wallStyle];
    const lightColors = LIGHTING_MOOD_THEMES[theme.lighting];
    const accentColor = GYM_ACCENT_COLORS[theme.accent];

    const W = gym.grid.width * TILE_VOXELS;
    const H = gym.grid.height * TILE_VOXELS;
    const wallZ = 28;

    const backX = Math.sin(yaw) >= 0 ? 0 : W;
    const backY = Math.cos(yaw) >= 0 ? 0 : H;

    const p = (wx: number, wy: number, wz: number) =>
      worldToScreen(wx, wy, wz, cam, viewW, viewH, yaw);

    // Back X-wall
    drawScreenPoly(
      ctx,
      [p(backX, 0, wallZ), p(backX, H, wallZ), p(backX, H, 0), p(backX, 0, 0)],
      wallColors.wallLeft,
      WORLD_CHROME_COLORS.outline,
    );

    // Back Y-wall
    drawScreenPoly(
      ctx,
      [p(0, backY, wallZ), p(W, backY, wallZ), p(W, backY, 0), p(0, backY, 0)],
      wallColors.wallRight,
      WORLD_CHROME_COLORS.outline,
    );

    // Wall material texture lines
    if (wallColors.pattern === 'brick' || wallColors.pattern === 'tile') {
      ctx.save();
      ctx.strokeStyle = wallColors.seamColor;
      ctx.lineWidth = 1;
      for (let z = 6; z < wallZ; z += 5) {
        const a1 = p(backX, 0, z);
        const a2 = p(backX, H, z);
        ctx.beginPath();
        ctx.moveTo(a1.sx, a1.sy);
        ctx.lineTo(a2.sx, a2.sy);
        ctx.stroke();

        const b1 = p(0, backY, z);
        const b2 = p(W, backY, z);
        ctx.beginPath();
        ctx.moveTo(b1.sx, b1.sy);
        ctx.lineTo(b2.sx, b2.sy);
        ctx.stroke();
      }
      ctx.restore();
    } else if (wallColors.pattern === 'slats') {
      ctx.save();
      ctx.strokeStyle = wallColors.seamColor;
      ctx.lineWidth = 1;
      for (let y = 12; y < H; y += 12) {
        const a1 = p(backX, y, 4);
        const a2 = p(backX, y, wallZ);
        ctx.beginPath();
        ctx.moveTo(a1.sx, a1.sy);
        ctx.lineTo(a2.sx, a2.sy);
        ctx.stroke();
      }
      for (let x = 12; x < W; x += 12) {
        const b1 = p(x, backY, 4);
        const b2 = p(x, backY, wallZ);
        ctx.beginPath();
        ctx.moveTo(b1.sx, b1.sy);
        ctx.lineTo(b2.sx, b2.sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Accent racing stripe along top trim
    drawScreenPoly(
      ctx,
      [p(backX, 0, wallZ), p(backX, H, wallZ), p(backX, H, wallZ - 2), p(backX, 0, wallZ - 2)],
      accentColor,
      WORLD_CHROME_COLORS.outline,
    );
    drawScreenPoly(
      ctx,
      [p(0, backY, wallZ), p(W, backY, wallZ), p(W, backY, wallZ - 2), p(0, backY, wallZ - 2)],
      accentColor,
      WORLD_CHROME_COLORS.outline,
    );

    // Baseboards
    drawScreenPoly(
      ctx,
      [p(backX, 0, 3.5), p(backX, H, 3.5), p(backX, H, 0), p(backX, 0, 0)],
      wallColors.baseboard,
      WORLD_CHROME_COLORS.outline,
    );
    drawScreenPoly(
      ctx,
      [p(0, backY, 3.5), p(W, backY, 3.5), p(W, backY, 0), p(0, backY, 0)],
      wallColors.baseboard,
      WORLD_CHROME_COLORS.outline,
    );

    // Window on back X-wall
    const winY0 = H * 0.24;
    const winY1 = H * 0.64;
    drawScreenPoly(
      ctx,
      [p(backX, winY0, 22), p(backX, winY1, 22), p(backX, winY1, 9), p(backX, winY0, 9)],
      WORLD_CHROME_COLORS.windowFrame,
      WORLD_CHROME_COLORS.outline,
    );
    drawScreenPoly(
      ctx,
      [
        p(backX, winY0 + 3, 20.5),
        p(backX, winY1 - 3, 20.5),
        p(backX, winY1 - 3, 10.5),
        p(backX, winY0 + 3, 10.5),
      ],
      lightColors.windowSky,
      WORLD_CHROME_COLORS.outline,
    );

    // Branded gym banner / neon sign on back Y-wall
    const posX0 = W * 0.3;
    const posX1 = W * 0.66;
    drawScreenPoly(
      ctx,
      [p(posX0, backY, 21), p(posX1, backY, 21), p(posX1, backY, 11), p(posX0, backY, 11)],
      WORLD_CHROME_COLORS.posterBg,
      WORLD_CHROME_COLORS.outline,
    );
    drawScreenPoly(
      ctx,
      [
        p(posX0 + 4, backY, 18),
        p(posX1 - 4, backY, 18),
        p(posX1 - 4, backY, 14),
        p(posX0 + 4, backY, 14),
      ],
      accentColor,
    );

    // Subtle glowing wall LED gym clock on back Y-wall
    const clkX0 = W * 0.74;
    const clkX1 = W * 0.88;
    drawScreenPoly(
      ctx,
      [p(clkX0, backY, 20), p(clkX1, backY, 20), p(clkX1, backY, 14), p(clkX0, backY, 14)],
      WORLD_CHROME_COLORS.posterBg,
      WORLD_CHROME_COLORS.outline,
    );
    drawScreenPoly(
      ctx,
      [p(clkX0 + 2, backY, 18), p(clkX1 - 2, backY, 18), p(clkX1 - 2, backY, 16), p(clkX0 + 2, backY, 16)],
      EXTERIOR_COLORS.neonGlow,
    );
  }

  public render(params: GymVoxelRenderParams): void {
    const {
      ctx,
      viewW,
      viewH,
      gym,
      projection,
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
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 1. Atmospheric sky/backdrop gradient
    const bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, lightColors.backdropTop);
    bg.addColorStop(1, lightColors.backdropBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    // 2. Chunky stratified diorama plinth under the whole neighborhood plot
    this.drawNeighborhoodPlinth(ctx, gym, cam, viewW, viewH, yaw, hasSurroundings);

    // 3. Exterior neighborhood ground plane (car park, garden, city street, or industrial yard)
    if (hasSurroundings) {
      const plotCanvas = this.ensureExteriorPlotCanvas(gym, surroundings);
      const padVoxels = PLOT_MARGIN_TILES * TILE_VOXELS;
      const plotOrigin = worldToScreen(-padVoxels, -padVoxels, -0.4, cam, viewW, viewH, yaw);
      ctx.save();
      ctx.setTransform(
        cosZ,
        sinZ * cam.squash,
        -sinZ,
        cosZ * cam.squash,
        plotOrigin.sx,
        plotOrigin.sy,
      );
      ctx.drawImage(plotCanvas, 0, 0);
      ctx.restore();
    }

    // 4. Exterior props behind the gym back walls (split by depth relative to room center!)
    const exteriorProps = buildExteriorProps(gym, surroundings);

    // 5. Cut-away gym building back walls
    this.drawCutawayRoomWalls(ctx, gym, cam, viewW, viewH, yaw);

    // 6. Baked interior gym voxel floor (raised slightly above exterior sidewalk)
    const floorCanvas = this.ensureFloorCanvas(gym);
    const origin0 = worldToScreen(0, 0, 0, cam, viewW, viewH, yaw);
    ctx.save();
    ctx.setTransform(cosZ, sinZ * cam.squash, -sinZ, cosZ * cam.squash, origin0.sx, origin0.sy);
    ctx.drawImage(floorCanvas, 0, 0);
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
          const boost =
            livePulseEnabled || heatmapMetric === 'recency' ? 0.1 * Math.sin(pulsePhase) : 0;
          drawTileOverlay(
            gx,
            gy,
            heatColorForIntensity(intensity, heatmapMetric),
            Math.min(0.75, 0.2 + intensity * 0.48 + boost),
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
      castsLightPool?: boolean;
    }

    const items: StackRenderItem[] = [];

    for (const prop of exteriorProps) {
      const wx = (prop.tx + 0.5) * TILE_VOXELS;
      const wy = (prop.ty + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, -0.3, cam, viewW, viewH, yaw);
      items.push({
        stack: getExteriorPropStack(prop.kind),
        localYaw: prop.rotation,
        depth: proj.depth,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 1,
        selected: false,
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
        stack: getStationVoxelStack(station.kind, station.variant ?? 'standard'),
        localYaw: station.rotation * (Math.PI * 0.5),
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
        stack: getStationVoxelStack(ghostStation.kind, ghostStation.variant ?? 'standard'),
        localYaw: ghostStation.rotation * (Math.PI * 0.5),
        depth: proj.depth + 0.5,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 0.55,
        selected: false,
      });
    }

    const animToggle = (Math.floor(timeMs / 190) % 2) as 0 | 1;

    for (const npc of ambientNpcs) {
      const wx = (npc.x + 0.5) * TILE_VOXELS;
      const wy = (npc.y + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, 0, cam, viewW, viewH, yaw);
      items.push({
        stack: getAvatarVoxelStack(npc.appearance, npc.mode, animToggle),
        localYaw: npc.facingLeft ? Math.PI * 0.5 : 0,
        depth: proj.depth + 1.5,
        sx: proj.sx,
        sy: proj.sy,
        alpha: 1,
        selected: false,
        speechBubble: npc.bubble,
      });
    }

    if (avatarState) {
      const wx = (avatarState.x + 0.5) * TILE_VOXELS;
      const wy = (avatarState.y + 0.5) * TILE_VOXELS;
      const proj = worldToScreen(wx, wy, 0, cam, viewW, viewH, yaw);
      const avatarMode = avatarState.mode === 'train' ? 'train' : 'walk';
      items.push({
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

    // 9. Cast ground shadow pass
    ctx.save();
    ctx.globalAlpha = lightColors.shadowAlpha;
    for (const item of items) {
      if (item.alpha < 1) continue;
      const entry = this.getOrBakeYawEntry(
        item.stack,
        yaw + item.localYaw,
        cam.squash,
        cam.sliceSpread,
        cam.zoom,
      );
      ctx.drawImage(
        entry.shadowCanvas,
        Math.round(item.sx - entry.offsetX),
        Math.round(item.sy - entry.offsetY),
      );
    }
    ctx.restore();

    // 10. Warm volumetric ground light pools under streetlamps & neon signs in Golden/Night moods
    if (theme.lighting === 'night' || theme.lighting === 'golden') {
      const poolStrength = theme.lighting === 'night' ? 0.28 : 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const item of items) {
        if (!item.castsLightPool) continue;
        const rad = 36 * (cam.zoom / 1.8);
        const grad = ctx.createRadialGradient(item.sx, item.sy, 2, item.sx, item.sy, rad);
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

    // 11. Voxel-stack diffuse pass
    for (const item of items) {
      if (item.pulseColor) {
        const ring = (pulsePhase % (Math.PI * 2)) / (Math.PI * 2);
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

      const entry = this.getOrBakeYawEntry(
        item.stack,
        yaw + item.localYaw,
        cam.squash,
        cam.sliceSpread,
        cam.zoom,
      );
      ctx.save();
      ctx.globalAlpha = item.alpha;
      ctx.drawImage(
        entry.canvas,
        Math.round(item.sx - entry.offsetX),
        Math.round(item.sy - entry.offsetY),
      );
      ctx.restore();
    }

    // 12. Atmospheric lighting mood wash
    if (lightColors.overlayAlpha > 0) {
      ctx.save();
      ctx.fillStyle = lightColors.overlayColor;
      ctx.globalAlpha = lightColors.overlayAlpha;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }

    // 13. Emissive glow pass (streetlamps, car headlights/taillights, vending machine, gym screens)
    for (const item of items) {
      const entry = this.getOrBakeYawEntry(
        item.stack,
        yaw + item.localYaw,
        cam.squash,
        cam.sliceSpread,
        cam.zoom,
      );
      if (!entry.emissiveCanvas) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = lightColors.emissiveBoost * item.alpha;
      ctx.drawImage(
        entry.emissiveCanvas,
        Math.round(item.sx - entry.offsetX),
        Math.round(item.sy - entry.offsetY),
      );
      ctx.restore();
    }

    // 14. Sims floating Plumbob + speech bubbles & station tags
    for (const item of items) {
      const headTopY = item.sy - 24 * cam.zoom * cam.sliceSpread;

      if (item.showPlumbob) {
        drawSimsPlumbob(ctx, item.sx, headTopY - 12, plumbobMood, timeMs);
      }

      const bubbleText = item.speechBubble ?? (item.selected ? item.label : null);
      if (!bubbleText) continue;
      const clean = bubbleText.length > 34 ? `${bubbleText.slice(0, 33)}…` : bubbleText;
      ctx.save();
      ctx.font = 'bold 11px monospace';
      const tw = Math.ceil(ctx.measureText(clean).width);
      const bw = tw + 12;
      const bh = 18;
      const bx = Math.round(item.sx - bw / 2);
      const by = Math.round(headTopY - (item.showPlumbob ? 44 : 18));
      ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = WORLD_CHROME_COLORS.outline;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
      ctx.fillStyle = WORLD_CHROME_COLORS.outline;
      ctx.fillRect(Math.round(item.sx) - 2, by + bh, 4, 3);
      ctx.fillStyle = WORLD_CHROME_COLORS.bubbleText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean, Math.round(item.sx), by + bh / 2);
      ctx.restore();
    }

    ctx.restore();
  }
}
