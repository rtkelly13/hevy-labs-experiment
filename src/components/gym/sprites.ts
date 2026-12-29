import type { AvatarFrameState } from '@/lib/gym/replay';
import type { FloorKind, GymStation } from '@/lib/gym/schema';
import type { GymWorldPalette } from './palette';

export const TILE_W = 52;
export const TILE_H = 26;
export const FLOOR_DEPTH = 10;
export const WALL_HEIGHT = 78;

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
  p: GymWorldPalette,
) {
  const topCorner = isoToScreen(0, 0, originX, originY);
  const rightCorner = isoToScreen(gridW, 0, originX, originY);
  const leftCorner = isoToScreen(0, gridH, originX, originY);

  // Back-left wall (shaded warm plaster)
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [topCorner.sx, topCorner.sy],
      [leftCorner.sx, leftCorner.sy],
      [leftCorner.sx, leftCorner.sy - WALL_HEIGHT],
    ],
    p.wallLeft,
    p.outline,
  );

  // Back-left wall thickness cap
  drawPoly(
    ctx,
    [
      [topCorner.sx - 7, topCorner.sy - WALL_HEIGHT - 4],
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [leftCorner.sx, leftCorner.sy - WALL_HEIGHT],
      [leftCorner.sx - 7, leftCorner.sy - WALL_HEIGHT - 4],
    ],
    p.wallCap,
    p.outline,
  );
  // Left cut-edge thickness
  drawPoly(
    ctx,
    [
      [leftCorner.sx - 7, leftCorner.sy - WALL_HEIGHT - 4],
      [leftCorner.sx, leftCorner.sy - WALL_HEIGHT],
      [leftCorner.sx, leftCorner.sy + FLOOR_DEPTH],
      [leftCorner.sx - 7, leftCorner.sy + FLOOR_DEPTH - 4],
    ],
    p.slabRight,
    p.outline,
  );

  // Back-right wall (lit warm plaster)
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [rightCorner.sx, rightCorner.sy - WALL_HEIGHT],
      [rightCorner.sx, rightCorner.sy],
      [topCorner.sx, topCorner.sy],
    ],
    p.wallRight,
    p.outline,
  );

  // Back-right wall top cap
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - WALL_HEIGHT],
      [topCorner.sx + 7, topCorner.sy - WALL_HEIGHT - 4],
      [rightCorner.sx + 7, rightCorner.sy - WALL_HEIGHT - 4],
      [rightCorner.sx, rightCorner.sy - WALL_HEIGHT],
    ],
    p.wallCap,
    p.outline,
  );
  // Right cut-edge thickness
  drawPoly(
    ctx,
    [
      [rightCorner.sx, rightCorner.sy - WALL_HEIGHT],
      [rightCorner.sx + 7, rightCorner.sy - WALL_HEIGHT - 4],
      [rightCorner.sx + 7, rightCorner.sy + FLOOR_DEPTH - 4],
      [rightCorner.sx, rightCorner.sy + FLOOR_DEPTH],
    ],
    p.slabLeft,
    p.outline,
  );

  // Warm wood baseboard trim on both walls
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - 9],
      [topCorner.sx, topCorner.sy],
      [leftCorner.sx, leftCorner.sy],
      [leftCorner.sx, leftCorner.sy - 9],
    ],
    p.wallBaseboard,
    p.outline,
  );
  drawPoly(
    ctx,
    [
      [topCorner.sx, topCorner.sy - 9],
      [rightCorner.sx, rightCorner.sy - 9],
      [rightCorner.sx, rightCorner.sy],
      [topCorner.sx, topCorner.sy],
    ],
    p.wallBaseboard,
    p.outline,
  );

  // Classic sunlit gym window on back-left wall
  const winAnchor = isoToScreen(0, Math.max(1.5, gridH * 0.42), originX, originY);
  const wx = winAnchor.sx;
  const wy = winAnchor.sy - WALL_HEIGHT + 16;
  drawPoly(
    ctx,
    [
      [wx + 22, wy - 11],
      [wx - 22, wy + 11],
      [wx - 22, wy + 39],
      [wx + 22, wy + 17],
    ],
    p.windowFrame,
    p.outline,
  );
  drawPoly(
    ctx,
    [
      [wx + 18, wy - 6],
      [wx - 18, wy + 12],
      [wx - 18, wy + 34],
      [wx + 18, wy + 16],
    ],
    p.windowSky,
    p.outline,
  );
  // Diagonal glass reflection streak + window mullion
  drawPoly(
    ctx,
    [
      [wx + 10, wy - 2],
      [wx + 2, wy + 2],
      [wx - 8, wy + 29],
      [wx, wy + 25],
    ],
    p.windowSheen,
    undefined,
    0.7,
  );
  ctx.strokeStyle = p.windowFrame;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wx, wy + 3);
  ctx.lineTo(wx, wy + 25);
  ctx.stroke();

  // Retro framed gym poster + pixel banner on back-right wall
  const posterAnchor = isoToScreen(Math.max(1.8, gridW * 0.44), 0, originX, originY);
  const px = posterAnchor.sx;
  const py = posterAnchor.sy - WALL_HEIGHT + 18;
  drawPoly(
    ctx,
    [
      [px - 26, py - 13],
      [px + 26, py + 13],
      [px + 26, py + 37],
      [px - 26, py + 11],
    ],
    p.posterBg,
    p.outline,
  );
  drawPoly(
    ctx,
    [
      [px - 20, py - 5],
      [px + 20, py + 15],
      [px + 20, py + 23],
      [px - 20, py + 3],
    ],
    p.posterAccent,
  );
}

