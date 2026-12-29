import {
  getStationIntensity,
  type GymHevyProjection,
  type HeatmapMetric,
} from '@/lib/gym/mapper';
import { METERS_PER_TILE, type GridPoint } from '@/lib/gym/pathfinding';
import { sampleReplayAt, type WorkoutReplay } from '@/lib/gym/replay';
import {
  DEFAULT_GYM_THEME,
  getLevelById,
  type FloorKind,
  type GymDoor,
  type GymLevel,
  type GymLevelConnector,
  type GymSpec,
  type GymStation,
  type GymWallSegment,
  type SurroundingStyle,
} from '@/lib/gym/schema';
import {
  drawBikeRack,
  drawElevatorConnector,
  drawPoolWaterRegion,
  drawStairConnector,
  drawStationSymbol,
  drawTopDownCar,
  drawTopDownTree,
} from './symbols';
import {
  CONGESTION_BAND_COLORS,
  TOPDOWN_PALETTES,
  getMuscleTerritoryStyle,
  mulberry32,
  sampleFlowRibbonColors,
  sampleSolarDistanceRgba,
  withAlpha,
  type CongestionBand,
  type TopDownPalette,
  type TopDownTheme,
} from './topdownPalette';

export type { TopDownTheme } from './topdownPalette';

export interface TracingUnderlayConfig {
  image: HTMLImageElement | null;
  opacity: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  calibrationPoints?: Array<{ x: number; y: number }>;
  calibrationMeters?: number;
}

export interface SupersetArc {
  fromStationId: string;
  toStationId: string;
  supersetId: number;
  crossFloor: boolean;
  walkMeters: number;
}

export type StationCongestionOverlay = Record<
  string,
  {
    occupancyProbability: number;
    band: CongestionBand;
  }
>;

export interface DesirePathFlowRibbon {
  fromStationId: string;
  toStationId: string;
  occurrences: number;
  crossFloor?: boolean;
}

export type MuscleTerritoryOverlay = Record<
  string,
  {
    muscleGroup: string;
    sets: number;
  }
>;

export interface TopDownRenderParams {
  gym: GymSpec;
  levelId: string;
  allFloors?: boolean;
  theme: TopDownTheme;
  greyscale?: boolean;
  projection?: GymHevyProjection | null;
  heatmapMetric?: HeatmapMetric;
  showHeatmap?: boolean;
  replay?: WorkoutReplay | null;
  replayProgress?: number;
  selectedStationId?: string | null;
  hoveredTile?: { x: number; y: number; levelId: string } | null;
  routinePathStationIds?: readonly string[];
  supersetArcs?: readonly SupersetArc[];
  congestion?: StationCongestionOverlay | null;
  flowRibbons?: readonly DesirePathFlowRibbon[];
  muscleTerritories?: MuscleTerritoryOverlay | null;
  showMuscleTerritories?: boolean;
  underlay?: TracingUnderlayConfig | null;
  zoom?: number;
  panX?: number;
  panY?: number;
  timeSec?: number;
  reducedMotion?: boolean;
}

export interface SingleLevelTransform {
  scale: number;
  tilePx: number;
  originX: number;
  originY: number;
  sheetX: number;
  sheetY: number;
  sheetW: number;
  sheetH: number;
  gridW: number;
  gridH: number;
  levelId: string;
}

export interface AllFloorsPanelLayout {
  levelId: string;
  code: string;
  name: string;
  elevation: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  transform: SingleLevelTransform;
}

export interface AllFloorsLayout {
  sheetX: number;
  sheetY: number;
  sheetW: number;
  sheetH: number;
  columns: number;
  rows: number;
  panels: AllFloorsPanelLayout[];
}

export interface ComputeSingleLevelTransformParams {
  width: number;
  height: number;
  gridWidth: number;
  gridHeight: number;
  levelId?: string;
  hasSiteApron?: boolean;
  zoom?: number;
  panX?: number;
  panY?: number;
}

