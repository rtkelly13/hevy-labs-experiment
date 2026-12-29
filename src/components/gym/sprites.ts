import type { FloorKind, GymStation } from '@/lib/gym/schema';
import type { AvatarFrameState } from '@/lib/gym/replay';
import type { CanvasThemePalette } from './palette';

export const TILE_W = 52;
export const TILE_H = 26;
export const FLOOR_DEPTH = 10;
export const WALL_HEIGHT = 74;

export interface ScreenPoint {
  sx: number;
  sy: number;
}

export function isoToScreen(
  gx: number,
  gy: number,
  originX: number,
  originY: number,
): ScreenPoint {
  return {
    sx: Math.round(originX + (gx - gy) * (TILE_W / 2)),
    sy: Math.round(originY + (gx + gy) * (TILE_H / 2)),
  };
}

export function screenToIso(
  sx: number,
  sy: number,
  originX: number,
  originY: number,
): { gx: number; gy: number } {
  const dx = sx - originX;
  const dy = sy - originY;
  const gx = Math.floor((dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2);
  const gy = Math.floor((dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2);
  return { gx, gy };
}

function drawPoly(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<[number, number]>,
  fill: string,
  stroke?: string,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(Math.round(points[0][0]) + 0.5, Math.round(points[0][1]) + 0.5);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(Math.round(points[i][0]) + 0.5, Math.round(points[i][1]) + 0.5);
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

export function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  d: number,
  h: number,
  colors: { top: string; left: string; right: string; stroke: string },
  alpha = 1,
) {
  const hw = Math.round(w / 2);
  const hd = Math.round(d / 2);
  const topY = cy - h;

  // Top face
  drawPoly(
    ctx,
    [
      [cx, topY - hd],
      [cx + hw, topY],
      [cx, topY + hd],
      [cx - hw, topY],
    ],
    colors.top,
    colors.stroke,
    alpha,
  );
  // Left face
  drawPoly(
    ctx,
    [
      [cx - hw, topY],
      [cx, topY + hd],
      [cx, cy + hd],
      [cx - hw, cy],
    ],
    colors.left,
    colors.stroke,
    alpha,
  );
  // Right face
  drawPoly(
    ctx,
    [
      [cx + hw, topY],
      [cx, topY + hd],
      [cx, cy + hd],
      [cx + hw, cy],
    ],
    colors.right,
    colors.stroke,
    alpha,
  );
}

export function drawRoomWalls(
  ctx: CanvasRenderingContext2D,
  gridW: number,
  gridH: number,
  originX: number,
  originY: number,
  p: CanvasThemePalette,
) {
  const topCorner = isoToScreen(0, 0, originX, originY);
  const rightCorner = isoToScreen(gridW, 0, originX, originY);
  const leftCorner = isoToScreen(0, gridH, originX, originY);

  // Back-left wall (along x = 0, y = 0..gridH)
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [topCorner.sx, topCorner.sy],
      [leftCorner.sx, leftCorner.sy],
      [leftCorner.sx, leftCorner.sy - WALL_HEIGHT],
    ],
    p.surfaceSunken,
    p.borderStrong,
  );

  // Back-left wall thickness lip
  drawPoly(
    ctx,
    [
      [topCorner.sx - 6, topCorner.sy - WALL_HEIGHT - 3],
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [leftCorner.sx, leftCorner.sy - WALL_HEIGHT],
      [leftCorner.sx - 6, leftCorner.sy - WALL_HEIGHT - 3],
    ],
    p.borderStrong,
    p.borderStrong,
  );

  // Back-right wall (along y = 0, x = 0..gridW)
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [rightCorner.sx, rightCorner.sy - WALL_HEIGHT],
      [rightCorner.sx, rightCorner.sy],
      [topCorner.sx, topCorner.sy],
    ],
    p.surfaceRaised,
    p.borderStrong,
  );

  // Back-right wall top cap
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [topCorner.sx + 6, topCorner.sy - WALL_HEIGHT - 3],
      [rightCorner.sx + 6, rightCorner.sy - WALL_HEIGHT - 3],
      [rightCorner.sx, rightCorner.sy - WALL_HEIGHT],
    ],
    p.borderStrong,
    p.borderStrong,
  );

  // Habbo baseboard accent strip on both walls
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - 8],
      [topCorner.sx, topCorner.sy],
      [leftCorner.sx, leftCorner.sy],
      [leftCorner.sx, leftCorner.sy - 8],
    ],
    p.borderDefault,
    p.borderStrong,
    0.55,
  );
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - 8],
      [rightCorner.sx, rightCorner.sy - 8],
      [rightCorner.sx, rightCorner.sy],
      [topCorner.sx, topCorner.sy],
    ],
    p.borderDefault,
    p.borderStrong,
    0.45,
  );

  // Subtle retro neon sign on back-right wall
  const midRight = isoToScreen(Math.max(1, gridW * 0.45), 0, originX, originY);
  drawPoly(
    ctx,
    [
      [midRight.sx - 28, midRight.sy - WALL_HEIGHT + 16],
      [midRight.sx + 28, midRight.sy - WALL_HEIGHT + 44],
      [midRight.sx + 28, midRight.sy - WALL_HEIGHT + 60],
      [midRight.sx - 28, midRight.sy - WALL_HEIGHT + 32],
    ],
    p.surfaceBase,
    p.accentPrimary,
  );
  drawPoly(
    ctx,
    [
      [midRight.sx - 22, midRight.sy - WALL_HEIGHT + 24],
      [midRight.sx + 22, midRight.sy - WALL_HEIGHT + 46],
      [midRight.sx + 22, midRight.sy - WALL_HEIGHT + 50],
      [midRight.sx - 22, midRight.sy - WALL_HEIGHT + 28],
    ],
    p.accentPrimary,
    undefined,
    0.85,
  );
}