export function drawFloorTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  kind: FloorKind,
  originX: number,
  originY: number,
  p: GymWorldPalette,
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

  let fill = checker ? p.rubberA : p.rubberB;
  let edge = p.outlineSoft;

  switch (kind) {
    case 'turf':
      fill = checker ? p.turfA : p.turfB;
      edge = p.leafDark;
      break;
    case 'wood':
      fill = checker ? p.woodA : p.woodB;
      edge = p.woodGrain;
      break;
    case 'mat':
      fill = checker ? p.matA : p.matB;
      edge = p.outlineSoft;
      break;
    case 'concrete':
      fill = checker ? p.concreteA : p.concreteB;
      edge = p.slabLeft;
      break;
    case 'pool_water':
      fill = checker ? p.poolWaterA : p.poolWaterB;
      edge = p.waterJugSide;
      break;
    case 'pool_deck':
      fill = checker ? p.poolDeckA : p.poolDeckB;
      edge = p.outlineSoft;
      break;
    case 'sauna_wood':
      fill = checker ? p.saunaWoodA : p.saunaWoodB;
      edge = p.woodGrain;
      break;
    case 'wet_tile':
      fill = checker ? p.wetTileA : p.wetTileB;
      edge = p.outlineSoft;
      break;
    case 'tile':
      fill = checker ? p.tileA : p.tileB;
      edge = p.outlineSoft;
      break;
    case 'rubber':
    default:
      fill = checker ? p.rubberA : p.rubberB;
      edge = p.outlineSoft;
      break;
  }

  const diamond: ReadonlyArray<[number, number]> = [
    [sx, sy],
    [sx + hw, sy + hh],
    [sx, sy + TILE_H],
    [sx - hw, sy + hh],
  ];

  drawPoly(ctx, diamond, fill, edge);

  // Subtle pixel textures per floor material
  if (kind === 'rubber') {
    ctx.fillStyle = p.rubberSpeck;
    ctx.fillRect(sx - 6, sy + 11, 2, 1);
    ctx.fillRect(sx + 5, sy + 14, 2, 1);
    if (checker) ctx.fillRect(sx - 1, sy + 17, 2, 1);
  } else if (kind === 'turf' && gx % 2 === 0) {
    ctx.save();
    ctx.strokeStyle = p.turfLine;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - hw * 0.45, sy + hh * 0.55);
    ctx.lineTo(sx + hw * 0.45, sy + hh * 1.45);
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'wood') {
    ctx.save();
    ctx.strokeStyle = p.woodGrain;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - hw * 0.5, sy + hh * 1.5);
    ctx.lineTo(sx + hw * 0.5, sy + hh * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // floating floor thickness slabs
  if (options.showLeftSlab) {
    drawPoly(
      ctx,
      [
        [sx - hw, sy + hh],
        [sx, sy + TILE_H],
        [sx, sy + TILE_H + FLOOR_DEPTH],
        [sx - hw, sy + hh + FLOOR_DEPTH],
      ],
      p.slabLeft,
      p.outline,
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
      p.slabRight,
      p.outline,
    );
  }

  // Thermal heatmap tile wash
  if (options.heatIntensity > 0.02) {
    const pulseBoost = options.pulsePhase > 0 ? 0.12 * Math.sin(options.pulsePhase) : 0;
    const alpha = Math.min(0.76, 0.2 + options.heatIntensity * 0.48 + pulseBoost);
    drawPoly(ctx, diamond, options.heatColor, options.heatColor, alpha);
  }

  // Hover or selection highlight
  if (options.isHovered || options.isSelected) {
    const color = options.isSelected ? p.cursorSelect : p.cursorHover;
    drawPoly(ctx, diamond, color, color, options.isSelected ? 0.32 : 0.22);
  }
}