export interface ComputeAllFloorsLayoutParams {
  width: number;
  height: number;
  levels: readonly GymLevel[];
  zoom?: number;
  panX?: number;
  panY?: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// Unified directional sunlight: the sun is placed to the north-west so every
// architectural cast shadow falls toward the south-east at a fixed 35° angle
// east of due south. Building, walls, stations, vehicles and trees all share
// this single vector for one coherent tactile light source.
const CAST_SHADOW_AZIMUTH_DEG = 35;

function castShadowUnit(): { x: number; y: number } {
  const rad = (CAST_SHADOW_AZIMUTH_DEG * Math.PI) / 180;
  // Screen space: +x = east (right), +y = south (down).
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

function drawRectCastShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  castLen: number,
  palette: TopDownPalette,
): void {
  const { x: ux, y: uy } = castShadowUnit();
  const ox = ux * castLen;
  const oy = uy * castLen;
  const startX = x + w;
  const startY = y + h;
  const grad = ctx.createLinearGradient(startX, startY, startX + ox, startY + oy);
  grad.addColorStop(0, withAlpha(palette.castShadow, 0.2));
  grad.addColorStop(0.55, withAlpha(palette.castShadow, 0.12));
  grad.addColorStop(1, withAlpha(palette.castShadow, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(x + ox, y + oy, w, h);
}

function drawBlobCastShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  castLen: number,
  peakAlpha: number,
  palette: TopDownPalette,
): void {
  const { x: ux, y: uy } = castShadowUnit();
  const ox = ux * castLen;
  const oy = uy * castLen;
  const grad = ctx.createRadialGradient(cx + ox, cy + oy, radius * 0.05, cx + ox, cy + oy, radius);
  grad.addColorStop(0, withAlpha(palette.castShadow, peakAlpha));
  grad.addColorStop(0.6, withAlpha(palette.castShadow, peakAlpha * 0.55));
  grad.addColorStop(1, withAlpha(palette.castShadow, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx + ox, cy + oy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawVehicleAt(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lengthPx: number,
  angleRad: number,
  bodyColorIndex: number,
  palette: TopDownPalette,
): void {
  drawBlobCastShadow(ctx, cx, cy, lengthPx * 0.58, lengthPx * 0.3, 0.17, palette);
  drawTopDownCar(ctx, cx, cy, lengthPx, angleRad, bodyColorIndex, palette);
}

function drawTreeAt(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusPx: number,
  seed: number,
  palette: TopDownPalette,
): void {
  drawBlobCastShadow(ctx, cx, cy, radiusPx * 1.02, radiusPx * 0.85, 0.18, palette);
  drawTopDownTree(ctx, cx, cy, radiusPx, seed, palette);
}

// ---------------------------------------------------------------------------
// Deterministic cached micro-surface material textures (Experiment Lane B).
//
// Each offscreen pattern canvas is built once per theme/kind with a fixed
// mulberry32 seed and reused across frames — zero `Math.random()`, so the
// rendered pixels stay byte-identical across passes and machines.
// ---------------------------------------------------------------------------

const GRID_PATTERN_SIZE = 32;
const AGGREGATE_PATTERN_SIZE = 48;

type GridPatternKind = 'concrete' | 'wood' | 'rubber' | 'turf';
type AggregatePatternKind = 'asphalt';

const gridPatternCache = new Map<string, HTMLCanvasElement>();
const aggregatePatternCache = new Map<string, HTMLCanvasElement>();

function makePatternSurface(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable for material pattern');
  return { canvas, ctx };
}

function buildGridPattern(theme: TopDownTheme, kind: GridPatternKind): HTMLCanvasElement {
  const key = `${theme}:${kind}`;
  const cached = gridPatternCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makePatternSurface(GRID_PATTERN_SIZE);
  const p = TOPDOWN_PALETTES[theme];
  const n = GRID_PATTERN_SIZE;
  ctx.clearRect(0, 0, n, n);

  if (kind === 'concrete') {
    const rnd = mulberry32(0x50c1ae);
    for (let i = 0; i < 72; i++) {
      const x = rnd() * n;
      const y = rnd() * n;
      const d = 0.5 + rnd() * 1.5;
      ctx.fillStyle = rnd() < 0.5 ? p.concreteGrainA : p.concreteGrainB;
      ctx.beginPath();
      ctx.arc(x, y, d, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'wood') {
    const rnd = mulberry32(0x0a6b3e);
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 5; i++) {
      const baseY = ((i + 0.5) * n) / 5;
      ctx.strokeStyle = i % 2 === 0 ? p.woodGrain : p.woodGrainDark;
      ctx.beginPath();
      for (let x = 0; x <= n; x += 4) {
        const yy = baseY + Math.sin(x * 0.42 + rnd() * 6.28) * 0.8;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    const jx = 3 + rnd() * (n - 6);
    ctx.strokeStyle = p.woodEndJoint;
    ctx.beginPath();
    ctx.moveTo(jx, 0.5);
    ctx.lineTo(jx, n - 0.5);
    ctx.stroke();
    ctx.fillStyle = p.woodGrainDark;
    ctx.beginPath();
    ctx.arc(n * 0.72, n * 0.42, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'rubber') {
    const rnd = mulberry32(0xbb01);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * n;
      const y = rnd() * n;
      const w = 1.1 + rnd() * 2.1;
      ctx.fillStyle = p.rubberBrush;
      ctx.fillRect(x, y, w, 0.7);
    }
  } else {
    const rnd = mulberry32(0x7d9e);
    for (let i = 0; i < 130; i++) {
      const x = rnd() * n;
      const y = rnd() * n;
      ctx.fillStyle = rnd() < 0.55 ? p.turfMowLight : p.turfMowDark;
      ctx.fillRect(x, y, 0.8, 1.2 + rnd() * 1.4);
    }
  }

  gridPatternCache.set(key, canvas);
  return canvas;
}

function buildAggregatePattern(theme: TopDownTheme, kind: AggregatePatternKind): HTMLCanvasElement {
  const key = `${theme}:${kind}`;
  const cached = aggregatePatternCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makePatternSurface(AGGREGATE_PATTERN_SIZE);
  const p = TOPDOWN_PALETTES[theme];
  const n = AGGREGATE_PATTERN_SIZE;
  ctx.clearRect(0, 0, n, n);

  const rnd = mulberry32(0xa5fa);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const d = 0.5 + rnd() * 1.2;
    ctx.fillStyle = rnd() < 0.62 ? p.asphaltAggregateA : p.asphaltAggregateB;
    ctx.fillRect(x, y, d, d);
  }

  aggregatePatternCache.set(key, canvas);
  return canvas;
}

function makeGridPattern(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  cellPx: number,
  originX: number,
  originY: number,
): CanvasPattern | null {
  const pattern = ctx.createPattern(canvas, 'repeat');
  if (!pattern) return null;
  const scale = cellPx / canvas.width;
  pattern.setTransform({ a: scale, b: 0, c: 0, d: scale, e: originX, f: originY });
  return pattern;
}

function fillFixedPattern(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const pattern = ctx.createPattern(canvas, 'repeat');
  if (!pattern) return;
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
}

export function computeSingleLevelTransform(
  params: ComputeSingleLevelTransformParams,
): SingleLevelTransform {
  const width = Math.max(120, params.width);
  const height = Math.max(120, params.height);
  const gridW = Math.max(1, params.gridWidth);
  const gridH = Math.max(1, params.gridHeight);
  const zoom = clamp(params.zoom ?? 1, 0.35, 5);
  const panX = params.panX ?? 0;
  const panY = params.panY ?? 0;
  const hasSiteApron = params.hasSiteApron ?? true;

  const deskPadX = Math.max(16, width * 0.045);
  const deskPadY = Math.max(14, height * 0.045);
  const baseSheetW = Math.max(80, width - deskPadX * 2);
  const baseSheetH = Math.max(80, height - deskPadY * 2);

  const sheetW = baseSheetW * zoom;
  const sheetH = baseSheetH * zoom;
  const sheetX = (width - sheetW) * 0.5 + panX;
  const sheetY = (height - sheetH) * 0.5 + panY;

  const frameInset = Math.max(10, Math.min(sheetW, sheetH) * 0.032);
  const footerReserve = Math.max(18, Math.min(sheetH * 0.07, 34 * zoom));
  const usableW = Math.max(40, sheetW - frameInset * 2);
  const usableH = Math.max(40, sheetH - frameInset * 2 - footerReserve);

  const apronTilesX = hasSiteApron ? 1.8 : 0.7;
  const apronTilesY = hasSiteApron ? 1.55 : 0.65;
  const totalTilesX = gridW + apronTilesX * 2;
  const totalTilesY = gridH + apronTilesY * 2;

  const tilePx = Math.max(4, Math.min(usableW / totalTilesX, usableH / totalTilesY));
  const buildingW = gridW * tilePx;
  const buildingH = gridH * tilePx;

  const originX = sheetX + frameInset + (usableW - buildingW) * 0.5;
  const originY = sheetY + frameInset + (usableH - buildingH) * 0.5;

  return {
    scale: zoom,
    tilePx,
    originX,
    originY,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    gridW,
    gridH,
    levelId: params.levelId ?? 'gf',
  };
}

export function screenToGridTile(
  screenX: number,
  screenY: number,
  transform: SingleLevelTransform,
): { x: number; y: number; levelId: string } | null {
  if (transform.tilePx <= 0) return null;
  const gx = Math.floor((screenX - transform.originX) / transform.tilePx);
  const gy = Math.floor((screenY - transform.originY) / transform.tilePx);
  if (gx < 0 || gy < 0 || gx >= transform.gridW || gy >= transform.gridH) {
    return null;
  }
  return { x: gx, y: gy, levelId: transform.levelId };
}

export function computeAllFloorsLayout(params: ComputeAllFloorsLayoutParams): AllFloorsLayout {
  const width = Math.max(160, params.width);
  const height = Math.max(140, params.height);
  const levels = params.levels;
  const count = levels.length;
  const zoom = clamp(params.zoom ?? 1, 0.35, 5);
  const panX = params.panX ?? 0;
  const panY = params.panY ?? 0;

  let columns = 1;
  if (count === 2) {
    columns = width >= 540 ? 2 : 1;
  } else if (count === 3) {
    columns = width >= 800 ? 3 : width >= 480 ? 2 : 1;
  } else if (count >= 4) {
    columns = width >= 880 ? 3 : width >= 520 ? 2 : 1;
  }
  const rows = Math.max(1, Math.ceil(Math.max(1, count) / columns));

  const deskPadX = Math.max(14, width * 0.036);
  const deskPadY = Math.max(14, height * 0.04);
  const sheetW = Math.max(100, (width - deskPadX * 2) * zoom);
  const sheetH = Math.max(100, (height - deskPadY * 2) * zoom);
  const sheetX = (width - sheetW) * 0.5 + panX;
  const sheetY = (height - sheetH) * 0.5 + panY;

  const frameInset = Math.max(10, Math.min(sheetW, sheetH) * 0.028);
  const headerH = Math.max(22, Math.min(34, sheetH * 0.06));
  const footerH = Math.max(18, Math.min(28, sheetH * 0.05));
  const gutter = Math.max(8, Math.min(18, sheetW * 0.016));

  const innerX = sheetX + frameInset;
  const innerY = sheetY + frameInset + headerH;
  const innerW = Math.max(60, sheetW - frameInset * 2);
  const innerH = Math.max(60, sheetH - frameInset * 2 - headerH - footerH);

  const cellW = (innerW - gutter * (columns - 1)) / columns;
  const cellH = (innerH - gutter * (rows - 1)) / rows;
  const panelHeaderH = Math.max(18, Math.min(26, cellH * 0.12));

  const panels: AllFloorsPanelLayout[] = levels.map((level, idx) => {
    const col = idx % columns;
    const row = Math.floor(idx / columns);
    const panelX = innerX + col * (cellW + gutter);
    const panelY = innerY + row * (cellH + gutter);

    const drawPad = Math.max(8, Math.min(cellW, cellH) * 0.045);
    const usableW = Math.max(30, cellW - drawPad * 2);
    const usableH = Math.max(30, cellH - panelHeaderH - drawPad * 2);

    const apronTiles = level.elevation === 0 ? 0.55 : 0.35;
    const tilePx = Math.max(
      4,
      Math.min(
        usableW / (level.grid.width + apronTiles * 2),
        usableH / (level.grid.height + apronTiles * 2),
      ),
    );
    const buildingW = level.grid.width * tilePx;
    const buildingH = level.grid.height * tilePx;
    const originX = panelX + drawPad + (usableW - buildingW) * 0.5;
    const originY = panelY + panelHeaderH + drawPad + (usableH - buildingH) * 0.5;

    return {
      levelId: level.id,
      code: level.code,
      name: level.name,
      elevation: level.elevation,
      panelX,
      panelY,
      panelW: cellW,
      panelH: cellH,
      transform: {
        scale: zoom,
        tilePx,
        originX,
        originY,
        sheetX: panelX,
        sheetY: panelY,
        sheetW: cellW,
        sheetH: cellH,
        gridW: level.grid.width,
        gridH: level.grid.height,
        levelId: level.id,
      },
    };
  });

  return {
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    columns,
    rows,
    panels,
  };
}

export function hitTestAllFloorsPanel(
  screenX: number,
  screenY: number,
  layout: AllFloorsLayout,
): AllFloorsPanelLayout | null {
  for (const panel of layout.panels) {
    if (
      screenX >= panel.panelX &&
      screenX <= panel.panelX + panel.panelW &&
      screenY >= panel.panelY &&
      screenY <= panel.panelY + panel.panelH
    ) {
      return panel;
    }
  }
  return null;
}

export function screenToAllFloorsTile(
  screenX: number,
  screenY: number,
  layout: AllFloorsLayout,
): { x: number; y: number; levelId: string } | null {
  for (const panel of layout.panels) {
    const hit = screenToGridTile(screenX, screenY, panel.transform);
    if (hit) return hit;
  }
  return null;
}

function drawDraftingDesk(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  palette: TopDownPalette,
): void {
  ctx.fillStyle = palette.deskBg;
  ctx.fillRect(0, 0, viewW, viewH);

  // Subtle architectural cutting-mat grid
  const step = 28;
  ctx.strokeStyle = palette.deskGrid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < viewW; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, viewH);
  }
  for (let y = 0; y < viewH; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(viewW, y + 0.5);
  }
  ctx.stroke();

  // Ambient soft vignette around drafting table perimeter
  const vig = ctx.createRadialGradient(
    viewW * 0.5,
    viewH * 0.5,
    Math.min(viewW, viewH) * 0.32,
    viewW * 0.5,
    viewH * 0.5,
    Math.max(viewW, viewH) * 0.72,
  );
  vig.addColorStop(0, withAlpha(palette.deskBg, 0));
  vig.addColorStop(1, palette.deskVignette);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewW, viewH);
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const ellipsisW = ctx.measureText(ellipsis).width;
  if (ellipsisW >= maxWidth) return '';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = text.slice(0, mid).trimEnd() + ellipsis;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + ellipsis : '';
}

function drawPresentationSheet(
  ctx: CanvasRenderingContext2D,
  sheetX: number,
  sheetY: number,
  sheetW: number,
  sheetH: number,
  palette: TopDownPalette,
  meta: {
    title: string;
    subtitle: string;
    tilePx: number;
  },
): void {
  // Paper shadow onto dark drafting desk
  ctx.fillStyle = palette.sheetShadow;
  ctx.fillRect(sheetX + 6, sheetY + 8, sheetW, sheetH);

  // Presentation sheet surface
  ctx.fillStyle = palette.sheetBg;
  ctx.fillRect(sheetX, sheetY, sheetW, sheetH);

  // Blueprint subtle coordinate grid on dark paper
  if (palette.theme === 'blueprint') {
    const gStep = Math.max(14, meta.tilePx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(sheetX, sheetY, sheetW, sheetH);
    ctx.clip();
    ctx.strokeStyle = palette.sheetFrameSubtle;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let gx = sheetX; gx < sheetX + sheetW; gx += gStep) {
      ctx.moveTo(gx, sheetY);
      ctx.lineTo(gx, sheetY + sheetH);
    }
    for (let gy = sheetY; gy < sheetY + sheetH; gy += gStep) {
      ctx.moveTo(sheetX, gy);
      ctx.lineTo(sheetX + sheetW, gy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Outer double architectural hairline frame
  const inset = Math.max(7, Math.min(sheetW, sheetH) * 0.018);
  ctx.strokeStyle = palette.sheetFrame;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(sheetX + inset, sheetY + inset, sheetW - inset * 2, sheetH - inset * 2);

  ctx.strokeStyle = palette.sheetFrameSubtle;
  ctx.lineWidth = 0.7;
  ctx.strokeRect(
    sheetX + inset + 3,
    sheetY + inset + 3,
    sheetW - (inset + 3) * 2,
    sheetH - (inset + 3) * 2,
  );

  // Center registration / crop ticks on all 4 margins (matches Nano Banana reference)
  const tick = Math.max(5, inset * 0.7);
  const midX = sheetX + sheetW * 0.5;
  const midY = sheetY + sheetH * 0.5;
  ctx.strokeStyle = palette.sheetFrame;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(midX, sheetY + 2);
  ctx.lineTo(midX, sheetY + inset + tick * 0.4);
  ctx.moveTo(midX, sheetY + sheetH - 2);
  ctx.lineTo(midX, sheetY + sheetH - inset - tick * 0.4);
  ctx.moveTo(sheetX + 2, midY);
  ctx.lineTo(sheetX + inset + tick * 0.4, midY);
  ctx.moveTo(sheetX + sheetW - 2, midY);
  ctx.lineTo(sheetX + sheetW - inset - tick * 0.4, midY);
  ctx.stroke();

  // Compute bottom-right calibrated architectural scale bar geometry first so title block never collides
  const footerY = sheetY + sheetH - inset - 8;
  const titleSize = Math.max(8, Math.min(11, sheetW * 0.013));
  const subSize = Math.max(7, titleSize - 1.5);
  const tenMetersPx = clamp((10 / METERS_PER_TILE) * meta.tilePx, 48, Math.max(60, sheetW * 0.24));
  const barRight = sheetX + sheetW - inset - 34;
  const barLeft = barRight - tenMetersPx;
  const barY = footerY - 3;

  // Bottom-left architectural title + right-aligned city string cleanly left of scale bar (>= 18px gap)
  const leftX = sheetX + inset + 10;
  const rightLimit = barLeft - 18;
  const minGap = 18;
  const titleFont = `700 ${titleSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const subFont = `500 ${subSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const titleUpper = meta.title.toUpperCase();
  const subUpper = meta.subtitle.trim().toUpperCase();
  const availableW = Math.max(0, rightLimit - leftX);

  ctx.textBaseline = 'bottom';

  ctx.font = subFont;
  const subW = subUpper ? ctx.measureText(subUpper).width : 0;

  if (subUpper && availableW >= subW + minGap + 48) {
    const maxTitleW = availableW - subW - minGap;
    ctx.font = titleFont;
    const fittedTitle = truncateCanvasText(ctx, titleUpper, maxTitleW);
    ctx.fillStyle = palette.inkPrimary;
    ctx.textAlign = 'left';
    ctx.fillText(fittedTitle, leftX, footerY);

    ctx.font = subFont;
    ctx.fillStyle = palette.inkMuted;
    ctx.textAlign = 'right';
    ctx.fillText(subUpper, rightLimit, footerY);
  } else if (availableW > 24) {
    ctx.font = titleFont;
    const fittedTitle = truncateCanvasText(ctx, titleUpper, availableW);
    ctx.fillStyle = palette.inkPrimary;
    ctx.textAlign = 'left';
    ctx.fillText(fittedTitle, leftX, footerY);
  }

  ctx.strokeStyle = palette.inkPrimary;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(barLeft, barY);
  ctx.lineTo(barRight, barY);
  ctx.moveTo(barLeft, barY - 4);
  ctx.lineTo(barLeft, barY + 1);
  ctx.moveTo(barLeft + tenMetersPx * 0.5, barY - 4);
  ctx.lineTo(barLeft + tenMetersPx * 0.5, barY + 1);
  ctx.moveTo(barRight, barY - 4);
  ctx.lineTo(barRight, barY + 1);
  ctx.stroke();

  // Alternating filled half-segment on scale bar
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillRect(barLeft, barY - 2.5, tenMetersPx * 0.5, 2.5);

  ctx.font = `600 ${Math.max(7, subSize)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = palette.inkMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', barLeft, barY - 5);
  ctx.fillText('5m', barLeft + tenMetersPx * 0.5, barY - 5);
  ctx.fillText('10m', barRight, barY - 5);

  // Minimal architectural North arrow
  const nx = sheetX + sheetW - inset - 16;
  const ny = barY - 5;
  const nr = 7;
  ctx.strokeStyle = palette.inkPrimary;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(nx, ny, nr, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = palette.inkPrimary;
  ctx.beginPath();
  ctx.moveTo(nx, ny - nr);
  ctx.lineTo(nx + 3, ny + 1);
  ctx.lineTo(nx, ny - 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(nx, ny - nr);
  ctx.lineTo(nx - 3, ny + 1);
  ctx.lineTo(nx, ny - 1.5);
  ctx.closePath();
  ctx.stroke();

  ctx.font = `700 7px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = palette.inkPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('N', nx, ny - nr - 1.5);
}

function drawSiteApron(
  ctx: CanvasRenderingContext2D,
  transform: SingleLevelTransform,
  style: SurroundingStyle,
  palette: TopDownPalette,
): void {
  const { originX, originY, gridW, gridH, tilePx, sheetX, sheetY, sheetW, sheetH } = transform;
  const bw = gridW * tilePx;
  const bh = gridH * tilePx;

  if (style === 'minimal') {
    // Unified 35° SE architectural cast shadow only
    drawRectCastShadow(ctx, originX, originY, bw, bh, tilePx * 0.5, palette);
    return;
  }

  const inset = Math.max(11, Math.min(sheetW, sheetH) * 0.025);
  const clipX = sheetX + inset;
  const clipY = sheetY + inset;
  const clipW = Math.max(20, sheetW - inset * 2);
  const clipH = Math.max(20, sheetH - inset * 2 - Math.max(16, sheetH * 0.055));

  ctx.save();
  ctx.beginPath();
  ctx.rect(clipX, clipY, clipW, clipH);
  ctx.clip();

  const walkMargin = tilePx * 0.62;

  if (style === 'retail_carpark') {
    // Full asphalt lot filling site clip
    ctx.fillStyle = palette.asphalt;
    ctx.fillRect(clipX, clipY, clipW, clipH);

    // Cached asphalt aggregate micro-texture (removes the flat solid wash)
    fillFixedPattern(
      ctx,
      buildAggregatePattern(palette.theme, 'asphalt'),
      clipX,
      clipY,
      clipW,
      clipH,
    );

    // Subtle asphalt texture bands
    ctx.fillStyle = palette.asphaltGrain;
    for (let y = clipY; y < clipY + clipH; y += Math.max(8, tilePx * 0.45)) {
      ctx.fillRect(clipX, y, clipW, 2);
    }

    // Perimeter concrete sidewalk apron around building
    const swX = originX - walkMargin;
    const swY = originY - walkMargin;
    const swW = bw + walkMargin * 2;
    const swH = bh + walkMargin * 2;
    ctx.fillStyle = palette.sidewalk;
    ctx.strokeStyle = palette.curb;
    ctx.lineWidth = Math.max(1, tilePx * 0.04);
    ctx.beginPath();
    ctx.roundRect(swX, swY, swW, swH, tilePx * 0.22);
    ctx.fill();
    ctx.stroke();

    // Paving slab joints along sidewalk
    ctx.strokeStyle = palette.sidewalkJoint;
    ctx.lineWidth = 0.7;
    for (let x = originX; x <= originX + bw; x += tilePx) {
      ctx.beginPath();
      ctx.moveTo(x, swY);
      ctx.lineTo(x, originY);
      ctx.moveTo(x, originY + bh);
      ctx.lineTo(x, swY + swH);
      ctx.stroke();
    }
    for (let y = originY; y <= originY + bh; y += tilePx) {
      ctx.beginPath();
      ctx.moveTo(swX, y);
      ctx.lineTo(originX, y);
      ctx.moveTo(originX + bw, y);
      ctx.lineTo(swX + swW, y);
      ctx.stroke();
    }

    // Angled parking stalls along top (north) & bottom (south) edges
    const stallW = tilePx * 0.92;
    const stallD = tilePx * 1.15;
    const skew = tilePx * 0.36;
    ctx.strokeStyle = palette.asphaltLine;
    ctx.lineWidth = Math.max(1, tilePx * 0.04);

    // North row stalls
    const northY = swY - tilePx * 0.08;
    const northStart = originX + tilePx * 1.2;
    const northEnd = originX + bw - tilePx * 0.8;
    let stallIdx = 0;
    for (let sx = northStart; sx < northEnd; sx += stallW) {
      ctx.beginPath();
      ctx.moveTo(sx, northY);
      ctx.lineTo(sx - skew, northY - stallD);
      ctx.stroke();
      // Park realistic top-down sedans in selected bays
      if (stallIdx % 3 === 1 && sx + stallW < northEnd) {
        drawVehicleAt(
          ctx,
          sx + stallW * 0.5 - skew * 0.5,
          northY - stallD * 0.52,
          tilePx * 1.15,
          Math.PI * 0.5 + 0.3,
          stallIdx,
          palette,
        );
      }
      stallIdx++;
    }

    // South row stalls + hatched accessible no-parking chevron
    const southY = swY + swH + tilePx * 0.08;
    const hatchX = originX + bw * 0.36;
    const hatchW = stallW * 1.1;
    ctx.beginPath();
    for (let h = 0; h <= 4; h++) {
      const f = h / 4;
      ctx.moveTo(hatchX + f * hatchW, southY);
      ctx.lineTo(hatchX + f * hatchW + skew * 0.7, southY + stallD * 0.75);
    }
    ctx.stroke();

    stallIdx = 2;
    for (let sx = hatchX + hatchW + stallW * 0.3; sx < originX + bw - tilePx * 0.5; sx += stallW) {
      ctx.beginPath();
      ctx.moveTo(sx, southY);
      ctx.lineTo(sx + skew, southY + stallD);
      ctx.stroke();
      if (stallIdx % 2 === 0 && sx + stallW < originX + bw - tilePx * 0.3) {
        drawVehicleAt(
          ctx,
          sx + stallW * 0.5 + skew * 0.45,
          southY + stallD * 0.52,
          tilePx * 1.15,
          -Math.PI * 0.5 + 0.28,
          stallIdx + 1,
          palette,
        );
      }
      stallIdx++;
    }

    // Zebra crosswalk stripes on west entry approach
    const cwX = swX - tilePx * 0.85;
    const cwY = originY + bh * 0.52;
    ctx.fillStyle = palette.asphaltCrosswalk;
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(cwX + i * (tilePx * 0.15), cwY - tilePx * 0.4, tilePx * 0.08, tilePx * 0.8);
    }

    // Bike racks near northwest and west entry sidewalks
    drawBikeRack(
      ctx,
      originX + tilePx * 0.6,
      swY + walkMargin * 0.46,
      tilePx * 0.95,
      tilePx * 0.42,
      0,
      4,
      palette,
    );
    drawBikeRack(
      ctx,
      swX + walkMargin * 0.46,
      originY + bh * 0.32,
      tilePx * 0.9,
      tilePx * 0.38,
      Math.PI * 0.5,
      4,
      palette,
    );

    // Corner landscape planting islands with architectural trees + cast shadows
    const treePositions: Array<[number, number, number, number]> = [
      [swX - tilePx * 0.55, swY - tilePx * 0.3, tilePx * 0.62, 1],
      [swX - tilePx * 0.62, originY + bh * 0.18, tilePx * 0.56, 2],
      [originX + bw * 0.46, swY - tilePx * 0.55, tilePx * 0.58, 3],
      [swX + swW + tilePx * 0.55, swY - tilePx * 0.35, tilePx * 0.62, 4],
      [swX + swW + tilePx * 0.55, swY + swH + tilePx * 0.4, tilePx * 0.58, 5],
      [swX - tilePx * 0.55, swY + swH + tilePx * 0.35, tilePx * 0.55, 6],
    ];
    for (const [tx, ty, tr, seed] of treePositions) {
      // Small planting island bed beneath corner tree
      ctx.fillStyle = palette.lawn;
      ctx.beginPath();
      ctx.arc(tx, ty, tr * 1.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.curb;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      drawTreeAt(ctx, tx, ty, tr, seed, palette);
    }
  } else if (style === 'city_street') {
    ctx.fillStyle = palette.sidewalk;
    ctx.fillRect(clipX, clipY, clipW, clipH);

    // Sidewalk paving grid
    ctx.strokeStyle = palette.sidewalkJoint;
    ctx.lineWidth = 0.6;
    for (let x = clipX; x < clipX + clipW; x += tilePx) {
      ctx.beginPath();
      ctx.moveTo(x, clipY);
      ctx.lineTo(x, clipY + clipH);
      ctx.stroke();
    }
    for (let y = clipY; y < clipY + clipH; y += tilePx) {
      ctx.beginPath();
      ctx.moveTo(clipX, y);
      ctx.lineTo(clipX + clipW, y);
      ctx.stroke();
    }

    // City avenue along south edge
    const roadY = originY + bh + walkMargin;
    ctx.fillStyle = palette.asphalt;
    ctx.fillRect(clipX, roadY, clipW, clipY + clipH - roadY);
    fillFixedPattern(
      ctx,
      buildAggregatePattern(palette.theme, 'asphalt'),
      clipX,
      roadY,
      clipW,
      clipY + clipH - roadY,
    );
    ctx.strokeStyle = palette.curb;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(clipX, roadY);
    ctx.lineTo(clipX + clipW, roadY);
    ctx.stroke();

    // Dashed lane divider
    ctx.save();
    ctx.strokeStyle = palette.asphaltLine;
    ctx.setLineDash([tilePx * 0.6, tilePx * 0.5]);
    ctx.lineWidth = Math.max(1, tilePx * 0.045);
    ctx.beginPath();
    ctx.moveTo(clipX, roadY + tilePx * 0.85);
    ctx.lineTo(clipX + clipW, roadY + tilePx * 0.85);
    ctx.stroke();
    ctx.restore();

    // Crosswalk + parallel parked cars + bike rack + street trees
    ctx.fillStyle = palette.asphaltCrosswalk;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(originX + tilePx * 0.2, roadY + tilePx * (0.14 + i * 0.24), tilePx * 0.7, tilePx * 0.12);
    }
    drawVehicleAt(ctx, originX + bw * 0.42, roadY + tilePx * 0.42, tilePx * 1.2, 0, 0, palette);
    drawVehicleAt(ctx, originX + bw * 0.78, roadY + tilePx * 0.42, tilePx * 1.2, 0, 1, palette);
    drawBikeRack(ctx, originX + tilePx * 1.4, originY + bh + walkMargin * 0.5, tilePx * 1.1, tilePx * 0.36, 0, 5, palette);
    drawTreeAt(ctx, originX - walkMargin * 0.6, originY + bh * 0.25, tilePx * 0.52, 7, palette);
    drawTreeAt(ctx, originX + bw + walkMargin * 0.65, originY + bh * 0.7, tilePx * 0.54, 8, palette);
  } else if (style === 'suburban_garden') {
    ctx.fillStyle = palette.lawn;
    ctx.fillRect(clipX, clipY, clipW, clipH);

    // Subtle contour grass lines
    ctx.strokeStyle = palette.lawnDetail;
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(clipX + clipW * 0.15, clipY + clipH * 0.2, tilePx * (1.5 + i * 1.4), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Timber fence border
    ctx.strokeStyle = palette.fence;
    ctx.lineWidth = Math.max(1.8, tilePx * 0.08);
    ctx.strokeRect(clipX + 4, clipY + 4, clipW - 8, clipH - 8);

    // Stone garden walkway & driveway
    ctx.fillStyle = palette.sidewalk;
    ctx.fillRect(originX + bw * 0.42, originY + bh, tilePx * 1.3, clipY + clipH - (originY + bh));
    drawVehicleAt(ctx, originX + bw * 0.85, originY + bh + tilePx * 0.85, tilePx * 1.15, Math.PI * 0.5, 2, palette);

    // Garden trees
    drawTreeAt(ctx, originX - tilePx * 0.75, originY + tilePx * 0.6, tilePx * 0.65, 11, palette);
    drawTreeAt(ctx, originX + bw + tilePx * 0.75, originY + tilePx * 1.2, tilePx * 0.6, 12, palette);
    drawTreeAt(ctx, originX - tilePx * 0.7, originY + bh - tilePx * 0.5, tilePx * 0.56, 13, palette);
  } else if (style === 'industrial_yard') {
    ctx.fillStyle = palette.industrialLot;
    ctx.fillRect(clipX, clipY, clipW, clipH);

    // Expansion joints
    ctx.strokeStyle = palette.industrialSeam;
    ctx.lineWidth = 0.8;
    const slab = tilePx * 2;
    for (let x = clipX; x < clipX + clipW; x += slab) {
      ctx.beginPath();
      ctx.moveTo(x, clipY);
      ctx.lineTo(x, clipY + clipH);
      ctx.stroke();
    }
    for (let y = clipY; y < clipY + clipH; y += slab) {
      ctx.beginPath();
      ctx.moveTo(clipX, y);
      ctx.lineTo(clipX + clipW, y);
      ctx.stroke();
    }

    // Hazard-striped loading apron at south-east
    const hzX = originX + bw - tilePx * 3;
    const hzY = originY + bh + tilePx * 0.15;
    const hzW = tilePx * 2.8;
    const hzH = tilePx * 0.55;
    ctx.fillStyle = palette.hazardDark;
    ctx.fillRect(hzX, hzY, hzW, hzH);
    ctx.strokeStyle = palette.hazardYellow;
    ctx.lineWidth = Math.max(1.5, tilePx * 0.08);
    for (let sx = hzX + tilePx * 0.2; sx < hzX + hzW; sx += tilePx * 0.4) {
      ctx.beginPath();
      ctx.moveTo(sx, hzY);
      ctx.lineTo(sx - tilePx * 0.2, hzY + hzH);
      ctx.stroke();
    }
    drawVehicleAt(ctx, originX + tilePx * 1.4, originY + bh + tilePx * 0.72, tilePx * 1.25, 0, 3, palette);
  }

  // Building footprint cast shadow onto site apron (unified 35° SE, soft)
  drawRectCastShadow(ctx, originX, originY, bw, bh, tilePx * 0.52, palette);

  ctx.restore();
}

function buildFloorMatrix(level: GymLevel): FloorKind[][] {
  const rows: FloorKind[][] = [];
  for (let y = 0; y < level.grid.height; y++) {
    rows.push(new Array<FloorKind>(level.grid.width).fill(level.grid.defaultFloor));
  }
  for (const tile of level.floors) {
    if (tile.y >= 0 && tile.y < level.grid.height && tile.x >= 0 && tile.x < level.grid.width) {
      rows[tile.y][tile.x] = tile.kind;
    }
  }
  return rows;
}

interface TileBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function findContiguousBoxes(matrix: FloorKind[][], targetKind: FloorKind): TileBox[] {
  const h = matrix.length;
  const w = h > 0 ? matrix[0].length : 0;
  const visited: boolean[][] = Array.from({ length: h }, () => new Array<boolean>(w).fill(false));
  const boxes: TileBox[] = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (visited[y][x] || matrix[y][x] !== targetKind) continue;
      const queue: Array<[number, number]> = [[x, y]];
      visited[y][x] = true;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (queue.length > 0) {
        const [cx, cy] = queue.shift()!;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (const [nx, ny] of [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ]) {
          if (
            nx >= 0 &&
            nx < w &&
            ny >= 0 &&
            ny < h &&
            !visited[ny][nx] &&
            matrix[ny][nx] === targetKind
          ) {
            visited[ny][nx] = true;
            queue.push([nx, ny]);
          }
        }
      }

      boxes.push({ minX, minY, maxX, maxY });
    }
  }

  return boxes;
}

function drawFloors(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  matrix: FloorKind[][],
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  timeSec: number,
  reducedMotion: boolean,
  softenForUnderlay: boolean,
): void {
  const { originX, originY, tilePx } = transform;
  const { width: gw, height: gh } = level.grid;

  // Cached micro-surface texture canvases (built once per theme, seeded + deterministic)
  const concreteTex = buildGridPattern(palette.theme, 'concrete');
  const woodTex = buildGridPattern(palette.theme, 'wood');
  const rubberTex = buildGridPattern(palette.theme, 'rubber');
  const turfTex = buildGridPattern(palette.theme, 'turf');
  const concretePat = makeGridPattern(ctx, concreteTex, tilePx, originX, originY);
  const woodPat = makeGridPattern(ctx, woodTex, tilePx, originX, originY);
  const rubberPat = makeGridPattern(ctx, rubberTex, tilePx, originX, originY);
  const turfPat = makeGridPattern(ctx, turfTex, tilePx, originX, originY);

  ctx.save();
  if (softenForUnderlay) {
    ctx.globalAlpha = 0.45;
  }

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const kind = matrix[y][x];
      const tx = originX + x * tilePx;
      const ty = originY + y * tilePx;

      switch (kind) {
        case 'concrete': {
          ctx.fillStyle = palette.concrete;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          // Cached limestone micro-aggregate speckle
          if (concretePat) {
            ctx.fillStyle = concretePat;
            ctx.fillRect(tx, ty, tilePx, tilePx);
          }
          ctx.strokeStyle = palette.concreteSeam;
          ctx.lineWidth = 0.55;
          ctx.strokeRect(tx, ty, tilePx, tilePx);
          break;
        }
        case 'wood': {
          ctx.fillStyle = (x + y) % 2 === 0 ? palette.wood : palette.woodAlt;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          // Cached warm oak plank grain + end joints
          if (woodPat) {
            ctx.fillStyle = woodPat;
            ctx.fillRect(tx, ty, tilePx, tilePx);
          }
          ctx.strokeStyle = palette.woodGrain;
          ctx.lineWidth = 0.55;
          ctx.strokeRect(tx, ty, tilePx, tilePx);
          break;
        }
        case 'rubber': {
          ctx.fillStyle = palette.rubber;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          // Cached brushed rubber mat texture
          if (rubberPat) {
            ctx.fillStyle = rubberPat;
            ctx.fillRect(tx, ty, tilePx, tilePx);
          }
          ctx.strokeStyle = palette.rubberSeam;
          ctx.lineWidth = 0.6;
          ctx.strokeRect(tx, ty, tilePx, tilePx);
          break;
        }
        case 'turf': {
          ctx.fillStyle = x % 2 === 0 ? palette.turf : palette.turfStripe;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          // Cached mown-blade micro-texture over alternating sprint stripes
          if (turfPat) {
            ctx.fillStyle = turfPat;
            ctx.fillRect(tx, ty, tilePx, tilePx);
          }
          // Subtle brushed sprint lane hash marks
          ctx.strokeStyle = palette.turfLine;
          ctx.lineWidth = Math.max(0.6, tilePx * 0.024);
          const leftIsTurf = x > 0 && matrix[y][x - 1] === 'turf';
          const rightIsTurf = x < gw - 1 && matrix[y][x + 1] === 'turf';
          const topIsTurf = y > 0 && matrix[y - 1][x] === 'turf';
          const botIsTurf = y < gh - 1 && matrix[y + 1][x] === 'turf';
          if (!topIsTurf) {
            ctx.beginPath();
            ctx.moveTo(tx, ty + tilePx * 0.14);
            ctx.lineTo(tx + tilePx, ty + tilePx * 0.14);
            ctx.stroke();
          }
          if (!botIsTurf) {
            ctx.beginPath();
            ctx.moveTo(tx, ty + tilePx * 0.86);
            ctx.lineTo(tx + tilePx, ty + tilePx * 0.86);
            ctx.stroke();
          }
          if (leftIsTurf && rightIsTurf) {
            ctx.beginPath();
            ctx.moveTo(tx + tilePx * 0.5, ty + tilePx * 0.44);
            ctx.lineTo(tx + tilePx * 0.5, ty + tilePx * 0.56);
            ctx.stroke();
          }
          break;
        }
        case 'mat': {
          ctx.fillStyle = palette.mat;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          ctx.strokeStyle = palette.matSeam;
          ctx.lineWidth = 0.75;
          ctx.strokeRect(tx + 0.5, ty + 0.5, tilePx - 1, tilePx - 1);
          break;
        }
        case 'tile': {
          ctx.fillStyle = palette.tile;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          ctx.strokeStyle = palette.tileGrout;
          ctx.lineWidth = 0.55;
          ctx.strokeRect(tx, ty, tilePx, tilePx);
          ctx.beginPath();
          ctx.moveTo(tx + tilePx * 0.5, ty);
          ctx.lineTo(tx + tilePx * 0.5, ty + tilePx);
          ctx.moveTo(tx, ty + tilePx * 0.5);
          ctx.lineTo(tx + tilePx, ty + tilePx * 0.5);
          ctx.stroke();
          break;
        }
        case 'wet_tile': {
          ctx.fillStyle = palette.wetTile;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          ctx.strokeStyle = palette.wetTileGrout;
          ctx.lineWidth = 0.5;
          for (let i = 1; i < 3; i++) {
            const p = (tilePx * i) / 3;
            ctx.beginPath();
            ctx.moveTo(tx + p, ty);
            ctx.lineTo(tx + p, ty + tilePx);
            ctx.moveTo(tx, ty + p);
            ctx.lineTo(tx + tilePx, ty + p);
            ctx.stroke();
          }
          ctx.strokeRect(tx, ty, tilePx, tilePx);
          break;
        }
        case 'pool_deck': {
          ctx.fillStyle = palette.poolDeck;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          ctx.strokeStyle = palette.poolDeckSeam;
          ctx.lineWidth = 0.6;
          ctx.strokeRect(tx, ty, tilePx, tilePx);
          // Staggered stone deck joint
          ctx.beginPath();
          ctx.moveTo(tx, ty + tilePx * 0.5);
          ctx.lineTo(tx + tilePx, ty + tilePx * 0.5);
          ctx.stroke();
          break;
        }
        case 'sauna_wood': {
          ctx.fillStyle = palette.saunaWood;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          ctx.strokeStyle = palette.saunaSlat;
          ctx.lineWidth = 0.65;
          for (let i = 1; i < 5; i++) {
            const sx = tx + (tilePx * i) / 5;
            ctx.beginPath();
            ctx.moveTo(sx, ty);
            ctx.lineTo(sx, ty + tilePx);
            ctx.stroke();
          }
          break;
        }
        case 'pool_water': {
          // Base water fill; full multi-lane lap pool overlay drawn over contiguous boxes right after
          ctx.fillStyle = palette.poolDeck;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          break;
        }
        case 'void': {
          ctx.fillStyle = palette.voidBg;
          ctx.fillRect(tx, ty, tilePx, tilePx);
          ctx.save();
          ctx.beginPath();
          ctx.rect(tx, ty, tilePx, tilePx);
          ctx.clip();
          ctx.strokeStyle = palette.voidHatch;
          ctx.lineWidth = 0.7;
          const step = Math.max(5, tilePx * 0.28);
          for (let d = -tilePx; d < tilePx * 2; d += step) {
            ctx.beginPath();
            ctx.moveTo(tx + d, ty);
            ctx.lineTo(tx + d - tilePx, ty + tilePx);
            ctx.stroke();
          }
          ctx.restore();
          break;
        }
      }
    }
  }

  // Upgrade contiguous `pool_water` regions to full 4-lane architectural lap pools
  const poolBoxes = findContiguousBoxes(matrix, 'pool_water');
  for (const box of poolBoxes) {
    const px = originX + box.minX * tilePx;
    const py = originY + box.minY * tilePx;
    const pw = (box.maxX - box.minX + 1) * tilePx;
    const ph = (box.maxY - box.minY + 1) * tilePx;
    drawPoolWaterRegion(ctx, px, py, pw, ph, tilePx, timeSec, reducedMotion, palette);
  }

  // Crisp atrium border + "OPEN TO BELOW" label on contiguous `void` boxes
  const voidBoxes = findContiguousBoxes(matrix, 'void');
  for (const box of voidBoxes) {
    const vx = originX + box.minX * tilePx;
    const vy = originY + box.minY * tilePx;
    const vw = (box.maxX - box.minX + 1) * tilePx;
    const vh = (box.maxY - box.minY + 1) * tilePx;
    ctx.strokeStyle = palette.voidBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(vx, vy, vw, vh);
    // Architectural crossed void diagonals
    ctx.strokeStyle = withAlpha(palette.voidBorder, 0.35);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.lineTo(vx + vw, vy + vh);
    ctx.moveTo(vx + vw, vy);
    ctx.lineTo(vx, vy + vh);
    ctx.stroke();

    if (tilePx >= 18 && vw > 64 && vh > 30) {
      const fSize = clamp(tilePx * 0.24, 7, 10);
      ctx.font = `600 ${fSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = palette.inkMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OPEN TO BELOW', vx + vw * 0.5, vy + vh * 0.5, vw - 8);
    }
  }

  ctx.restore();
}

function drawTracingUnderlayImage(
  ctx: CanvasRenderingContext2D,
  underlay: TracingUnderlayConfig,
  transform: SingleLevelTransform,
): void {
  const img = underlay.image;
  if (!img || !img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) return;

  const { originX, originY, gridW, gridH, tilePx, sheetX, sheetY, sheetW, sheetH } = transform;
  const cx = originX + gridW * tilePx * 0.5 + underlay.offsetX * tilePx;
  const cy = originY + gridH * tilePx * 0.5 + underlay.offsetY * tilePx;

  const baseScale = Math.min((gridW * tilePx) / img.naturalWidth, (gridH * tilePx) / img.naturalHeight);
  const drawW = img.naturalWidth * baseScale * Math.max(0.1, underlay.scale);
  const drawH = img.naturalHeight * baseScale * Math.max(0.1, underlay.scale);

  ctx.save();
  ctx.beginPath();
  ctx.rect(sheetX + 10, sheetY + 10, Math.max(10, sheetW - 20), Math.max(10, sheetH - 20));
  ctx.clip();
  ctx.globalAlpha = clamp(underlay.opacity, 0, 1);
  ctx.translate(cx, cy);
  ctx.rotate((underlay.rotationDeg * Math.PI) / 180);
  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();
}

function drawCalibrationOverlay(
  ctx: CanvasRenderingContext2D,
  underlay: TracingUnderlayConfig,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  const pts = underlay.calibrationPoints;
  if (!pts || pts.length === 0) return;

  const toScreen = (p: { x: number; y: number }) => ({
    sx: transform.originX + p.x * transform.tilePx,
    sy: transform.originY + p.y * transform.tilePx,
  });

  ctx.save();
  if (pts.length >= 2) {
    const a = toScreen(pts[0]);
    const b = toScreen(pts[1]);
    ctx.strokeStyle = palette.calibrationLine;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
    ctx.setLineDash([]);

    const mx = (a.sx + b.sx) * 0.5;
    const my = (a.sy + b.sy) * 0.5;
    const meters = underlay.calibrationMeters ?? 5;
    const label = `${meters.toFixed(1)}m`;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = palette.calibrationTextBg;
    ctx.fillRect(mx - tw * 0.5, my - 9, tw, 18);
    ctx.strokeStyle = palette.calibrationLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(mx - tw * 0.5, my - 9, tw, 18);
    ctx.fillStyle = palette.calibrationPin;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my);
  }

  for (let i = 0; i < Math.min(2, pts.length); i++) {
    const p = toScreen(pts[i]);
    ctx.fillStyle = palette.calibrationPin;
    ctx.strokeStyle = palette.calibrationTextBg;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoomLabels(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  compact: boolean,
): void {
  if (compact || !level.rooms || level.rooms.length === 0) return;
  const { originX, originY, tilePx } = transform;
  const fontSize = clamp(tilePx * 0.25, 7, 11);

  ctx.save();
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = palette.roomLabel;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  for (const room of level.rooms) {
    const rx = originX + room.x * tilePx + Math.max(4, tilePx * 0.16);
    const ry = originY + room.y * tilePx + Math.max(4, tilePx * 0.14);
    const maxW = room.width * tilePx - tilePx * 0.32;
    if (maxW < 28) continue;
    ctx.fillText(room.name.toUpperCase(), rx, ry, maxW);
  }
  ctx.restore();
}

function drawHeatmapBlooms(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  projection: GymHevyProjection,
  metric: HeatmapMetric,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  greyscale: boolean,
): void {
  if (metric === 'off') return;
  const { originX, originY, tilePx } = transform;

  ctx.save();
  if (palette.theme === 'blueprint') {
    ctx.globalCompositeOperation = 'screen';
  }

  // Clip heat blooms strictly to the building interior footprint so their
  // radial glow never bleeds across structural perimeter walls onto the
  // exterior sidewalk / site apron.
  ctx.beginPath();
  ctx.rect(originX, originY, level.grid.width * tilePx, level.grid.height * tilePx);
  ctx.clip();

  for (const station of level.stations) {
    const stats = projection.byStationId[station.id];
    const intensity = getStationIntensity(stats, projection, metric);
    if (intensity <= 0.01) continue;

    const cx = originX + (station.x + 0.5) * tilePx;
    const cy = originY + (station.y + 0.5) * tilePx;
    const radius = tilePx * (1.15 + intensity * 1.35);

    const grad = ctx.createRadialGradient(cx, cy, tilePx * 0.08, cx, cy, radius);
    const coreT = clamp(0.45 + intensity * 0.55, 0, 1);
    const midT = clamp(0.32 + intensity * 0.42, 0, 1);
    const outerT = clamp(0.18 + intensity * 0.22, 0, 1);

    const coreAlpha = palette.theme === 'blueprint' ? 0.48 + intensity * 0.32 : 0.42 + intensity * 0.3;
    const midAlpha = palette.theme === 'blueprint' ? 0.28 + intensity * 0.22 : 0.25 + intensity * 0.2;

    grad.addColorStop(0, sampleSolarDistanceRgba(coreT, coreAlpha));
    grad.addColorStop(0.42, sampleSolarDistanceRgba(midT, midAlpha));
    grad.addColorStop(0.76, sampleSolarDistanceRgba(outerT, midAlpha * 0.42));
    grad.addColorStop(1, sampleSolarDistanceRgba(outerT, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Boost tonal density & draw crisp topographic heat contours in greyscale mode
    if (greyscale && intensity > 0.35) {
      const toneGrad = ctx.createRadialGradient(cx, cy, tilePx * 0.06, cx, cy, tilePx * (0.85 + intensity * 0.55));
      toneGrad.addColorStop(0, withAlpha(palette.inkPrimary, 0.16 + intensity * 0.22));
      toneGrad.addColorStop(0.55, withAlpha(palette.inkPrimary, 0.08 + intensity * 0.1));
      toneGrad.addColorStop(1, withAlpha(palette.inkPrimary, 0));
      ctx.fillStyle = toneGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, tilePx * (0.85 + intensity * 0.55), 0, Math.PI * 2);
      ctx.fill();

      const outerContourR = tilePx * (0.64 + intensity * 0.38);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = withAlpha(palette.inkPrimary, 0.42 + intensity * 0.34);
      ctx.lineWidth = Math.max(1.1, tilePx * 0.042);
      ctx.setLineDash([Math.max(3, tilePx * 0.12), Math.max(2.5, tilePx * 0.09)]);
      ctx.beginPath();
      ctx.arc(cx, cy, outerContourR, 0, Math.PI * 2);
      ctx.stroke();

      if (intensity > 0.65) {
        const innerContourR = tilePx * (0.44 + intensity * 0.18);
        ctx.strokeStyle = withAlpha(palette.inkPrimary, 0.64 + intensity * 0.24);
        ctx.lineWidth = Math.max(1.3, tilePx * 0.048);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(cx, cy, innerContourR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawWallAoAndShadows(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  const { originX, originY, tilePx } = transform;
  const gw = level.grid.width;
  const gh = level.grid.height;
  const bw = gw * tilePx;
  const bh = gh * tilePx;
  const intThick = Math.max(2.6, tilePx * 0.14);

  ctx.save();

  // Interior ambient-occlusion ring hugging the structural perimeter wall,
  // fading from the inside face of the wall into each room so rooms read
  // recessed and grounded rather than as a flat sticker.
  const aoDepth = Math.max(6, tilePx * 0.42);
  const aoNone = withAlpha(palette.wallAo, 0);

  let grad = ctx.createLinearGradient(0, originY, 0, originY + aoDepth);
  grad.addColorStop(0, withAlpha(palette.wallAo, 0.26));
  grad.addColorStop(1, aoNone);
  ctx.fillStyle = grad;
  ctx.fillRect(originX, originY, bw, aoDepth);

  grad = ctx.createLinearGradient(0, originY + bh, 0, originY + bh - aoDepth);
  grad.addColorStop(0, withAlpha(palette.wallAo, 0.26));
  grad.addColorStop(1, aoNone);
  ctx.fillStyle = grad;
  ctx.fillRect(originX, originY + bh - aoDepth, bw, aoDepth);

  grad = ctx.createLinearGradient(originX, 0, originX + aoDepth, 0);
  grad.addColorStop(0, withAlpha(palette.wallAo, 0.26));
  grad.addColorStop(1, aoNone);
  ctx.fillStyle = grad;
  ctx.fillRect(originX, originY, aoDepth, bh);

  grad = ctx.createLinearGradient(originX + bw, 0, originX + bw - aoDepth, 0);
  grad.addColorStop(0, withAlpha(palette.wallAo, 0.26));
  grad.addColorStop(1, aoNone);
  ctx.fillStyle = grad;
  ctx.fillRect(originX + bw - aoDepth, originY, aoDepth, bh);

  // Ambient-occlusion bands hugging solid & wet interior walls, plus a soft
  // 35° SE cast offset of the wall mass so structural walls shade the floor.
  const walls: readonly GymWallSegment[] = level.walls ?? [];
  const aoBand = Math.max(5, intThick * 2.6);
  const { x: ux, y: uy } = castShadowUnit();
  for (const wall of walls) {
    if (wall.kind === 'glass') continue;
    const x1 = originX + wall.x1 * tilePx;
    const y1 = originY + wall.y1 * tilePx;
    const x2 = originX + wall.x2 * tilePx;
    const y2 = originY + wall.y2 * tilePx;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) continue;

    // Directional cast of the wall body toward the south-east.
    ctx.strokeStyle = withAlpha(palette.castShadow, 0.13);
    ctx.lineWidth = intThick * 0.95;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(x1 + ux * intThick * 0.85, y1 + uy * intThick * 0.85);
    ctx.lineTo(x2 + ux * intThick * 0.85, y2 + uy * intThick * 0.85);
    ctx.stroke();

    // AO gradient band perpendicular to the wall, strongest at the wall face.
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const band = ctx.createLinearGradient(0, -aoBand, 0, aoBand);
    band.addColorStop(0, aoNone);
    band.addColorStop(0.5, withAlpha(palette.wallAo, wall.kind === 'wet' ? 0.3 : 0.24));
    band.addColorStop(1, aoNone);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = band;
    ctx.fillRect(-len * 0.5, -aoBand, len, aoBand * 2);
    ctx.restore();
  }

  ctx.restore();
}

function drawStationCastShadows(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  floorMatrix: FloorKind[][],
): void {
  const { originX, originY, tilePx } = transform;
  const { x: ux, y: uy } = castShadowUnit();
  const len = Math.max(2.5, tilePx * 0.3);
  const ox = ux * len;
  const oy = uy * len;
  const r = Math.max(3, tilePx * 0.44);

  for (const station of level.stations) {
    // Keep the lap-pool water crisp: no ground shadow inside water tiles.
    const insidePoolWater =
      station.y >= 0 &&
      station.y < floorMatrix.length &&
      station.x >= 0 &&
      station.x < (floorMatrix[0]?.length ?? 0) &&
      floorMatrix[station.y][station.x] === 'pool_water';
    if (insidePoolWater) continue;

    const cx = originX + (station.x + 0.5) * tilePx;
    const cy = originY + (station.y + 0.5) * tilePx;
    const grad = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.08, cx + ox, cy + oy, r);
    grad.addColorStop(0, withAlpha(palette.castShadow, 0.2));
    grad.addColorStop(0.55, withAlpha(palette.castShadow, 0.11));
    grad.addColorStop(1, withAlpha(palette.castShadow, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawArchitecturalWallsAndDoors(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  const { originX, originY, tilePx } = transform;
  const gw = level.grid.width;
  const gh = level.grid.height;
  const bw = gw * tilePx;
  const bh = gh * tilePx;
  const extThick = Math.max(4, tilePx * 0.22);
  const intThick = Math.max(2.6, tilePx * 0.14);

  // 1. Exterior building perimeter solid poche wall
  ctx.save();
  ctx.fillStyle = palette.wallPoche;
  // Top, bottom, left, right perimeter strips centered along grid outer border
  ctx.fillRect(originX - extThick * 0.5, originY - extThick * 0.5, bw + extThick, extThick);
  ctx.fillRect(originX - extThick * 0.5, originY + bh - extThick * 0.5, bw + extThick, extThick);
  ctx.fillRect(originX - extThick * 0.5, originY - extThick * 0.5, extThick, bh + extThick);
  ctx.fillRect(originX + bw - extThick * 0.5, originY - extThick * 0.5, extThick, bh + extThick);

  // Recessed exterior glazing windows along perimeter walls (architectural mullions)
  const drawExteriorWindow = (x: number, y: number, w: number, h: number, horizontal: boolean) => {
    ctx.fillStyle = palette.wallGlassFill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = palette.wallGlassFrame;
    ctx.lineWidth = Math.max(0.8, tilePx * 0.025);
    ctx.strokeRect(x, y, w, h);
    // Center glazing pane line
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(x, y + h * 0.5);
      ctx.lineTo(x + w, y + h * 0.5);
    } else {
      ctx.moveTo(x + w * 0.5, y);
      ctx.lineTo(x + w * 0.5, y + h);
    }
    ctx.stroke();
  };

  for (let gx = 1; gx < gw - 1; gx += 3) {
    const span = Math.min(2, gw - 1 - gx);
    if (span >= 1) {
      drawExteriorWindow(
        originX + gx * tilePx + tilePx * 0.1,
        originY - extThick * 0.34,
        span * tilePx - tilePx * 0.2,
        extThick * 0.68,
        true,
      );
      drawExteriorWindow(
        originX + gx * tilePx + tilePx * 0.1,
        originY + bh - extThick * 0.34,
        span * tilePx - tilePx * 0.2,
        extThick * 0.68,
        true,
      );
    }
  }
  for (let gy = 1; gy < gh - 1; gy += 3) {
    const span = Math.min(2, gh - 1 - gy);
    if (span >= 1) {
      drawExteriorWindow(
        originX - extThick * 0.34,
        originY + gy * tilePx + tilePx * 0.1,
        extThick * 0.68,
        span * tilePx - tilePx * 0.2,
        false,
      );
      drawExteriorWindow(
        originX + bw - extThick * 0.34,
        originY + gy * tilePx + tilePx * 0.1,
        extThick * 0.68,
        span * tilePx - tilePx * 0.2,
        false,
      );
    }
  }

  // Crisp exterior wall outline — heaviest ink line in the hierarchy
  ctx.strokeStyle = palette.wallStroke;
  ctx.lineWidth = Math.max(1.1, tilePx * 0.05);
  ctx.strokeRect(originX - extThick * 0.5, originY - extThick * 0.5, bw + extThick, bh + extThick);

  // 2. Interior architectural walls[]
  const walls: readonly GymWallSegment[] = level.walls ?? [];
  for (const wall of walls) {
    const x1 = originX + wall.x1 * tilePx;
    const y1 = originY + wall.y1 * tilePx;
    const x2 = originX + wall.x2 * tilePx;
    const y2 = originY + wall.y2 * tilePx;

    if (wall.kind === 'solid') {
      ctx.strokeStyle = palette.wallPoche;
      ctx.lineWidth = intThick;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (wall.kind === 'wet') {
      ctx.strokeStyle = palette.wallWetPoche;
      ctx.lineWidth = intThick * 1.05;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = palette.wallWetEdge;
      ctx.lineWidth = Math.max(0.8, intThick * 0.25);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else {
      // 'glass': double mullion frame with translucent glazing core
      ctx.strokeStyle = palette.wallGlassFrame;
      ctx.lineWidth = intThick * 0.95;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = palette.wallGlassFill;
      ctx.lineWidth = intThick * 0.55;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Vertical/horizontal mullion ticks every tile
      const isHorizontal = wall.y1 === wall.y2;
      const steps = Math.max(1, Math.round(Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1)));
      ctx.fillStyle = palette.wallGlassFrame;
      for (let i = 0; i <= steps; i++) {
        const mx = x1 + ((x2 - x1) * i) / steps;
        const my = y1 + ((y2 - y1) * i) / steps;
        const mw = isHorizontal ? Math.max(1.8, intThick * 0.45) : intThick * 0.95;
        const mh = isHorizontal ? intThick * 0.95 : Math.max(1.8, intThick * 0.45);
        ctx.fillRect(mx - mw * 0.5, my - mh * 0.5, mw, mh);
      }
    }
  }

  // 3. Doors[] — clear wall opening & draw architectural swing arcs / double doors / turnstiles
  const doors: readonly GymDoor[] = level.doors ?? [];
  for (const door of doors) {
    drawDoorSymbol(ctx, door, originX, originY, tilePx, intThick, palette);
  }

  ctx.restore();
}

function drawDoorSymbol(
  ctx: CanvasRenderingContext2D,
  door: GymDoor,
  originX: number,
  originY: number,
  tilePx: number,
  wallThick: number,
  palette: TopDownPalette,
): void {
  const sx = originX + door.x * tilePx;
  const sy = originY + door.y * tilePx;
  const dir = door.swingDir ?? 1;
  const clearPad = wallThick * 0.72;
  const leafLen = tilePx * 0.84;

  // Clear wall poche across the doorway opening
  ctx.fillStyle = palette.sheetBg;
  if (door.orientation === 'h') {
    ctx.fillRect(sx + tilePx * 0.06, sy - clearPad, tilePx * 0.88, clearPad * 2);
  } else {
    ctx.fillRect(sx - clearPad, sy + tilePx * 0.06, clearPad * 2, tilePx * 0.88);
  }

  if (door.kind === 'open') {
    ctx.save();
    ctx.strokeStyle = palette.doorThreshold;
    ctx.lineWidth = 0.85;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    if (door.orientation === 'h') {
      ctx.moveTo(sx + tilePx * 0.06, sy);
      ctx.lineTo(sx + tilePx * 0.94, sy);
    } else {
      ctx.moveTo(sx, sy + tilePx * 0.06);
      ctx.lineTo(sx, sy + tilePx * 0.94);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (door.kind === 'turnstile') {
    ctx.strokeStyle = palette.doorLeaf;
    ctx.lineWidth = Math.max(1.2, tilePx * 0.04);
    for (let i = 0; i < 3; i++) {
      const f = 0.22 + i * 0.28;
      if (door.orientation === 'h') {
        const px = sx + tilePx * f;
        ctx.beginPath();
        ctx.moveTo(px, sy - tilePx * 0.14);
        ctx.lineTo(px, sy + tilePx * 0.14);
        ctx.stroke();
      } else {
        const py = sy + tilePx * f;
        ctx.beginPath();
        ctx.moveTo(sx - tilePx * 0.14, py);
        ctx.lineTo(sx + tilePx * 0.14, py);
        ctx.stroke();
      }
    }
    return;
  }

  if (door.kind === 'swing') {
    if (door.orientation === 'h') {
      const hingeX = sx + tilePx * 0.08;
      const hingeY = sy;
      // Door leaf open at 90 degrees
      ctx.strokeStyle = palette.doorLeaf;
      ctx.lineWidth = Math.max(1.4, tilePx * 0.05);
      ctx.beginPath();
      ctx.moveTo(hingeX, hingeY);
      ctx.lineTo(hingeX, hingeY + dir * leafLen);
      ctx.stroke();

      // Quarter-circle architectural swing arc
      ctx.strokeStyle = palette.doorArc;
      ctx.lineWidth = Math.max(0.75, tilePx * 0.025);
      ctx.beginPath();
      if (dir > 0) {
        ctx.arc(hingeX, hingeY, leafLen, 0, Math.PI * 0.5, false);
      } else {
        ctx.arc(hingeX, hingeY, leafLen, -Math.PI * 0.5, 0, false);
      }
      ctx.stroke();
    } else {
      const hingeX = sx;
      const hingeY = sy + tilePx * 0.08;
      ctx.strokeStyle = palette.doorLeaf;
      ctx.lineWidth = Math.max(1.4, tilePx * 0.05);
      ctx.beginPath();
      ctx.moveTo(hingeX, hingeY);
      ctx.lineTo(hingeX + dir * leafLen, hingeY);
      ctx.stroke();

      ctx.strokeStyle = palette.doorArc;
      ctx.lineWidth = Math.max(0.75, tilePx * 0.025);
      ctx.beginPath();
      if (dir > 0) {
        ctx.arc(hingeX, hingeY, leafLen, 0, Math.PI * 0.5, false);
      } else {
        ctx.arc(hingeX, hingeY, leafLen, Math.PI * 0.5, Math.PI, false);
      }
      ctx.stroke();
    }
    return;
  }

  // 'double': twin symmetric 0.44-tile leaves with opposing quarter-circle arcs
  const halfLeaf = tilePx * 0.43;
  if (door.orientation === 'h') {
    const leftX = sx + tilePx * 0.06;
    const rightX = sx + tilePx * 0.94;
    ctx.strokeStyle = palette.doorLeaf;
    ctx.lineWidth = Math.max(1.2, tilePx * 0.045);
    ctx.beginPath();
    ctx.moveTo(leftX, sy);
    ctx.lineTo(leftX, sy + dir * halfLeaf);
    ctx.moveTo(rightX, sy);
    ctx.lineTo(rightX, sy + dir * halfLeaf);
    ctx.stroke();

    ctx.strokeStyle = palette.doorArc;
    ctx.lineWidth = Math.max(0.7, tilePx * 0.022);
    ctx.beginPath();
    if (dir > 0) {
      ctx.arc(leftX, sy, halfLeaf, 0, Math.PI * 0.5, false);
    } else {
      ctx.arc(leftX, sy, halfLeaf, -Math.PI * 0.5, 0, false);
    }
    ctx.stroke();

    ctx.beginPath();
    if (dir > 0) {
      ctx.arc(rightX, sy, halfLeaf, Math.PI * 0.5, Math.PI, false);
    } else {
      ctx.arc(rightX, sy, halfLeaf, Math.PI, Math.PI * 1.5, false);
    }
    ctx.stroke();
  } else {
    const topY = sy + tilePx * 0.06;
    const botY = sy + tilePx * 0.94;
    ctx.strokeStyle = palette.doorLeaf;
    ctx.lineWidth = Math.max(1.2, tilePx * 0.045);
    ctx.beginPath();
    ctx.moveTo(sx, topY);
    ctx.lineTo(sx + dir * halfLeaf, topY);
    ctx.moveTo(sx, botY);
    ctx.lineTo(sx + dir * halfLeaf, botY);
    ctx.stroke();

    ctx.strokeStyle = palette.doorArc;
    ctx.lineWidth = Math.max(0.7, tilePx * 0.022);
    ctx.beginPath();
    if (dir > 0) {
      ctx.arc(sx, topY, halfLeaf, 0, Math.PI * 0.5, false);
    } else {
      ctx.arc(sx, topY, halfLeaf, Math.PI * 0.5, Math.PI, false);
    }
    ctx.stroke();

    ctx.beginPath();
    if (dir > 0) {
      ctx.arc(sx, botY, halfLeaf, -Math.PI * 0.5, 0, false);
    } else {
      ctx.arc(sx, botY, halfLeaf, Math.PI, Math.PI * 1.5, false);
    }
    ctx.stroke();
  }
}

function drawCompactConnector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: GymLevelConnector['kind'],
  palette: TopDownPalette,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const lw = Math.max(0.75, Math.min(w, h) * 0.06);
  ctx.fillStyle = kind === 'stairs' ? palette.stairFill : palette.elevatorCab;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = palette.wallStroke;
  ctx.lineWidth = lw;
  ctx.strokeRect(x + lw * 0.5, y + lw * 0.5, Math.max(0, w - lw), Math.max(0, h - lw));

  if (kind === 'stairs') {
    ctx.strokeStyle = withAlpha(palette.stairTread, 0.55);
    ctx.lineWidth = 0.65;
    for (let i = 1; i <= 3; i++) {
      const ty = y + (h * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x + 1, ty);
      ctx.lineTo(x + w - 1, ty);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = withAlpha(palette.elevatorCross, 0.55);
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(x + 1.5, y + 1.5);
    ctx.lineTo(x + w - 1.5, y + h - 1.5);
    ctx.moveTo(x + w - 1.5, y + 1.5);
    ctx.lineTo(x + 1.5, y + h - 1.5);
    ctx.stroke();
  }

  const label = kind === 'stairs' ? 'ST' : 'EL';
  const fontSize = clamp(Math.min(w, h) * 0.44, 5.5, 8.5);
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const badgeW = Math.min(w - 2, ctx.measureText(label).width + 4);
  const badgeH = Math.min(h - 2, fontSize + 2.5);
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  if (badgeW > 6 && badgeH > 6) {
    ctx.fillStyle = palette.transferBadgeBg;
    ctx.fillRect(cx - badgeW * 0.5, cy - badgeH * 0.5, badgeW, badgeH);
    ctx.fillStyle = palette.transferBadgeText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5, Math.max(4, badgeW - 2));
  }

  ctx.restore();
}

function drawConnectors(
  ctx: CanvasRenderingContext2D,
  gym: GymSpec,
  level: GymLevel,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  compact: boolean,
): void {
  const connectors: readonly GymLevelConnector[] = level.connectors ?? [];
  if (connectors.length === 0) return;

  const levelsById = new Map(gym.levels.map((l) => [l.id, l]));
  const { originX, originY, tilePx } = transform;

  for (const conn of connectors) {
    const x = originX + conn.x * tilePx + tilePx * 0.04;
    const y = originY + conn.y * tilePx + tilePx * 0.04;
    const w = (conn.width ?? 1) * tilePx - tilePx * 0.08;
    const h = (conn.height ?? 1) * tilePx - tilePx * 0.08;

    if (compact) {
      drawCompactConnector(ctx, x, y, w, h, conn.kind, palette);
      continue;
    }

    const targets = conn.connectsLevels
      .map((id) => levelsById.get(id))
      .filter((l): l is GymLevel => Boolean(l));

    const hasUp = targets.some((t) => t.elevation > level.elevation);
    const hasDown = targets.some((t) => t.elevation < level.elevation);
    const dirLabel = hasUp && hasDown ? 'UP/DN' : hasUp ? 'UP' : hasDown ? 'DN' : 'STAIR';
    const destLabel = targets.map((t) => t.code).join('/');

    if (conn.kind === 'stairs') {
      drawStairConnector(ctx, x, y, w, h, dirLabel, destLabel, palette);
    } else {
      drawElevatorConnector(ctx, x, y, w, h, destLabel, palette);
    }
  }
}

function drawCongestionRings(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  congestion: StationCongestionOverlay,
  transform: SingleLevelTransform,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const { originX, originY, tilePx } = transform;
  const pulse = reducedMotion ? 0 : Math.sin(timeSec * 3.4) * 0.5 + 0.5;

  ctx.save();
  for (const station of level.stations) {
    const entry = congestion[station.id];
    if (!entry) continue;
    const bandColors = CONGESTION_BAND_COLORS[entry.band];
    const cx = originX + (station.x + 0.5) * tilePx;
    const cy = originY + (station.y + 0.5) * tilePx;
    const r = tilePx * (0.48 + (entry.band === 'peak' ? pulse * 0.05 : 0));

    ctx.fillStyle = bandColors.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Occupancy probability arc ring
    const prob = clamp(entry.occupancyProbability, 0.08, 1);
    ctx.strokeStyle = bandColors.ring;
    ctx.lineWidth = Math.max(1.8, tilePx * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + prob * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSupersetArcs(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  arcs: readonly SupersetArc[],
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  if (arcs.length === 0) return;
  const { originX, originY, tilePx } = transform;
  const stationById = new Map<string, GymStation>(level.stations.map((s) => [s.id, s]));
  const firstConnector = level.connectors?.[0] ?? null;

  ctx.save();
  for (const arc of arcs) {
    const fromSt = stationById.get(arc.fromStationId);
    const toSt = stationById.get(arc.toStationId);
    if (!fromSt && !toSt) continue;

    if (fromSt && toSt && !arc.crossFloor) {
      const x1 = originX + (fromSt.x + 0.5) * tilePx;
      const y1 = originY + (fromSt.y + 0.5) * tilePx;
      const x2 = originX + (toSt.x + 0.5) * tilePx;
      const y2 = originY + (toSt.y + 0.5) * tilePx;
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const lift = Math.min(tilePx * 1.4, dist * 0.28);
      const cpx = mx - (dy / dist) * lift;
      const cpy = my + (dx / dist) * lift;

      ctx.strokeStyle = palette.supersetStroke;
      ctx.lineWidth = Math.max(1.5, tilePx * 0.055);
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Endpoint anchors
      for (const [ex, ey] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = palette.supersetStroke;
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(2.5, tilePx * 0.085), 0, Math.PI * 2);
        ctx.fill();
      }

      // Apex badge
      const bx = 0.25 * x1 + 0.5 * cpx + 0.25 * x2;
      const by = 0.25 * y1 + 0.5 * cpy + 0.25 * y2;
      const label = `SS${arc.supersetId} · ${Math.round(arc.walkMeters)}m`;
      drawPillBadge(
        ctx,
        bx,
        by,
        label,
        palette.supersetBadgeBg,
        palette.supersetBadgeText,
        palette.supersetStroke,
        clamp(tilePx * 0.24, 8, 10),
      );
    } else {
      // Cross-floor superset warning tether & badge
      const anchor = fromSt ?? toSt;
      if (!anchor) continue;
      const ax = originX + (anchor.x + 0.5) * tilePx;
      const ay = originY + (anchor.y + 0.5) * tilePx;

      if (firstConnector) {
        const cx = originX + (firstConnector.x + 0.5) * tilePx;
        const cy = originY + (firstConnector.y + 0.5) * tilePx;
        ctx.strokeStyle = palette.supersetCrossFloor;
        ctx.lineWidth = Math.max(1.6, tilePx * 0.06);
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const warnLabel = `SS${arc.supersetId} ↕ ${Math.round(arc.walkMeters)}m`;
      drawPillBadge(
        ctx,
        ax,
        ay - tilePx * 0.56,
        warnLabel,
        palette.supersetCrossFloor,
        palette.routeCore,
        palette.supersetBadgeBg,
        clamp(tilePx * 0.23, 8, 10),
      );
    }
  }
  ctx.restore();
}

function drawPillBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  bg: string,
  fg: string,
  border: string,
  fontSize: number,
): void {
  ctx.save();
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const tw = ctx.measureText(text).width;
  const padX = 5;
  const h = fontSize + 5;
  const w = tw + padX * 2;
  ctx.fillStyle = bg;
  ctx.fillRect(cx - w * 0.5, cy - h * 0.5, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - w * 0.5, cy - h * 0.5, w, h);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

interface ScreenPt {
  x: number;
  y: number;
}

function smoothGridPolyline(
  points: readonly GridPoint[],
  originX: number,
  originY: number,
  tilePx: number,
): ScreenPt[] {
  if (points.length === 0) return [];
  const raw: ScreenPt[] = points.map((p) => ({
    x: originX + (p.x + 0.5) * tilePx,
    y: originY + (p.y + 0.5) * tilePx,
  }));
  if (raw.length <= 2) return raw;

  // Catmull-Rom spline sampling for smooth flowing architectural circulation lines
  const sampled: ScreenPt[] = [raw[0]];
  const subdivisions = 6;

  for (let i = 0; i < raw.length - 1; i++) {
    const p0 = raw[Math.max(0, i - 1)];
    const p1 = raw[i];
    const p2 = raw[i + 1];
    const p3 = raw[Math.min(raw.length - 1, i + 2)];

    for (let s = 1; s <= subdivisions; s++) {
      const t = s / subdivisions;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      sampled.push({ x, y });
    }
  }
  return sampled;
}

function sampleBeadsAlongPath(pts: readonly ScreenPt[], spacingPx: number): ScreenPt[] {
  if (pts.length < 2) return pts.slice();
  const step = Math.max(4, spacingPx);
  const beads: ScreenPt[] = [pts[0]];
  let carry = 0;

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 0.001) continue;
    let d = step - carry;
    while (d <= segLen) {
      const f = d / segLen;
      beads.push({
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
      });
      d += step;
    }
    carry = segLen - (d - step);
  }
  return beads;
}

function drawWorkoutRoute(
  ctx: CanvasRenderingContext2D,
  gym: GymSpec,
  level: GymLevel,
  replay: WorkoutReplay,
  replayProgress: number | undefined,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const { originX, originY, tilePx } = transform;
  const levelsById = new Map(gym.levels.map((l) => [l.id, l]));
  const progress = replayProgress !== undefined ? clamp(replayProgress, 0, 1) : 1;

  // Draw glowing dotted walk segments on this level
  const walkSegments = replay.segments.filter(
    (seg) => seg.kind === 'walk' && seg.levelId === level.id && seg.path.length > 1,
  );

  ctx.save();
  for (const seg of walkSegments) {
    const smooth = smoothGridPolyline(seg.path, originX, originY, tilePx);
    const beads = sampleBeadsAlongPath(smooth, tilePx * 0.25);
    const segDoneRatio =
      progress >= seg.endT
        ? 1
        : progress <= seg.startT
          ? 0
          : (progress - seg.startT) / Math.max(0.0001, seg.endT - seg.startT);

    // Subtle luminous carrier stroke beneath beads
    ctx.strokeStyle = palette.routeHalo;
    ctx.lineWidth = Math.max(2.2, tilePx * 0.09);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    smooth.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Evenly spaced luminous glowing beads (matches Nano Banana dotted workout route)
    const beadR = Math.max(1.5, tilePx * 0.055);
    for (let i = 0; i < beads.length; i++) {
      const b = beads[i];
      const frac = beads.length <= 1 ? 1 : i / (beads.length - 1);
      const isTraversed = frac <= segDoneRatio + 0.02;
      const wave = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 4.2 - i * 0.45);

      if (isTraversed) {
        // Warm glow halo
        ctx.fillStyle = sampleSolarDistanceRgba(0.68 + wave * 0.22, 0.34 + wave * 0.18);
        ctx.beginPath();
        ctx.arc(b.x, b.y, beadR * (2.1 + wave * 0.45), 0, Math.PI * 2);
        ctx.fill();

        // Luminous ivory-gold bead core
        ctx.fillStyle = palette.routeCore;
        ctx.beginPath();
        ctx.arc(b.x, b.y, beadR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = palette.routeDim;
        ctx.beginPath();
        ctx.arc(b.x, b.y, beadR * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Luminous radial stop pearls on visited exercise steps on this level
  for (const step of replay.steps) {
    if (step.levelId !== level.id) continue;
    const sx = originX + (step.standTile.x + 0.5) * tilePx;
    const sy = originY + (step.standTile.y + 0.5) * tilePx;
    const r = Math.max(3, tilePx * 0.14);
    ctx.fillStyle = palette.routeHalo;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.routeMid;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.routeCore;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stairwell / lift transfer badges (`↓ B1`, `↑ L1`) for multi-floor replay transitions
  const badgeSeen = new Set<string>();
  for (const tr of replay.floorTransitions) {
    if (tr.fromLevelId === level.id) {
      const dest = levelsById.get(tr.toLevelId);
      if (!dest) continue;
      const arrow = dest.elevation > level.elevation ? '↑' : '↓';
      const key = `out:${tr.connector.id}:${dest.code}`;
      if (badgeSeen.has(key)) continue;
      badgeSeen.add(key);

      const bx = originX + (tr.connector.x + 0.5) * tilePx;
      const by = originY + tr.connector.y * tilePx - tilePx * 0.22;
      drawPillBadge(
        ctx,
        bx,
        by,
        `${arrow} ${dest.code}`,
        palette.transferBadgeBg,
        palette.transferBadgeText,
        palette.transferBadgeBorder,
        clamp(tilePx * 0.25, 8, 10.5),
      );
    } else if (tr.toLevelId === level.id) {
      const src = levelsById.get(tr.fromLevelId);
      if (!src) continue;
      const arrow = src.elevation > level.elevation ? '↓' : '↑';
      const key = `in:${tr.arrivalConnector.id}:${src.code}`;
      if (badgeSeen.has(key)) continue;
      badgeSeen.add(key);

      const bx = originX + (tr.arrivalConnector.x + 0.5) * tilePx;
      const by = originY + (tr.arrivalConnector.y + 1) * tilePx + tilePx * 0.22;
      drawPillBadge(
        ctx,
        bx,
        by,
        `${arrow} FROM ${src.code}`,
        palette.transferBadgeBg,
        palette.transferBadgeText,
        palette.transferBadgeBorder,
        clamp(tilePx * 0.22, 7.5, 9.5),
      );
    }
  }

  // Active athlete marker when scrubbing replay
  if (replayProgress !== undefined) {
    const avatar = sampleReplayAt(replay, progress);
    if (avatar && avatar.levelId === level.id) {
      const ax = originX + (avatar.x + 0.5) * tilePx;
      const ay = originY + (avatar.y + 0.5) * tilePx;
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 5.2);

      // Expanding radar ring
      ctx.strokeStyle = withAlpha(palette.athleteRing, 0.7 - pulse * 0.45);
      ctx.lineWidth = Math.max(1.5, tilePx * 0.055);
      ctx.beginPath();
      ctx.arc(ax, ay, tilePx * (0.28 + pulse * 0.2), 0, Math.PI * 2);
      ctx.stroke();

      // Crisp architectural pin marker
      ctx.fillStyle = palette.athleteRing;
      ctx.beginPath();
      ctx.arc(ax, ay, Math.max(4.5, tilePx * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.athleteStroke;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = palette.athleteFill;
      ctx.beginPath();
      ctx.arc(ax, ay, Math.max(2, tilePx * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawRoutineClickPath(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  routinePathStationIds: readonly string[],
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  if (routinePathStationIds.length === 0) return;
  const { originX, originY, tilePx } = transform;
  const stationById = new Map(level.stations.map((s) => [s.id, s]));

  const nodes: Array<{ order: number; sx: number; sy: number }> = [];
  routinePathStationIds.forEach((id, idx) => {
    const st = stationById.get(id);
    if (!st) return;
    nodes.push({
      order: idx + 1,
      sx: originX + (st.x + 0.5) * tilePx,
      sy: originY + (st.y + 0.5) * tilePx,
    });
  });

  if (nodes.length === 0) return;

  ctx.save();
  // Connecting crisp dashed line with directional arrows
  if (nodes.length > 1) {
    ctx.strokeStyle = palette.routineLine;
    ctx.lineWidth = Math.max(1.8, tilePx * 0.06);
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    nodes.forEach((n, idx) => {
      if (idx === 0) ctx.moveTo(n.sx, n.sy);
      else ctx.lineTo(n.sx, n.sy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Numbered architectural sequence badges (`1`, `2`, `3`...)
  const badgeR = clamp(tilePx * 0.24, 7.5, 11);
  ctx.font = `700 ${Math.round(badgeR * 1.15)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const node of nodes) {
    const bx = node.sx + tilePx * 0.34;
    const by = node.sy - tilePx * 0.34;

    ctx.fillStyle = palette.routineBadgeBg;
    ctx.beginPath();
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.sheetBg;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = palette.routineBadgeText;
    ctx.fillText(String(node.order), bx, by + 0.5);
  }
  ctx.restore();
}

export function computeFlowRibbonMetrics(
  occurrences: number,
  maxOccurrences: number,
  tilePx: number,
): { weight: number; strokeWidth: number; glowWidth: number } {
  const safeMax = Math.max(1, maxOccurrences);
  const weight = clamp(occurrences / safeMax, 0, 1);
  const strokeWidth = Math.max(1.4, tilePx * (0.065 + weight * 0.22));
  const glowWidth = strokeWidth * 2.15;
  return { weight, strokeWidth, glowWidth };
}

function drawMuscleTerritoryHalos(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  territories: MuscleTerritoryOverlay,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  const { originX, originY, tilePx } = transform;
  let maxSets = 1;
  for (const station of level.stations) {
    const entry = territories[station.id];
    if (entry && entry.sets > maxSets) {
      maxSets = entry.sets;
    }
  }

  ctx.save();
  for (const station of level.stations) {
    const entry = territories[station.id];
    if (!entry || entry.sets <= 0) continue;
    const style = getMuscleTerritoryStyle(entry.muscleGroup, palette.theme);
    const ratio = clamp(entry.sets / maxSets, 0.2, 1);
    const cx = originX + (station.x + 0.5) * tilePx;
    const cy = originY + (station.y + 0.5) * tilePx;
    const radius = tilePx * (0.64 + ratio * 0.44);

    // Soft editorial zone tint halo
    ctx.fillStyle = style.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Crisp subtle dashed architectural zone ring
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = Math.max(0.9, tilePx * 0.032);
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawMuscleTerritoryTags(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  territories: MuscleTerritoryOverlay,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  compact: boolean,
): void {
  if (compact) return;
  const { originX, originY, tilePx } = transform;
  const fontSize = clamp(tilePx * 0.19, 7.5, 9);
  const tagH = fontSize + 3;

  ctx.save();
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const station of level.stations) {
    const entry = territories[station.id];
    if (!entry || entry.sets <= 0) continue;
    const style = getMuscleTerritoryStyle(entry.muscleGroup, palette.theme);
    const cx = originX + (station.x + 0.5) * tilePx;
    const tagBottom = originY + (station.y + 1) * tilePx;
    const tagTop = tagBottom - tagH;
    const maxW = Math.max(tilePx * 0.92, 26);
    const textW = Math.min(ctx.measureText(style.shortLabel).width, maxW - 6);
    const tagW = textW + 6;

    ctx.fillStyle = style.badgeBg;
    ctx.fillRect(cx - tagW * 0.5, tagTop, tagW, tagH);
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = 0.85;
    ctx.strokeRect(cx - tagW * 0.5, tagTop, tagW, tagH);
    ctx.fillStyle = style.badgeText;
    ctx.fillText(style.shortLabel, cx, tagTop + tagH * 0.5 + 0.5, maxW - 5);
  }
  ctx.restore();
}

function drawDesirePathFlowRibbons(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  ribbons: readonly DesirePathFlowRibbon[],
  transform: SingleLevelTransform,
  palette: TopDownPalette,
  compact: boolean,
): void {
  if (ribbons.length === 0) return;
  const { originX, originY, tilePx } = transform;
  const stationById = new Map<string, GymStation>(level.stations.map((s) => [s.id, s]));
  const firstConnector = level.connectors?.[0] ?? null;
  const maxOccurrences = ribbons.reduce((m, r) => Math.max(m, r.occurrences), 1);

  // Draw lighter arteries first so dominant traffic flows read cleanly on top
  const ordered = [...ribbons]
    .filter((r) => r.occurrences > 0)
    .sort((a, b) => a.occurrences - b.occurrences);

  let topCallout: {
    x: number;
    y: number;
    occurrences: number;
    colors: ReturnType<typeof sampleFlowRibbonColors>;
  } | null = null;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let idx = 0; idx < ordered.length; idx++) {
    const ribbon = ordered[idx];
    const fromSt = stationById.get(ribbon.fromStationId);
    const toSt = stationById.get(ribbon.toStationId);
    if (!fromSt && !toSt) continue;

    const { weight, strokeWidth, glowWidth } = computeFlowRibbonMetrics(
      ribbon.occurrences,
      maxOccurrences,
      tilePx,
    );
    const colors = sampleFlowRibbonColors(weight, palette.theme);

    let x1: number;
    let y1: number;
    let x2: number;
    let y2: number;

    if (fromSt && toSt && !ribbon.crossFloor) {
      x1 = originX + (fromSt.x + 0.5) * tilePx;
      y1 = originY + (fromSt.y + 0.5) * tilePx;
      x2 = originX + (toSt.x + 0.5) * tilePx;
      y2 = originY + (toSt.y + 0.5) * tilePx;
    } else if (firstConnector) {
      const anchor = fromSt ?? toSt;
      if (!anchor) continue;
      x1 = originX + (anchor.x + 0.5) * tilePx;
      y1 = originY + (anchor.y + 0.5) * tilePx;
      x2 = originX + (firstConnector.x + 0.5) * tilePx;
      y2 = originY + (firstConnector.y + 0.5) * tilePx;
    } else {
      continue;
    }

    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const side = idx % 2 === 0 ? 1 : -1;
    const bend = Math.min(tilePx * 1.65, dist * (0.18 + (idx % 3) * 0.05)) * side;
    const cpx = (x1 + x2) * 0.5 - (dy / dist) * bend;
    const cpy = (y1 + y2) * 0.5 + (dx / dist) * bend;

    // Soft warm amber-coral artery halo
    ctx.strokeStyle = colors.glow;
    ctx.lineWidth = glowWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    ctx.stroke();

    // Primary weighted desire-path ribbon
    ctx.strokeStyle = colors.core;
    ctx.lineWidth = strokeWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpx, cpy, x2, y2);
    ctx.stroke();

    // Anchor terminals
    const dotR = Math.max(1.8, strokeWidth * 0.48);
    ctx.fillStyle = colors.core;
    ctx.beginPath();
    ctx.arc(x1, y1, dotR, 0, Math.PI * 2);
    ctx.arc(x2, y2, dotR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle directional midpoint chevron along tangent (replaces cluttered pill boxes)
    const mx = 0.25 * x1 + 0.5 * cpx + 0.25 * x2;
    const my = 0.25 * y1 + 0.5 * cpy + 0.25 * y2;
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;

    if (dist > tilePx * 1.1) {
      const chevLen = clamp(strokeWidth * 1.25, 3, 6.5);
      const chevSpread = chevLen * 0.68;
      ctx.strokeStyle = palette.routeCore;
      ctx.lineWidth = Math.max(1.1, strokeWidth * 0.36);
      ctx.beginPath();
      ctx.moveTo(mx - ux * chevLen + nx * chevSpread, my - uy * chevLen + ny * chevSpread);
      ctx.lineTo(mx + ux * chevLen * 0.35, my + uy * chevLen * 0.35);
      ctx.lineTo(mx - ux * chevLen - nx * chevSpread, my - uy * chevLen - ny * chevSpread);
      ctx.stroke();
    } else {
      ctx.fillStyle = palette.routeCore;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.4, strokeWidth * 0.34), 0, Math.PI * 2);
      ctx.fill();
    }

    // Track only the single highest-traffic artery for one uncluttered callout
    if (!compact && dist > tilePx * 1.4 && (!topCallout || ribbon.occurrences >= topCallout.occurrences)) {
      const offset = strokeWidth + 9;
      topCallout = {
        x: mx + nx * offset * side,
        y: my + ny * offset * side,
        occurrences: ribbon.occurrences,
        colors,
      };
    }
  }

  if (topCallout) {
    drawPillBadge(
      ctx,
      topCallout.x,
      topCallout.y,
      `×${topCallout.occurrences}`,
      topCallout.colors.badgeBg,
      topCallout.colors.badgeText,
      topCallout.colors.core,
      clamp(tilePx * 0.2, 7.5, 9),
    );
  }

  ctx.restore();
}

function drawSelectionAndHover(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  selectedStationId: string | null | undefined,
  hoveredTile: { x: number; y: number; levelId: string } | null | undefined,
  transform: SingleLevelTransform,
  palette: TopDownPalette,
): void {
  const { originX, originY, tilePx } = transform;

  if (hoveredTile && hoveredTile.levelId === level.id) {
    const hx = originX + hoveredTile.x * tilePx;
    const hy = originY + hoveredTile.y * tilePx;
    ctx.fillStyle = palette.hoverFill;
    ctx.fillRect(hx, hy, tilePx, tilePx);
    ctx.strokeStyle = palette.hoverStroke;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(hx + 0.5, hy + 0.5, tilePx - 1, tilePx - 1);
  }

  if (selectedStationId) {
    const selected = level.stations.find((s) => s.id === selectedStationId);
    if (selected) {
      const sx = originX + selected.x * tilePx;
      const sy = originY + selected.y * tilePx;
      const pad = Math.max(2, tilePx * 0.08);
      const corner = Math.max(5, tilePx * 0.26);

      ctx.fillStyle = palette.selectionFill;
      ctx.fillRect(sx - pad, sy - pad, tilePx + pad * 2, tilePx + pad * 2);

      // Architectural registration corner brackets around selected station
      ctx.strokeStyle = palette.selectionStroke;
      ctx.lineWidth = Math.max(1.8, tilePx * 0.065);
      const x0 = sx - pad;
      const y0 = sy - pad;
      const x1 = sx + tilePx + pad;
      const y1 = sy + tilePx + pad;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + corner);
      ctx.lineTo(x0, y0);
      ctx.lineTo(x0 + corner, y0);

      ctx.moveTo(x1 - corner, y0);
      ctx.lineTo(x1, y0);
      ctx.lineTo(x1, y0 + corner);

      ctx.moveTo(x0, y1 - corner);
      ctx.lineTo(x0, y1);
      ctx.lineTo(x0 + corner, y1);

      ctx.moveTo(x1 - corner, y1);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 - corner);
      ctx.stroke();
    }
  }
}

function renderLevelContent(
  ctx: CanvasRenderingContext2D,
  level: GymLevel,
  transform: SingleLevelTransform,
  params: TopDownRenderParams,
  palette: TopDownPalette,
  drawExteriorApron: boolean,
): void {
  const timeSec = params.timeSec ?? 0;
  const reducedMotion = params.reducedMotion ?? false;
  const surroundings: SurroundingStyle =
    params.gym.theme?.surroundings ?? DEFAULT_GYM_THEME.surroundings ?? 'retail_carpark';

  if (drawExteriorApron && level.elevation === 0) {
    drawSiteApron(ctx, transform, surroundings, palette);
  } else {
    // Subtle architectural slab shadow for non-ground levels or all-floors tiles
    drawRectCastShadow(
      ctx,
      transform.originX,
      transform.originY,
      transform.gridW * transform.tilePx,
      transform.gridH * transform.tilePx,
      transform.tilePx * 0.4,
      palette,
    );
  }

  const floorMatrix = buildFloorMatrix(level);
  const compact = Boolean(params.allFloors) || transform.tilePx < 18;
  const hasUnderlayImage = Boolean(
    params.underlay?.image && params.underlay.image.complete && params.underlay.image.naturalWidth > 0,
  );

  // 1. Floor material tiles + full multi-lane lap pool + atrium void cutouts
  drawFloors(ctx, level, floorMatrix, transform, palette, timeSec, reducedMotion, hasUnderlayImage);

  // 1b. Unified 35° SE architectural cast shadows & interior wall ambient occlusion
  drawWallAoAndShadows(ctx, level, transform, palette);
  drawStationCastShadows(ctx, level, transform, palette, floorMatrix);

  // 2. Optional tracing underlay photo behind walls & equipment
  if (params.underlay && hasUnderlayImage) {
    drawTracingUnderlayImage(ctx, params.underlay, transform);
  }

  // 3. Understated room labels (hidden in compact / All Floors miniatures to avoid wall overlap)
  drawRoomLabels(ctx, level, transform, palette, compact);

  // 4. Smooth Solar Distance radial thermal heat blooms beneath equipment
  if (params.showHeatmap && params.projection) {
    drawHeatmapBlooms(
      ctx,
      level,
      params.projection,
      params.heatmapMetric ?? 'tonnage',
      transform,
      palette,
      Boolean(params.greyscale),
    );
  }

  // 4b. Optional architectural Muscle Territory zone tint halos beneath equipment
  if (params.showMuscleTerritories && params.muscleTerritories) {
    drawMuscleTerritoryHalos(ctx, level, params.muscleTerritories, transform, palette);
  }

  // 5. Thick architectural wall poche, glazing mullions & door-swing quarter arcs
  drawArchitecturalWallsAndDoors(ctx, level, transform, palette);

  // 6. Vertical connectors (stairs & elevator shafts)
  drawConnectors(ctx, params.gym, level, transform, palette, compact);

  // 6b. Aggregated Desire-Path Flow Ribbons showing frequent station-to-station arteries
  if (params.flowRibbons && params.flowRibbons.length > 0) {
    drawDesirePathFlowRibbons(ctx, level, params.flowRibbons, transform, palette, compact);
  }

  // 7. Orthographic architectural equipment symbols (all 31 StationKinds)
  for (const station of level.stations) {
    const cx = transform.originX + (station.x + 0.5) * transform.tilePx;
    const cy = transform.originY + (station.y + 0.5) * transform.tilePx;
    const insidePoolWater =
      station.y >= 0 &&
      station.y < floorMatrix.length &&
      station.x >= 0 &&
      station.x < (floorMatrix[0]?.length ?? 0) &&
      floorMatrix[station.y][station.x] === 'pool_water';
    drawStationSymbol(ctx, station, cx, cy, {
      palette,
      tilePx: transform.tilePx,
      variant: station.variant,
      timeSec,
      reducedMotion,
      insidePoolWater,
    });
  }

  // 7b. Compact Muscle Territory tags tucked along the bottom edge of station tiles
  if (params.showMuscleTerritories && params.muscleTerritories) {
    drawMuscleTerritoryTags(ctx, level, params.muscleTerritories, transform, palette, compact);
  }

  // 8. Peak-hour congestion rings
  if (params.congestion) {
    drawCongestionRings(ctx, level, params.congestion, transform, timeSec, reducedMotion);
  }

  // 9. Superset tether arcs & cross-floor warnings
  if (params.supersetArcs && params.supersetArcs.length > 0) {
    drawSupersetArcs(ctx, level, params.supersetArcs, transform, palette);
  }

  // 10. Luminous dotted workout route + transfer badges + active athlete marker
  if (params.replay) {
    drawWorkoutRoute(
      ctx,
      params.gym,
      level,
      params.replay,
      params.replayProgress,
      transform,
      palette,
      timeSec,
      reducedMotion,
    );
  }

  // 11. Routine builder numbered click-path
  if (params.routinePathStationIds && params.routinePathStationIds.length > 0) {
    drawRoutineClickPath(ctx, level, params.routinePathStationIds, transform, palette);
  }

  // 12. Selection brackets & tile hover frame
  drawSelectionAndHover(
    ctx,
    level,
    params.selectedStationId,
    params.hoveredTile,
    transform,
    palette,
  );

  // 13. Calibration line & pins on top so user can always read measurements
  if (params.underlay) {
    drawCalibrationOverlay(ctx, params.underlay, transform, palette);
  }
}

export function renderTopDownGym(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  params: TopDownRenderParams,
): void {
  const palette = TOPDOWN_PALETTES[params.theme];
  const { gym } = params;

  ctx.save();
  drawDraftingDesk(ctx, viewW, viewH, palette);

  const cityPart = gym.location ? `${gym.location.city}, ${gym.location.country}` : 'ARCHITECTURAL PLAN';

  if (params.allFloors && gym.levels.length > 0) {
    const layout = computeAllFloorsLayout({
      width: viewW,
      height: viewH,
      levels: gym.levels,
      zoom: params.zoom,
      panX: params.panX,
      panY: params.panY,
    });
    const refTilePx = layout.panels[0]?.transform.tilePx ?? 24;

    drawPresentationSheet(ctx, layout.sheetX, layout.sheetY, layout.sheetW, layout.sheetH, palette, {
      title: gym.name,
      subtitle: `${gym.levels.length} LEVELS · ${cityPart}`,
      tilePx: refTilePx,
    });

    // Sheet header strip in All Floors mode
    const inset = Math.max(10, Math.min(layout.sheetW, layout.sheetH) * 0.028);
    ctx.font = `700 ${clamp(layout.sheetW * 0.012, 8.5, 11.5)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = palette.inkSecondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `STACKED FLOORPLATE OVERVIEW — CLICK ANY LEVEL TO INSPECT`,
      layout.sheetX + inset + 2,
      layout.sheetY + inset + 11,
    );

    const levelsById = new Map(gym.levels.map((l) => [l.id, l]));
    for (const panel of layout.panels) {
      const level = levelsById.get(panel.levelId);
      if (!level) continue;
      const isActive = level.id === params.levelId;

      // Panel border & subtle header bar
      ctx.fillStyle = palette.sheetBg;
      ctx.fillRect(panel.panelX, panel.panelY, panel.panelW, panel.panelH);
      ctx.strokeStyle = isActive ? palette.selectionStroke : palette.sheetFrameSubtle;
      ctx.lineWidth = isActive ? 1.8 : 0.9;
      ctx.strokeRect(panel.panelX, panel.panelY, panel.panelW, panel.panelH);

      const pHeaderH = Math.max(18, Math.min(24, panel.panelH * 0.11));
      ctx.fillStyle = palette.sheetHeaderBg;
      ctx.fillRect(panel.panelX + 0.5, panel.panelY + 0.5, panel.panelW - 1, pHeaderH);
      ctx.strokeStyle = palette.sheetFrameSubtle;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(panel.panelX, panel.panelY + pHeaderH);
      ctx.lineTo(panel.panelX + panel.panelW, panel.panelY + pHeaderH);
      ctx.stroke();

      // Floor code badge + floor name
      const fSize = clamp(panel.panelW * 0.042, 8, 10.5);
      ctx.font = `700 ${fSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = isActive ? palette.selectionStroke : palette.inkPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `${panel.code}  ·  ${panel.name.toUpperCase()}`,
        panel.panelX + 8,
        panel.panelY + pHeaderH * 0.5,
        panel.panelW - 16,
      );

      // Clip inside panel and render floor content
      ctx.save();
      ctx.beginPath();
      ctx.rect(panel.panelX + 1, panel.panelY + pHeaderH + 1, panel.panelW - 2, panel.panelH - pHeaderH - 2);
      ctx.clip();
      renderLevelContent(ctx, level, panel.transform, params, palette, false);
      ctx.restore();
    }
  } else {
    const level = getLevelById(gym, params.levelId);
    const hasSiteApron =
      level.elevation === 0 && (gym.theme?.surroundings ?? 'retail_carpark') !== 'minimal';
    const transform = computeSingleLevelTransform({
      width: viewW,
      height: viewH,
      gridWidth: level.grid.width,
      gridHeight: level.grid.height,
      levelId: level.id,
      hasSiteApron,
      zoom: params.zoom,
      panX: params.panX,
      panY: params.panY,
    });

    drawPresentationSheet(
      ctx,
      transform.sheetX,
      transform.sheetY,
      transform.sheetW,
      transform.sheetH,
      palette,
      {
        title: `${gym.name} — ${level.code} ${level.name}`,
        subtitle: cityPart,
        tilePx: transform.tilePx,
      },
    );

    renderLevelContent(ctx, level, transform, params, palette, true);
  }

  // Optional luminance-preserving greyscale readability check
  if (params.greyscale) {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = palette.neutralGrey;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  ctx.restore();
}