export function drawFloorTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  kind: FloorKind,
  originX: number,
  originY: number,
  p: CanvasThemePalette,
  options: {
    showLeftSlab: boolean;
    showRightSlab: boolean;
    heatIntensity: number;
    heatColor: string;
    isHovered: boolean;
    isSelected: boolean;
    pulsePhase: number;
  },
) {
  if (kind === 'void') return;
  const { sx, sy } = isoToScreen(gx, gy, originX, originY);
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;
  const checker = (gx + gy) % 2 === 0;

  let fill = checker ? p.surfaceRaised : p.surfaceBase;
  let accentOverlay: string | null = null;
  let accentAlpha = 0;

  switch (kind) {
    case 'turf':
      fill = p.surfaceRaised;
      accentOverlay = p.paletteGreen;
      accentAlpha = checker ? 0.24 : 0.16;
      break;
    case 'wood':
      fill = p.surfaceRaised;
      accentOverlay = p.paletteOrange;
      accentAlpha = checker ? 0.22 : 0.15;
      break;
    case 'mat':
      fill = p.surfaceRaised;
      accentOverlay = p.paletteCyan;
      accentAlpha = checker ? 0.22 : 0.14;
      break;
    case 'concrete':
      fill = checker ? p.surfaceSunken : p.surfaceBase;
      break;
    case 'rubber':
    default:
      fill = checker ? p.surfaceRaised : p.surfaceBase;
      break;
  }

  const diamond: ReadonlyArray<[number, number]> = [
    [sx, sy],
    [sx + hw, sy + hh],
    [sx, sy + TILE_H],
    [sx - hw, sy + hh],
  ];

  drawPoly(ctx, diamond, fill, p.borderSubtle);
  if (accentOverlay) {
    drawPoly(ctx, diamond, accentOverlay, p.borderSubtle, accentAlpha);
  }

  // Turf yard stripes for crisp pixel-art texture
  if (kind === 'turf' && gx % 2 === 0) {
    ctx.save();
    ctx.strokeStyle = p.textPrimary;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - hw * 0.5, sy + hh * 0.5);
    ctx.lineTo(sx + hw * 0.5, sy + hh * 1.5);
    ctx.stroke();
    ctx.restore();
  }

  // Habbo floating floor slab edges on front boundaries
  if (options.showLeftSlab) {
    drawPoly(
      ctx,
      [
        [sx - hw, sy + hh],
        [sx, sy + TILE_H],
        [sx, sy + TILE_H + FLOOR_DEPTH],
        [sx - hw, sy + hh + FLOOR_DEPTH],
      ],
      p.surfaceSunken,
      p.borderStrong,
    );
  }
  if (options.showRightSlab) {
    drawPoly(
      ctx,
      [
        [sx + hw, sy + hh],
        [sx, sy + TILE_H],
        [sx, sy + TILE_H + FLOOR_DEPTH],
        [sx + hw, sy + hh + FLOOR_DEPTH],
      ],
      p.borderDefault,
      p.borderStrong,
    );
  }

  // Heatmap overlay glow
  if (options.heatIntensity > 0.02) {
    const pulseBoost = options.pulsePhase > 0 ? 0.12 * Math.sin(options.pulsePhase) : 0;
    const alpha = Math.min(0.75, 0.16 + options.heatIntensity * 0.48 + pulseBoost);
    drawPoly(ctx, diamond, options.heatColor, options.heatColor, alpha);
  }

  // Hover or selection cursor
  if (options.isHovered || options.isSelected) {
    drawPoly(
      ctx,
      diamond,
      options.isSelected ? p.accentPrimary : p.accentSecondary,
      options.isSelected ? p.accentPrimary : p.accentSecondary,
      options.isSelected ? 0.28 : 0.18,
    );
  }
}

function drawPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string,
) {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
  }
}

export function drawStationSprite(
  ctx: CanvasRenderingContext2D,
  station: GymStation,
  originX: number,
  originY: number,
  p: CanvasThemePalette,
  options: {
    ghost?: boolean;
    selected?: boolean;
    heatIntensity: number;
    heatColor: string;
    pulsePhase: number;
    isLivePulse: boolean;
  },
) {
  const { sx, sy } = isoToScreen(station.x, station.y, originX, originY);
  const cx = sx;
  const cy = sy + TILE_H / 2;
  const flip = station.rotation === 1 || station.rotation === 3 ? -1 : 1;
  const alpha = options.ghost ? 0.55 : 1;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Pulsing radar ring for recently-updated / live stations
  if (options.isLivePulse && options.heatIntensity > 0.15 && !options.ghost) {
    const ring = (options.pulsePhase % (Math.PI * 2)) / (Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = options.heatColor;
    ctx.globalAlpha = (1 - ring) * 0.75;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 10 + ring * 18, 5 + ring * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  switch (station.kind) {
    case 'power_rack': {
      // Base frame
      drawIsoBox(ctx, cx, cy + 2, 34, 17, 3, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // 4 upright steel columns
      const posts: ReadonlyArray<[number, number]> = [
        [cx - 13, cy - 3],
        [cx + 10, cy - 3],
        [cx - 3, cy - 8],
        [cx + 1, cy + 4],
      ];
      for (const [px, py] of posts) {
        drawPixelRect(ctx, px, py - 30, 3, 30, p.textSecondary, p.borderStrong);
      }
      // Top crossbar
      drawIsoBox(ctx, cx, cy - 28, 28, 14, 3, {
        top: p.accentPrimary,
        left: p.borderStrong,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha);
      // Loaded barbell on J-cups
      ctx.strokeStyle = p.textPrimary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 18 * flip, cy - 16);
      ctx.lineTo(cx + 18 * flip, cy - 8);
      ctx.stroke();
      drawPixelRect(ctx, cx - 18 * flip - 2, cy - 21, 5, 10, p.paletteRed, p.borderStrong);
      drawPixelRect(ctx, cx + 15 * flip - 2, cy - 13, 5, 10, p.paletteRed, p.borderStrong);
      break;
    }

    case 'bench_press': {
      // Flat bench pad
      drawIsoBox(ctx, cx, cy + 2, 28, 12, 7, {
        top: p.accentSecondary,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Uprights
      drawPixelRect(ctx, cx - 10 * flip, cy - 22, 3, 22, p.textSecondary, p.borderStrong);
      drawPixelRect(ctx, cx - 2 * flip, cy - 18, 3, 20, p.textSecondary, p.borderStrong);
      // Barbell across uprights
      ctx.strokeStyle = p.textPrimary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 16 * flip, cy - 21);
      ctx.lineTo(cx + 8 * flip, cy - 12);
      ctx.stroke();
      drawPixelRect(ctx, cx - 17 * flip, cy - 25, 4, 9, p.paletteBlue, p.borderStrong);
      drawPixelRect(ctx, cx + 6 * flip, cy - 16, 4, 9, p.paletteBlue, p.borderStrong);
      break;
    }

    case 'incline_bench': {
      // Lower seat
      drawIsoBox(ctx, cx + 4 * flip, cy + 3, 16, 10, 6, {
        top: p.accentTertiary,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Angled backrest
      drawPoly(
        ctx,
        [
          [cx - 12 * flip, cy - 16],
          [cx - 4 * flip, cy - 20],
          [cx + 6 * flip, cy - 4],
          [cx - 2 * flip, cy],
        ],
        p.accentTertiary,
        p.borderStrong,
        alpha,
      );
      // Pair of floor dumbbells beside bench
      drawPixelRect(ctx, cx - 14, cy + 2, 7, 4, p.textPrimary, p.borderStrong);
      drawPixelRect(ctx, cx + 8, cy + 4, 7, 4, p.textPrimary, p.borderStrong);
      break;
    }

    case 'deadlift_platform': {
      // Hardwood lifting platform slab
      drawIsoBox(ctx, cx, cy + 3, 42, 21, 3, {
        top: p.paletteOrange,
        left: p.borderStrong,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha * 0.85);
      // Floor barbell + large bumper plates
      ctx.strokeStyle = p.textPrimary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 15 * flip, cy - 4);
      ctx.lineTo(cx + 15 * flip, cy + 4);
      ctx.stroke();
      drawPixelRect(ctx, cx - 17 * flip, cy - 10, 5, 11, p.paletteYellow, p.borderStrong);
      drawPixelRect(ctx, cx + 12 * flip, cy - 2, 5, 11, p.paletteYellow, p.borderStrong);
      break;
    }

    case 'cable_tower': {
      // Twin weight stack columns
      drawIsoBox(ctx, cx - 8 * flip, cy, 12, 8, 34, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      drawIsoBox(ctx, cx + 8 * flip, cy + 4, 12, 8, 34, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Weight stack bricks
      for (let i = 0; i < 4; i++) {
        drawPixelRect(ctx, cx - 10 * flip, cy - 6 - i * 4, 5, 2, p.accentPrimary);
        drawPixelRect(ctx, cx + 6 * flip, cy - 2 - i * 4, 5, 2, p.accentPrimary);
      }
      // Top beam
      drawIsoBox(ctx, cx, cy - 30, 28, 8, 4, {
        top: p.accentPrimary,
        left: p.borderStrong,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha);
      break;
    }

    case 'lat_pulldown': {
      // Tall weight column
      drawIsoBox(ctx, cx - 7 * flip, cy - 2, 14, 10, 32, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Seat
      drawIsoBox(ctx, cx + 7 * flip, cy + 4, 12, 8, 8, {
        top: p.accentSecondary,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Pulldown bar overhead
      ctx.strokeStyle = p.accentPrimary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 4 * flip, cy - 31);
      ctx.lineTo(cx + 8 * flip, cy - 25);
      ctx.moveTo(cx + 2 * flip, cy - 24);
      ctx.lineTo(cx + 14 * flip, cy - 20);
      ctx.stroke();
      break;
    }

    case 'dumbbell_rack': {
      // Two-tier rack body
      drawIsoBox(ctx, cx, cy + 2, 34, 12, 12, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Row of pixel dumbbells
      for (let i = -2; i <= 2; i++) {
        const dx = cx + i * 5;
        const dy = cy - 11 + i * 2 * flip;
        drawPixelRect(ctx, dx - 2, dy, 4, 4, p.textPrimary, p.borderStrong);
      }
      break;
    }

    case 'kettlebell_zone': {
      // Rubber sub-mat
      drawIsoBox(ctx, cx, cy + 3, 30, 15, 2, {
        top: p.surfaceSunken,
        left: p.borderStrong,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha);
      // Trio of competition kettlebells (12kg, 16kg, 24kg)
      const bells: ReadonlyArray<[number, number, string, number]> = [
        [cx - 8, cy - 4, p.paletteCyan, 6],
        [cx + 1, cy - 7, p.paletteYellow, 7],
        [cx + 9, cy - 2, p.paletteGreen, 8],
      ];
      for (const [bx, by, color, size] of bells) {
        drawPixelRect(ctx, bx - size / 2, by - size, size, size, color, p.borderStrong);
        ctx.strokeStyle = p.textPrimary;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(Math.round(bx - size / 2 + 1) + 0.5, Math.round(by - size - 3) + 0.5, size - 2, 3);
      }
      break;
    }

    case 'pullup_rig': {
      // Left & right rig legs
      drawPixelRect(ctx, cx - 12, cy - 32, 3, 32, p.accentPrimary, p.borderStrong);
      drawPixelRect(ctx, cx + 10, cy - 26, 3, 32, p.accentPrimary, p.borderStrong);
      // High pull-up bar
      ctx.strokeStyle = p.textPrimary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 30);
      ctx.lineTo(cx + 12, cy - 24);
      ctx.stroke();
      // Hanging rings
      ctx.strokeStyle = p.paletteYellow;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 5, cy - 22, 4, 4);
      ctx.strokeRect(cx + 3, cy - 20, 4, 4);
      break;
    }

    case 'leg_press': {
      // Main sled base
      drawIsoBox(ctx, cx, cy + 2, 30, 16, 10, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Angled footplate + plates
      drawIsoBox(ctx, cx - 6 * flip, cy - 10, 14, 10, 14, {
        top: p.accentSecondary,
        left: p.paletteRed,
        right: p.borderStrong,
        stroke: p.borderStrong,
      }, alpha);
      break;
    }

    case 'treadmill': {
      // Running deck
      drawIsoBox(ctx, cx, cy + 3, 32, 15, 4, {
        top: p.surfaceSunken,
        left: p.borderDefault,
        right: p.borderStrong,
        stroke: p.borderStrong,
      }, alpha);
      // Console upright + glowing display
      drawPixelRect(ctx, cx - 10 * flip, cy - 22, 4, 22, p.textSecondary, p.borderStrong);
      drawIsoBox(ctx, cx - 8 * flip, cy - 19, 14, 8, 7, {
        top: p.intentInfo,
        left: p.borderStrong,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha);
      break;
    }

    case 'ab_mat': {
      drawIsoBox(ctx, cx, cy + 3, 30, 14, 2, {
        top: p.paletteTeal,
        left: p.borderStrong,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha);
      // Pixel ab wheel resting on mat
      drawPixelRect(ctx, cx - 2, cy - 4, 4, 6, p.accentPrimary, p.borderStrong);
      ctx.strokeStyle = p.textPrimary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 1);
      ctx.lineTo(cx + 6, cy - 1);
      ctx.stroke();
      break;
    }

    case 'front_desk': {
      drawIsoBox(ctx, cx, cy + 2, 34, 16, 16, {
        top: p.surfaceRaised,
        left: p.accentPrimary,
        right: p.borderDefault,
        stroke: p.borderStrong,
      }, alpha);
      // Retro monitor on desk
      drawPixelRect(ctx, cx - 4, cy - 24, 9, 7, p.intentInfo, p.borderStrong);
      break;
    }

    case 'water_cooler': {
      drawIsoBox(ctx, cx, cy + 2, 14, 10, 16, {
        top: p.surfaceRaised,
        left: p.borderDefault,
        right: p.surfaceSunken,
        stroke: p.borderStrong,
      }, alpha);
      // Blue water jug on top
      drawIsoBox(ctx, cx, cy - 14, 10, 8, 10, {
        top: p.paletteCyan,
        left: p.intentInfo,
        right: p.paletteBlue,
        stroke: p.borderStrong,
      }, alpha);
      break;
    }

    case 'potted_plant': {
      drawIsoBox(ctx, cx, cy + 2, 12, 8, 9, {
        top: p.paletteOrange,
        left: p.paletteRed,
        right: p.borderStrong,
        stroke: p.borderStrong,
      }, alpha);
      // Pixel foliage blocks
      drawPixelRect(ctx, cx - 7, cy - 18, 6, 8, p.paletteGreen, p.borderStrong);
      drawPixelRect(ctx, cx + 1, cy - 20, 6, 10, p.intentSuccess, p.borderStrong);
      drawPixelRect(ctx, cx - 3, cy - 24, 7, 8, p.paletteGreen, p.borderStrong);
      break;
    }

    case 'mirror_wall': {
      drawIsoBox(ctx, cx, cy + 2, 24, 5, 32, {
        top: p.borderStrong,
        left: p.paletteCyan,
        right: p.surfaceRaised,
        stroke: p.borderStrong,
      }, alpha * 0.9);
      break;
    }
  }

  // Selection frame pill above selected station
  if (options.selected && !options.ghost) {
    const label = station.label ?? station.kind.replace(/_/g, ' ').toUpperCase();
    ctx.font = 'bold 10px monospace';
    const textW = Math.ceil(ctx.measureText(label).width);
    const boxW = textW + 10;
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(cy - 48);
    drawPixelRect(ctx, bx, by, boxW, 16, p.accentPrimary, p.borderStrong);
    ctx.fillStyle = p.textInverse;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, by + 8);
  }

  ctx.restore();
}

export function drawPixelAvatar(
  ctx: CanvasRenderingContext2D,
  avatar: AvatarFrameState,
  originX: number,
  originY: number,
  p: CanvasThemePalette,
  animTimeMs: number,
) {
  const { sx, sy } = isoToScreen(avatar.x, avatar.y, originX, originY);
  const cx = sx;
  const cy = sy + TILE_H / 2;

  const stride = avatar.mode === 'walk' ? Math.sin(animTimeMs / 95) * 2.5 : 0;
  const bob = avatar.mode === 'train' ? Math.abs(Math.sin(animTimeMs / 180)) * 3 : Math.abs(stride) * 0.4;

  ctx.save();
  // Ground shadow
  ctx.fillStyle = p.borderStrong;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const yOffset = Math.round(bob);

  // Legs
  drawPixelRect(ctx, cx - 4, cy - 6 - Math.round(stride), 3, 8, p.borderStrong);
  drawPixelRect(ctx, cx + 1, cy - 6 + Math.round(stride), 3, 8, p.borderStrong);

  // Torso (gym singlet in accentSecondary)
  drawPixelRect(ctx, cx - 5, cy - 17 - yOffset, 10, 11, p.accentSecondary, p.borderStrong);

  // Head
  drawPixelRect(ctx, cx - 5, cy - 27 - yOffset, 10, 10, p.paletteYellow, p.borderStrong);
  // Headband
  drawPixelRect(ctx, cx - 5, cy - 25 - yOffset, 10, 3, p.accentPrimary);

  // Eyes (facing direction)
  const eyeShift = avatar.facingLeft ? -2 : 1;
  drawPixelRect(ctx, cx - 2 + eyeShift, cy - 21 - yOffset, 2, 2, p.borderStrong);
  drawPixelRect(ctx, cx + 2 + eyeShift, cy - 21 - yOffset, 2, 2, p.borderStrong);

  // Animated barbell overhead when training
  if (avatar.mode === 'train') {
    const liftY = cy - 32 - Math.round(Math.abs(Math.sin(animTimeMs / 210)) * 6);
    ctx.strokeStyle = p.textPrimary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, liftY);
    ctx.lineTo(cx + 12, liftY);
    ctx.stroke();
    drawPixelRect(ctx, cx - 14, liftY - 3, 3, 6, p.accentPrimary, p.borderStrong);
    drawPixelRect(ctx, cx + 11, liftY - 3, 3, 6, p.accentPrimary, p.borderStrong);
  }

  // Habbo-style pixel speech bubble
  if (avatar.speechBubble) {
    const text =
      avatar.speechBubble.length > 34
        ? `${avatar.speechBubble.slice(0, 33)}…`
        : avatar.speechBubble;
    ctx.font = 'bold 10px monospace';
    const textW = Math.ceil(ctx.measureText(text).width);
    const boxW = textW + 12;
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(cy - 56 - yOffset);
    drawPixelRect(ctx, bx, by, boxW, 18, p.surfaceBase, p.borderStrong);
    // Speech pointer triangle
    drawPixelRect(ctx, cx - 2, by + 18, 4, 3, p.borderStrong);
    ctx.fillStyle = p.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, by + 9);
  }

  ctx.restore();
}