export function drawStationSprite(
  ctx: CanvasRenderingContext2D,
  station: GymStation,
  originX: number,
  originY: number,
  p: GymWorldPalette,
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

  // Soft ground contact shadow for depth
  if (!options.ghost && station.kind !== 'ab_mat' && station.kind !== 'deadlift_platform') {
    ctx.save();
    ctx.fillStyle = p.shadow;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pulsing live ring when recency / live mode is active
  if (options.isLivePulse && options.heatIntensity > 0.15 && !options.ghost) {
    const ring = (options.pulsePhase % (Math.PI * 2)) / (Math.PI * 2);
    ctx.save();
    ctx.strokeStyle = options.heatColor;
    ctx.globalAlpha = (1 - ring) * 0.85;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 10 + ring * 18, 5 + ring * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  switch (station.kind) {
    case 'power_rack': {
      drawIsoBox(ctx, cx, cy + 3, 34, 17, 3, {
        top: p.ironTop,
        left: p.ironLeft,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      const posts: ReadonlyArray<[number, number]> = [
        [cx - 13, cy - 2],
        [cx + 10, cy - 2],
        [cx - 3, cy - 7],
        [cx + 1, cy + 5],
      ];
      for (const [px, py] of posts) {
        drawPixelRect(ctx, px, py - 31, 3, 31, p.ironTop, p.outline);
        drawPixelRect(ctx, px, py - 30, 1, 29, p.steelMid);
      }
      drawIsoBox(ctx, cx, cy - 29, 28, 14, 3, {
        top: p.steelLight,
        left: p.ironTop,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      // Chrome barbell + red 25kg IWF plates
      ctx.strokeStyle = p.steelLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 18 * flip, cy - 16);
      ctx.lineTo(cx + 18 * flip, cy - 8);
      ctx.stroke();
      drawPixelRect(ctx, cx - 19 * flip - 1, cy - 21, 5, 11, p.plateRed, p.outline);
      drawPixelRect(ctx, cx + 14 * flip - 1, cy - 13, 5, 11, p.plateRed, p.outline);
      break;
    }

    case 'bench_press': {
      drawIsoBox(ctx, cx, cy + 2, 28, 12, 7, {
        top: p.leatherTop,
        left: p.leatherSide,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      drawPixelRect(ctx, cx - 10 * flip, cy - 22, 3, 22, p.steelMid, p.outline);
      drawPixelRect(ctx, cx - 2 * flip, cy - 18, 3, 20, p.steelMid, p.outline);
      ctx.strokeStyle = p.steelLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 16 * flip, cy - 21);
      ctx.lineTo(cx + 8 * flip, cy - 12);
      ctx.stroke();
      // Blue 20kg Olympic plates
      drawPixelRect(ctx, cx - 17 * flip, cy - 25, 4, 10, p.plateBlue, p.outline);
      drawPixelRect(ctx, cx + 6 * flip, cy - 16, 4, 10, p.plateBlue, p.outline);
      break;
    }

    case 'incline_bench': {
      drawIsoBox(ctx, cx + 4 * flip, cy + 3, 16, 10, 6, {
        top: p.leatherTop,
        left: p.leatherSide,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      drawPoly(
        ctx,
        [
          [cx - 12 * flip, cy - 16],
          [cx - 4 * flip, cy - 20],
          [cx + 6 * flip, cy - 4],
          [cx - 2 * flip, cy],
        ],
        p.leatherTop,
        p.outline,
        alpha,
      );
      drawPixelRect(ctx, cx - 14, cy + 2, 7, 4, p.ironTop, p.outline);
      drawPixelRect(ctx, cx + 8, cy + 4, 7, 4, p.ironTop, p.outline);
      break;
    }

    case 'deadlift_platform': {
      // Maple center + dark rubber outer strips
      drawIsoBox(ctx, cx, cy + 3, 44, 22, 3, {
        top: p.rubberA,
        left: p.ironLeft,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      drawIsoBox(ctx, cx, cy + 2, 24, 18, 3, {
        top: p.woodA,
        left: p.woodGrain,
        right: p.woodB,
        stroke: p.outline,
      }, alpha);
      ctx.strokeStyle = p.steelLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 16 * flip, cy - 4);
      ctx.lineTo(cx + 16 * flip, cy + 4);
      ctx.stroke();
      // Yellow 15kg + Red 25kg plates
      drawPixelRect(ctx, cx - 18 * flip, cy - 10, 5, 11, p.plateYellow, p.outline);
      drawPixelRect(ctx, cx + 13 * flip, cy - 2, 5, 11, p.plateYellow, p.outline);
      break;
    }

    case 'cable_tower': {
      drawIsoBox(ctx, cx - 8 * flip, cy, 12, 8, 34, {
        top: p.steelLight,
        left: p.ironTop,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      drawIsoBox(ctx, cx + 8 * flip, cy + 4, 12, 8, 34, {
        top: p.steelLight,
        left: p.ironTop,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      for (let i = 0; i < 4; i++) {
        drawPixelRect(ctx, cx - 10 * flip, cy - 6 - i * 4, 5, 2, p.plateYellow);
        drawPixelRect(ctx, cx + 6 * flip, cy - 2 - i * 4, 5, 2, p.plateYellow);
      }
      drawIsoBox(ctx, cx, cy - 30, 28, 8, 4, {
        top: p.steelLight,
        left: p.steelMid,
        right: p.steelDark,
        stroke: p.outline,
      }, alpha);
      break;
    }

    case 'lat_pulldown': {
      drawIsoBox(ctx, cx - 7 * flip, cy - 2, 14, 10, 32, {
        top: p.steelLight,
        left: p.ironTop,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      drawIsoBox(ctx, cx + 7 * flip, cy + 4, 12, 8, 8, {
        top: p.leatherTop,
        left: p.leatherSide,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      ctx.strokeStyle = p.steelLight;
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
      drawIsoBox(ctx, cx, cy + 2, 34, 12, 12, {
        top: p.ironTop,
        left: p.ironLeft,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      for (let i = -2; i <= 2; i++) {
        const dx = cx + i * 5;
        const dy = cy - 11 + i * 2 * flip;
        drawPixelRect(ctx, dx - 2, dy, 4, 4, p.steelLight, p.outline);
      }
      break;
    }

    case 'kettlebell_zone': {
      drawIsoBox(ctx, cx, cy + 3, 30, 15, 2, {
        top: p.rubberB,
        left: p.ironLeft,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      const bells: ReadonlyArray<[number, number, string, number]> = [
        [cx - 8, cy - 4, p.kbBlue, 6],
        [cx + 1, cy - 7, p.kbYellow, 7],
        [cx + 9, cy - 2, p.kbGreen, 8],
      ];
      for (const [bx, by, color, size] of bells) {
        drawPixelRect(ctx, bx - size / 2, by - size, size, size, color, p.outline);
        // Glossy pixel highlight
        drawPixelRect(ctx, bx - size / 2 + 1, by - size + 1, 2, 2, p.waterWhite);
        ctx.strokeStyle = p.steelLight;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          Math.round(bx - size / 2 + 1) + 0.5,
          Math.round(by - size - 3) + 0.5,
          size - 2,
          3,
        );
      }
      break;
    }

    case 'pullup_rig': {
      drawPixelRect(ctx, cx - 12, cy - 33, 3, 33, p.ironTop, p.outline);
      drawPixelRect(ctx, cx + 10, cy - 27, 3, 33, p.ironTop, p.outline);
      ctx.strokeStyle = p.steelLight;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 31);
      ctx.lineTo(cx + 12, cy - 25);
      ctx.stroke();
      // Wooden gymnastic rings
      ctx.strokeStyle = p.woodA;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 5, cy - 23, 4, 4);
      ctx.strokeRect(cx + 3, cy - 21, 4, 4);
      break;
    }

    case 'leg_press': {
      drawIsoBox(ctx, cx, cy + 2, 30, 16, 10, {
        top: p.steelMid,
        left: p.ironLeft,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      drawIsoBox(ctx, cx - 6 * flip, cy - 10, 14, 10, 14, {
        top: p.leatherTop,
        left: p.plateGreen,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      break;
    }

    case 'treadmill': {
      drawIsoBox(ctx, cx, cy + 3, 32, 15, 4, {
        top: p.ironLeft,
        left: p.ironRight,
        right: p.outline,
        stroke: p.outline,
      }, alpha);
      drawPixelRect(ctx, cx - 10 * flip, cy - 22, 4, 22, p.steelMid, p.outline);
      drawIsoBox(ctx, cx - 8 * flip, cy - 19, 14, 8, 7, {
        top: p.screenGlow,
        left: p.ironTop,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      break;
    }

    case 'ab_mat': {
      drawIsoBox(ctx, cx, cy + 3, 30, 14, 2, {
        top: p.matA,
        left: p.matB,
        right: p.outlineSoft,
        stroke: p.outline,
      }, alpha);
      drawPixelRect(ctx, cx - 2, cy - 4, 4, 6, p.plateRed, p.outline);
      ctx.strokeStyle = p.steelLight;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 1);
      ctx.lineTo(cx + 6, cy - 1);
      ctx.stroke();
      break;
    }

    case 'front_desk': {
      drawIsoBox(ctx, cx, cy + 2, 34, 16, 16, {
        top: p.deskWoodTop,
        left: p.deskWoodLeft,
        right: p.deskWoodRight,
        stroke: p.outline,
      }, alpha);
      drawPixelRect(ctx, cx - 4, cy - 24, 9, 7, p.screenGlow, p.outline);
      break;
    }

    case 'water_cooler': {
      drawIsoBox(ctx, cx, cy + 2, 14, 10, 16, {
        top: p.waterWhite,
        left: p.steelLight,
        right: p.steelMid,
        stroke: p.outline,
      }, alpha);
      drawIsoBox(ctx, cx, cy - 14, 10, 8, 10, {
        top: p.waterJugTop,
        left: p.waterJugSide,
        right: p.kbBlue,
        stroke: p.outline,
      }, alpha);
      break;
    }

    case 'potted_plant': {
      drawIsoBox(ctx, cx, cy + 2, 12, 8, 9, {
        top: p.potTop,
        left: p.potSide,
        right: p.deskWoodRight,
        stroke: p.outline,
      }, alpha);
      drawPixelRect(ctx, cx - 7, cy - 18, 6, 8, p.leafMid, p.outline);
      drawPixelRect(ctx, cx + 1, cy - 20, 6, 10, p.leafBright, p.outline);
      drawPixelRect(ctx, cx - 3, cy - 25, 7, 8, p.leafMid, p.outline);
      drawPixelRect(ctx, cx - 2, cy - 24, 3, 3, p.leafBright);
      break;
    }

    case 'mirror_wall': {
      drawIsoBox(ctx, cx, cy + 2, 24, 5, 32, {
        top: p.deskWoodLeft,
        left: p.mirrorGlass,
        right: p.steelMid,
        stroke: p.outline,
      }, alpha);
      // Specular mirror diagonal flash
      drawPoly(
        ctx,
        [
          [cx - 8, cy - 24],
          [cx - 2, cy - 21],
          [cx - 7, cy - 5],
          [cx - 11, cy - 8],
        ],
        p.mirrorSheen,
        undefined,
        0.75 * alpha,
      );
      break;
    }

    default: {
      drawIsoBox(ctx, cx, cy + 2, 26, 12, 12, {
        top: p.steelMid,
        left: p.ironLeft,
        right: p.ironRight,
        stroke: p.outline,
      }, alpha);
      break;
    }
  }

  // Crisp classic station label pill on selection
  if (options.selected && !options.ghost) {
    const label = station.label ?? station.kind.replace(/_/g, ' ').toUpperCase();
    ctx.font = 'bold 10px monospace';
    const textW = Math.ceil(ctx.measureText(label).width);
    const boxW = textW + 10;
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(cy - 50);
    drawPixelRect(ctx, bx, by, boxW, 16, p.bubbleBg, p.outline);
    ctx.fillStyle = p.bubbleText;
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
  p: GymWorldPalette,
  animTimeMs: number,
) {
  const { sx, sy } = isoToScreen(avatar.x, avatar.y, originX, originY);
  const cx = sx;
  const cy = sy + TILE_H / 2;

  const stride = avatar.mode === 'walk' ? Math.sin(animTimeMs / 95) * 2.5 : 0;
  const bob =
    avatar.mode === 'train'
      ? Math.abs(Math.sin(animTimeMs / 180)) * 3
      : Math.abs(stride) * 0.4;

  ctx.save();
  // Ground shadow
  ctx.fillStyle = p.shadow;
  ctx.globalAlpha = 0.38;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const yOffset = Math.round(bob);

  // Legs + white trainers
  drawPixelRect(ctx, cx - 4, cy - 6 - Math.round(stride), 3, 6, p.shorts, p.outline);
  drawPixelRect(ctx, cx - 4, cy - Math.round(stride), 3, 2, p.shoe, p.outline);
  drawPixelRect(ctx, cx + 1, cy - 6 + Math.round(stride), 3, 6, p.shorts, p.outline);
  drawPixelRect(ctx, cx + 1, cy + Math.round(stride), 3, 2, p.shoe, p.outline);

  // Torso (blue athletic tank + skin shoulders)
  drawPixelRect(ctx, cx - 5, cy - 17 - yOffset, 10, 11, p.shirt, p.outline);
  drawPixelRect(ctx, cx - 6, cy - 15 - yOffset, 2, 6, p.skin, p.outline);
  drawPixelRect(ctx, cx + 4, cy - 15 - yOffset, 2, 6, p.skin, p.outline);

  // Head + hair + sweatband
  drawPixelRect(ctx, cx - 5, cy - 27 - yOffset, 10, 10, p.skin, p.outline);
  drawPixelRect(ctx, cx - 5, cy - 29 - yOffset, 10, 3, p.hair, p.outline);
  drawPixelRect(ctx, cx - 5, cy - 26 - yOffset, 10, 2, p.headband);

  // Eyes
  const eyeShift = avatar.facingLeft ? -2 : 1;
  drawPixelRect(ctx, cx - 2 + eyeShift, cy - 22 - yOffset, 2, 2, p.outline);
  drawPixelRect(ctx, cx + 2 + eyeShift, cy - 22 - yOffset, 2, 2, p.outline);

  // Overhead barbell bounce when training
  if (avatar.mode === 'train') {
    const liftY = cy - 33 - Math.round(Math.abs(Math.sin(animTimeMs / 210)) * 6);
    ctx.strokeStyle = p.steelLight;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, liftY);
    ctx.lineTo(cx + 12, liftY);
    ctx.stroke();
    drawPixelRect(ctx, cx - 14, liftY - 3, 3, 6, p.plateRed, p.outline);
    drawPixelRect(ctx, cx + 11, liftY - 3, 3, 6, p.plateRed, p.outline);
  }

  // Classic white speech bubble
  if (avatar.speechBubble) {
    const text =
      avatar.speechBubble.length > 34
        ? `${avatar.speechBubble.slice(0, 33)}…`
        : avatar.speechBubble;
    ctx.font = 'bold 10px monospace';
    const textW = Math.ceil(ctx.measureText(text).width);
    const boxW = textW + 12;
    const bx = Math.round(cx - boxW / 2);
    const by = Math.round(cy - 58 - yOffset);
    drawPixelRect(ctx, bx, by, boxW, 18, p.bubbleBg, p.outline);
    drawPixelRect(ctx, cx - 2, by + 18, 4, 3, p.outline);
    ctx.fillStyle = p.bubbleText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, by + 9);
  }

  ctx.restore();
}
