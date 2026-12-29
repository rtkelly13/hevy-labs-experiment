import type { GymStation, StationVariant } from '@/lib/gym/schema';
import {
  getVariantStyle,
  mulberry32,
  sampleOceanDepth,
  sampleOceanDepthRgba,
  withAlpha,
  type TopDownPalette,
  type VariantAccentStyle,
} from './topdownPalette';

export interface StationDrawOptions {
  palette: TopDownPalette;
  tilePx: number;
  variant?: StationVariant;
  timeSec?: number;
  reducedMotion?: boolean;
  insidePoolWater?: boolean;
}

function fillStrokeRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string,
  lineWidth = 1,
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(x, y, w, h);
  }
}

// Drawn behind most stations for a soft top-down cast shadow.
function drawDropShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  offset: number,
  palette: TopDownPalette,
): void {
  ctx.fillStyle = palette.shadow;
  ctx.fillRect(x + offset, y + offset, w, h);
}

// Bolted steel upright post with chamfered highlight and center weld/bolt dot.
function drawSteelPost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  palette: TopDownPalette,
  lw: number,
): void {
  fillStrokeRect(ctx, x, y, size, size, palette.metalMid, palette.equipStroke, lw * 0.8);
  ctx.fillStyle = palette.metalLight;
  ctx.fillRect(x + size * 0.24, y + size * 0.24, size * 0.52, size * 0.52);
  ctx.fillStyle = palette.equipStroke;
  ctx.beginPath();
  ctx.arc(x + size * 0.5, y + size * 0.5, Math.max(0.8, size * 0.12), 0, Math.PI * 2);
  ctx.fill();
}

// Fine dashed seam running between two points — reads as stitched upholstery at loupe zoom.
function drawStitchSeam(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  palette: TopDownPalette,
  lw: number,
): void {
  ctx.save();
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.6, lw * 0.55);
  ctx.setLineDash([Math.max(2.2, lw * 1.5), Math.max(1.6, lw * 1.1)]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

// Cross-hatched knurling band on a barbell shaft.
function drawKnurling(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  palette: TopDownPalette,
  lw: number,
): void {
  ctx.strokeStyle = palette.metalMid;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  const step = Math.max(2, lw * 2);
  for (let kx = x0; kx <= x1; kx += step) {
    ctx.beginPath();
    ctx.moveTo(kx, y - lw * 1.15);
    ctx.lineTo(kx, y + lw * 1.15);
    ctx.stroke();
  }
}

function drawBarbell(
  ctx: CanvasRenderingContext2D,
  y: number,
  span: number,
  platePairs: number,
  palette: TopDownPalette,
  lw: number,
): void {
  const half = span * 0.5;

  // Bar shaft
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1.2, lw * 1.4);
  ctx.beginPath();
  ctx.moveTo(-half, y);
  ctx.lineTo(half, y);
  ctx.stroke();

  // Center knurl band + edge rings
  const knurlHalf = half * 0.15;
  drawKnurling(ctx, -knurlHalf, knurlHalf, y, palette, lw);
  ctx.strokeStyle = palette.metalDark;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-knurlHalf, y - lw * 1.5);
  ctx.lineTo(-knurlHalf, y + lw * 1.5);
  ctx.moveTo(knurlHalf, y - lw * 1.5);
  ctx.lineTo(knurlHalf, y + lw * 1.5);
  ctx.stroke();

  // Collars & calibrated bumper plates on both sleeves
  const plateColors = [palette.plateRed, palette.plateBlue, palette.plateYellow, palette.plateGreen];
  const sleeveStart = half * 0.58;
  const plateW = Math.max(1.8, span * 0.05);
  const plateH = Math.max(5.5, span * 0.26);

  for (const side of [-1, 1]) {
    // Inner collar
    const collarX = side * (sleeveStart - plateW * 0.7);
    fillStrokeRect(
      ctx,
      collarX - plateW * 0.35,
      y - plateH * 0.28,
      plateW * 0.7,
      plateH * 0.56,
      palette.metalLight,
      palette.equipStroke,
      lw * 0.7,
    );

    for (let i = 0; i < platePairs; i++) {
      const px = side * (sleeveStart + i * (plateW * 1.16));
      const h = plateH * (1 - i * 0.09);
      const color = plateColors[i % plateColors.length];
      fillStrokeRect(
        ctx,
        px - plateW * 0.5,
        y - h * 0.5,
        plateW,
        h,
        color,
        palette.equipStroke,
        lw * 0.7,
      );
      // Raised calibration hub ring across the plate face
      ctx.strokeStyle = palette.equipInnerLine;
      ctx.lineWidth = Math.max(0.6, lw * 0.5);
      ctx.beginPath();
      ctx.moveTo(px - plateW * 0.3, y - h * 0.16);
      ctx.lineTo(px + plateW * 0.3, y - h * 0.16);
      ctx.lineTo(px + plateW * 0.16, y + h * 0.16);
      ctx.lineTo(px - plateW * 0.16, y + h * 0.16);
      ctx.stroke();
    }

    // Spring clip on the outer sleeve
    const clipX = side * (sleeveStart + (platePairs - 1) * (plateW * 1.16) + plateW * 0.72);
    fillStrokeRect(
      ctx,
      clipX - plateW * 0.28,
      y - plateH * 0.14,
      plateW * 0.56,
      plateH * 0.28,
      palette.chrome,
      palette.equipStroke,
      lw * 0.5,
    );
  }
}

function drawPowerRack(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const platHalf = s * 0.47;
  const wingW = s * 0.15;

  // Footprint shadow
  drawDropShadow(ctx, -platHalf, -platHalf, platHalf * 2, platHalf * 2, s * 0.045, palette);

  // Rubber bumper wings (left + right)
  fillStrokeRect(ctx, -platHalf, -platHalf, wingW, platHalf * 2, palette.rubber, palette.equipStroke, lw * 0.7);
  fillStrokeRect(ctx, platHalf - wingW, -platHalf, wingW, platHalf * 2, palette.rubber, palette.equipStroke, lw * 0.7);

  // Distinct centre oak inlay with plank seams + grain
  const oakX0 = -platHalf + wingW;
  const oakW = platHalf * 2 - wingW * 2;
  fillStrokeRect(ctx, oakX0, -platHalf, oakW, platHalf * 2, palette.wood, palette.woodGrain, lw * 0.7);
  ctx.strokeStyle = palette.woodGrain;
  ctx.lineWidth = Math.max(0.6, lw * 0.55);
  for (let p = 1; p <= 4; p++) {
    const px = oakX0 + (oakW * p) / 5;
    ctx.beginPath();
    ctx.moveTo(px, -platHalf + lw);
    ctx.lineTo(px, platHalf - lw);
    ctx.stroke();
  }
  for (const gy of [-platHalf * 0.4, 0, platHalf * 0.4]) {
    ctx.beginPath();
    ctx.moveTo(oakX0 + lw, gy);
    ctx.lineTo(oakX0 + oakW - lw, gy);
    ctx.stroke();
  }

  // Steel rack footprint inside the inlay
  const post = Math.max(2.4, s * 0.09);
  const rackHalf = s * 0.32;
  const rackX0 = -rackHalf;
  const rackX1 = rackHalf - post;
  const rackY0 = -rackHalf;
  const rackY1 = rackHalf - post;

  // Rear crossbar + chrome pull-up bar
  fillStrokeRect(ctx, rackX0, rackY0, rackHalf * 2, post * 0.9, v.frame, palette.equipStroke, lw * 0.8);
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(rackX0 + post * 0.4, rackY0 + post * 0.45);
  ctx.lineTo(rackX1 + post * 0.6, rackY0 + post * 0.45);
  ctx.stroke();

  // Four bolted upright posts
  for (const [cx, cy] of [
    [rackX0, rackY0],
    [rackX1, rackY0],
    [rackX0, rackY1],
    [rackX1, rackY1],
  ]) {
    drawSteelPost(ctx, cx, cy, post, palette, lw);
  }

  // J-hook cradles on the front posts
  for (const hx of [rackX0 + post * 0.25, rackX1 + post * 0.25]) {
    fillStrokeRect(ctx, hx, rackY1 + post * 0.4, post * 0.5, post * 0.3, palette.chrome, palette.equipStroke, lw * 0.5);
  }

  // Spotter arms protruding inward from the front posts
  const saY = rackY1 + post * 0.15;
  const saLen = s * 0.11;
  fillStrokeRect(ctx, rackX0 + post, saY, saLen, post * 0.55, palette.chrome, palette.equipStroke, lw * 0.6);
  fillStrokeRect(ctx, rackX1 - post - saLen, saY, saLen, post * 0.55, palette.chrome, palette.equipStroke, lw * 0.6);

  // Plate storage pegs with a stored bumper in the rear corners
  for (const px of [rackX0 + post * 1.7, rackX1 - post * 0.7]) {
    fillStrokeRect(ctx, px - post * 0.3, rackY0 + post * 1.05, post * 0.6, post * 0.7, palette.metalMid, palette.equipStroke, lw * 0.55);
    fillStrokeRect(ctx, px - post * 0.6, rackY0 + post * 2.15, post * 1.2, post * 1.2, palette.plateBlue, palette.equipStroke, lw * 0.6);
    ctx.fillStyle = palette.equipStroke;
    ctx.beginPath();
    ctx.arc(px, rackY0 + post * 2.75, Math.max(0.7, post * 0.18), 0, Math.PI * 2);
    ctx.fill();
  }

  // Olympic barbell seated across the front J-cups
  drawBarbell(ctx, s * 0.1, s * 0.9, 2, palette, lw);
}

function drawBenchPress(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const benchW = s * 0.26;
  const benchH = s * 0.68;
  drawDropShadow(ctx, -benchW * 0.5, -benchH * 0.44, benchW, benchH, s * 0.04, palette);

  // Twin vertical rear uprights
  const postW = s * 0.07;
  fillStrokeRect(ctx, -s * 0.36, -s * 0.4, postW, s * 0.2, v.frame, palette.equipStroke, lw * 0.8);
  fillStrokeRect(ctx, s * 0.36 - postW, -s * 0.4, postW, s * 0.2, v.frame, palette.equipStroke, lw * 0.8);

  // Rear catch base crossbar
  fillStrokeRect(ctx, -s * 0.34, -s * 0.4, s * 0.68, s * 0.1, v.frame, palette.equipStroke, lw);

  // Steel frame rails running beneath the pad
  fillStrokeRect(ctx, -benchW * 0.5, -benchH * 0.3, s * 0.05, benchH * 0.78, palette.metalMid, palette.equipStroke, lw * 0.7);
  fillStrokeRect(ctx, benchW * 0.5 - s * 0.05, -benchH * 0.3, s * 0.05, benchH * 0.78, palette.metalMid, palette.equipStroke, lw * 0.7);

  // Leather bench pad with centre + cross stitching
  fillStrokeRect(ctx, -benchW * 0.5, -benchH * 0.42, benchW, benchH, v.pad, palette.equipStroke, lw);
  drawStitchSeam(ctx, 0, -benchH * 0.36, 0, benchH * 0.5, palette, lw);
  drawStitchSeam(ctx, -benchW * 0.36, benchH * 0.05, benchW * 0.36, benchH * 0.05, palette, lw);

  // Front foot stabilizer
  fillStrokeRect(ctx, -s * 0.16, benchH * 0.44, s * 0.32, s * 0.08, v.frame, palette.equipStroke, lw * 0.8);

  // Loaded barbell across uprights
  drawBarbell(ctx, -s * 0.24, s * 0.92, 2, palette, lw);
}

function drawInclineBench(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const w = s * 0.26;
  drawDropShadow(ctx, -w * 0.5, -s * 0.36, w, s * 0.72, s * 0.04, palette);

  // Steel spine + rear hinge block
  fillStrokeRect(ctx, -s * 0.06, -s * 0.38, s * 0.12, s * 0.74, v.frame, palette.equipStroke, lw * 0.8);
  fillStrokeRect(ctx, -s * 0.1, -s * 0.4, s * 0.2, s * 0.14, palette.metalMid, palette.equipStroke, lw * 0.7);

  // Upper backrest pad with stitches
  fillStrokeRect(ctx, -w * 0.5, -s * 0.34, w, s * 0.42, v.pad, palette.equipStroke, lw);
  ctx.fillStyle = palette.equipInnerLine;
  ctx.fillRect(-w * 0.44, -s * 0.32, w * 0.88, s * 0.09);
  drawStitchSeam(ctx, 0, -s * 0.3, 0, s * 0.08, palette, lw);
  drawStitchSeam(ctx, -w * 0.42, -s * 0.1, w * 0.42, -s * 0.1, palette, lw);

  // Lower seat pad + stitch
  fillStrokeRect(ctx, -w * 0.44, s * 0.12, w * 0.88, s * 0.22, v.pad, palette.equipStroke, lw);
  drawStitchSeam(ctx, -w * 0.36, s * 0.23, w * 0.36, s * 0.23, palette, lw);

  // Flanking pair of dumbbells
  for (const side of [-1, 1]) {
    const dx = side * s * 0.3;
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(1, lw);
    ctx.beginPath();
    ctx.moveTo(dx, -s * 0.08);
    ctx.lineTo(dx, s * 0.08);
    ctx.stroke();
    fillStrokeRect(ctx, dx - s * 0.055, -s * 0.14, s * 0.11, s * 0.06, palette.metalDark, palette.equipStroke, lw * 0.7);
    fillStrokeRect(ctx, dx - s * 0.055, s * 0.08, s * 0.11, s * 0.06, palette.metalDark, palette.equipStroke, lw * 0.7);
  }
}

function drawDeadliftPlatform(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const half = s * 0.46;
  const wingW = s * 0.17;
  drawDropShadow(ctx, -half, -half, half * 2, half * 2, s * 0.045, palette);

  // Rubber bumper wings (left + right) with grip speck flecks
  fillStrokeRect(ctx, -half, -half, wingW, half * 2, palette.rubber, v.frame, Math.max(1.2, lw * 1.2));
  fillStrokeRect(ctx, half - wingW, -half, wingW, half * 2, palette.rubber, v.frame, Math.max(1.2, lw * 1.2));
  ctx.fillStyle = palette.rubberSpeck;
  for (const [ox, oy] of [
    [-half + wingW * 0.5, -half * 0.55],
    [-half + wingW * 0.5, half * 0.55],
    [half - wingW * 0.5, -half * 0.55],
    [half - wingW * 0.5, half * 0.55],
  ]) {
    ctx.fillRect(ox, oy, Math.max(1.2, s * 0.012), Math.max(1.2, s * 0.012));
  }

  // Center oak lifting inlay with plank seams + grain
  const inlayX0 = -half + wingW;
  const inlayW = half * 2 - wingW * 2;
  fillStrokeRect(ctx, inlayX0, -half + lw, inlayW, half * 2 - lw * 2, palette.wood, palette.woodGrain, lw * 0.7);
  ctx.strokeStyle = palette.woodGrain;
  ctx.lineWidth = Math.max(0.5, lw * 0.5);
  for (let p = 1; p <= 3; p++) {
    const px = inlayX0 + (inlayW * p) / 4;
    ctx.beginPath();
    ctx.moveTo(px, -half + lw * 2);
    ctx.lineTo(px, half - lw * 2);
    ctx.stroke();
  }
  // Central calibrated white lifting line
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.8, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(0, -half + lw * 2);
  ctx.lineTo(0, half - lw * 2);
  ctx.stroke();

  // Competition loaded Olympic bar with 3 calibrated bumper pairs
  drawBarbell(ctx, -s * 0.06, s * 0.92, 3, palette, lw);
}

function drawCableTower(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const bw = s * 0.44;
  const bh = s * 0.34;
  drawDropShadow(ctx, -bw * 0.5, -s * 0.34, bw, bh, s * 0.04, palette);

  // Main weight stack housing
  fillStrokeRect(ctx, -bw * 0.5, -s * 0.34, bw, bh, v.frame, palette.equipStroke, lw);
  // Individual selectorized stack plates
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 6; i++) {
    const yy = -s * 0.34 + (bh * i) / 7;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.38, yy);
    ctx.lineTo(bw * 0.38, yy);
    ctx.stroke();
  }
  // Top selector plate accent marker + center selector shaft
  fillStrokeRect(ctx, -bw * 0.06, -s * 0.34 + lw, bw * 0.12, s * 0.05, v.accent, palette.equipStroke, lw * 0.6);
  ctx.strokeStyle = palette.metalMid;
  ctx.lineWidth = Math.max(0.8, lw * 0.8);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34 + lw);
  ctx.lineTo(0, -s * 0.34 + bh);
  ctx.stroke();

  // Twin chrome guide rods
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(-bw * 0.32, -s * 0.34 + lw);
  ctx.lineTo(-bw * 0.32, -s * 0.34 + bh);
  ctx.moveTo(bw * 0.32, -s * 0.34 + lw);
  ctx.lineTo(bw * 0.32, -s * 0.34 + bh);
  ctx.stroke();

  // Forward pulley boom & twin stabilizer arms
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(1.2, lw * 1.2);
  ctx.beginPath();
  ctx.moveTo(-bw * 0.36, 0);
  ctx.lineTo(-bw * 0.46, s * 0.26);
  ctx.moveTo(bw * 0.36, 0);
  ctx.lineTo(bw * 0.46, s * 0.26);
  ctx.stroke();

  // Pulley wheel + cable line + handle
  ctx.fillStyle = v.accent;
  ctx.beginPath();
  ctx.arc(0, s * 0.04, Math.max(2, s * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.8, lw * 0.8);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.04);
  ctx.lineTo(0, s * 0.28);
  ctx.moveTo(-s * 0.14, s * 0.28);
  ctx.lineTo(s * 0.14, s * 0.28);
  ctx.stroke();
}

function drawCableCrossover(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const towerW = s * 0.2;
  const towerH = s * 0.32;
  const xOff = s * 0.32;

  // Shadows
  drawDropShadow(ctx, -xOff - towerW * 0.5, -towerH * 0.5, towerW, towerH, s * 0.04, palette);
  drawDropShadow(ctx, xOff - towerW * 0.5, -towerH * 0.5, towerW, towerH, s * 0.04, palette);

  // Overhead crossbeam bridge + truss braces
  fillStrokeRect(ctx, -xOff, -s * 0.07, xOff * 2, s * 0.14, v.frame, palette.equipStroke, lw);
  ctx.strokeStyle = palette.metalMid;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(-xOff * 0.5, -s * 0.07);
  ctx.lineTo(-xOff * 0.5 + s * 0.1, 0);
  ctx.lineTo(-xOff * 0.5 + s * 0.2, -s * 0.07);
  ctx.stroke();

  // Center pull-up grips
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, -s * 0.11);
  ctx.lineTo(-s * 0.12, s * 0.11);
  ctx.moveTo(s * 0.12, -s * 0.11);
  ctx.lineTo(s * 0.12, s * 0.11);
  ctx.stroke();

  // Left & right weight stacks + individual plates + guide rods
  for (const dir of [-1, 1]) {
    const tx = dir * xOff;
    fillStrokeRect(ctx, tx - towerW * 0.5, -towerH * 0.5, towerW, towerH, v.frame, palette.equipStroke, lw);
    ctx.strokeStyle = palette.metalLight;
    ctx.lineWidth = Math.max(0.6, lw * 0.6);
    for (let i = 1; i <= 4; i++) {
      const yy = -towerH * 0.5 + (towerH * i) / 5;
      ctx.beginPath();
      ctx.moveTo(tx - towerW * 0.38, yy);
      ctx.lineTo(tx + towerW * 0.38, yy);
      ctx.stroke();
    }
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(0.6, lw * 0.6);
    ctx.beginPath();
    ctx.moveTo(tx - towerW * 0.26, -towerH * 0.5 + lw);
    ctx.lineTo(tx - towerW * 0.26, towerH * 0.5 - lw);
    ctx.moveTo(tx + towerW * 0.26, -towerH * 0.5 + lw);
    ctx.lineTo(tx + towerW * 0.26, towerH * 0.5 - lw);
    ctx.stroke();
  }

  // Inward cable lines & D-handles
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.8, lw * 0.8);
  ctx.beginPath();
  ctx.moveTo(-xOff + towerW * 0.5, s * 0.08);
  ctx.lineTo(-s * 0.1, s * 0.28);
  ctx.moveTo(xOff - towerW * 0.5, s * 0.08);
  ctx.lineTo(s * 0.1, s * 0.28);
  ctx.stroke();

  for (const hx of [-s * 0.1, s * 0.1]) {
    ctx.fillStyle = v.accent;
    ctx.beginPath();
    ctx.arc(hx, s * 0.28, Math.max(1.6, s * 0.045), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(0.7, lw * 0.7);
    ctx.beginPath();
    ctx.arc(hx, s * 0.28, Math.max(1.6, s * 0.045), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawLatPulldown(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  drawDropShadow(ctx, -s * 0.22, -s * 0.38, s * 0.44, s * 0.72, s * 0.04, palette);
  // Weight stack rear column with individual plates
  fillStrokeRect(ctx, -s * 0.22, -s * 0.38, s * 0.44, s * 0.24, v.frame, palette.equipStroke, lw);
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 4; i++) {
    const yy = -s * 0.38 + (s * 0.24 * i) / 5;
    ctx.beginPath();
    ctx.moveTo(-s * 0.17, yy);
    ctx.lineTo(s * 0.17, yy);
    ctx.stroke();
  }
  // Chrome guide rods
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  ctx.beginPath();
  ctx.moveTo(-s * 0.15, -s * 0.36);
  ctx.lineTo(-s * 0.15, -s * 0.16);
  ctx.moveTo(s * 0.15, -s * 0.36);
  ctx.lineTo(s * 0.15, -s * 0.16);
  ctx.stroke();
  // Top pulley wheel
  ctx.fillStyle = v.accent;
  ctx.beginPath();
  ctx.arc(0, -s * 0.14, Math.max(1.8, s * 0.05), 0, Math.PI * 2);
  ctx.fill();
  // Spine rail
  fillStrokeRect(ctx, -s * 0.06, -s * 0.14, s * 0.12, s * 0.48, palette.metalMid, palette.equipStroke, lw * 0.7);
  // Seat pad + stitch
  fillStrokeRect(ctx, -s * 0.14, s * 0.1, s * 0.28, s * 0.26, v.pad, palette.equipStroke, lw);
  drawStitchSeam(ctx, 0, s * 0.14, 0, s * 0.32, palette, lw);
  // Knee roller pads
  fillStrokeRect(ctx, -s * 0.22, -s * 0.02, s * 0.44, s * 0.08, palette.padDark, palette.equipStroke, lw * 0.7);
  // Wide curved lat bar
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1.4, lw * 1.4);
  ctx.beginPath();
  ctx.moveTo(-s * 0.36, s * 0.04);
  ctx.lineTo(-s * 0.22, -s * 0.04);
  ctx.lineTo(s * 0.22, -s * 0.04);
  ctx.lineTo(s * 0.36, s * 0.04);
  ctx.stroke();
}

function drawDumbbellRack(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const rw = s * 0.84;
  const rh = s * 0.36;
  drawDropShadow(ctx, -rw * 0.5, -rh * 0.5, rw, rh, s * 0.04, palette);
  fillStrokeRect(ctx, -rw * 0.5, -rh * 0.5, rw, rh, v.frame, palette.equipStroke, lw);

  // 5 graduated dumbbell pairs along the rack
  const count = 5;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = -rw * 0.38 + t * rw * 0.76;
    const headW = s * (0.07 + t * 0.045);
    const headH = s * 0.075;
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(1, lw);
    ctx.beginPath();
    ctx.moveTo(x, -rh * 0.34);
    ctx.lineTo(x, rh * 0.34);
    ctx.stroke();
    fillStrokeRect(ctx, x - headW * 0.5, -rh * 0.42, headW, headH, palette.metalDark, palette.equipStroke, lw * 0.7);
    fillStrokeRect(ctx, x - headW * 0.5, rh * 0.42 - headH, headW, headH, palette.metalDark, palette.equipStroke, lw * 0.7);
  }
}

function drawKettlebellZone(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const rw = s * 0.78;
  const rh = s * 0.52;
  drawDropShadow(ctx, -rw * 0.5, -rh * 0.5, rw, rh, s * 0.04, palette);
  fillStrokeRect(ctx, -rw * 0.5, -rh * 0.5, rw, rh, palette.padDark, v.frame, lw);

  const accents = [palette.kbAccentB, palette.kbAccentC, palette.kbAccentA];
  const positions: Array<[number, number, number, string]> = [
    [-rw * 0.28, -rh * 0.2, s * 0.085, accents[0]],
    [0, -rh * 0.2, s * 0.095, accents[1]],
    [rw * 0.28, -rh * 0.2, s * 0.105, accents[2]],
    [-rw * 0.2, rh * 0.2, s * 0.09, accents[1]],
    [rw * 0.2, rh * 0.2, s * 0.1, accents[2]],
  ];

  for (const [kx, ky, kr, ringColor] of positions) {
    ctx.fillStyle = palette.metalDark;
    ctx.beginPath();
    ctx.arc(kx, ky, kr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = Math.max(1, lw);
    ctx.stroke();

    // Top-down handle bar across kettlebell body
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(1, lw * 1.1);
    ctx.beginPath();
    ctx.moveTo(kx - kr * 0.72, ky);
    ctx.lineTo(kx + kr * 0.72, ky);
    ctx.stroke();
  }
}

function drawPullupRig(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const half = s * 0.42;
  const post = Math.max(2.2, s * 0.09);

  // Overhead truss rails
  ctx.strokeStyle = v.frame;
  ctx.lineWidth = Math.max(1.5, lw * 1.6);
  ctx.strokeRect(-half + post * 0.5, -half + post * 0.5, half * 2 - post, half * 2 - post);

  // Monkey-bar rungs
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(0.9, lw);
  for (const ry of [-half * 0.35, 0, half * 0.35]) {
    ctx.beginPath();
    ctx.moveTo(-half + post, ry);
    ctx.lineTo(half - post, ry);
    ctx.stroke();
  }

  // Twin gymnastic rings
  for (const rx of [-half * 0.35, half * 0.35]) {
    ctx.strokeStyle = palette.woodEquip;
    ctx.lineWidth = Math.max(1.2, lw * 1.1);
    ctx.beginPath();
    ctx.arc(rx, 0, s * 0.075, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4 steel uprights
  for (const [cx, cy] of [
    [-half, -half],
    [half - post, -half],
    [-half, half - post],
    [half - post, half - post],
  ]) {
    fillStrokeRect(ctx, cx, cy, post, post, v.frame, palette.equipStroke, lw * 0.8);
  }
}

function drawLegPress(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  drawDropShadow(ctx, -s * 0.3, -s * 0.42, s * 0.6, s * 0.84, s * 0.04, palette);
  // Main frame rails
  fillStrokeRect(ctx, -s * 0.28, -s * 0.4, s * 0.56, s * 0.8, v.frame, palette.equipStroke, lw);
  // Diamond-plate footplate with slip hatch
  fillStrokeRect(ctx, -s * 0.24, -s * 0.36, s * 0.48, s * 0.22, palette.metalLight, palette.equipStroke, lw);
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.5, lw * 0.5);
  for (let fx = -s * 0.2; fx <= s * 0.2; fx += s * 0.07) {
    ctx.beginPath();
    ctx.moveTo(fx, -s * 0.33);
    ctx.lineTo(fx + s * 0.055, -s * 0.16);
    ctx.stroke();
  }
  // Side weight horns with two stacked plates
  for (let idx = 0; idx < 2; idx++) {
    const hx = idx === 0 ? -s * 0.4 : s * 0.28;
    fillStrokeRect(ctx, hx, -s * 0.26, s * 0.12, s * 0.2, palette.metalMid, palette.equipStroke, lw * 0.6);
    fillStrokeRect(ctx, hx, -s * 0.24, s * 0.12, s * 0.12, palette.plateRed, palette.equipStroke, lw * 0.6);
    fillStrokeRect(ctx, hx, -s * 0.1, s * 0.12, s * 0.12, palette.plateBlue, palette.equipStroke, lw * 0.6);
  }
  // Twin chrome slide rails
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-s * 0.16, -s * 0.14);
  ctx.lineTo(-s * 0.16, s * 0.12);
  ctx.moveTo(s * 0.16, -s * 0.14);
  ctx.lineTo(s * 0.16, s * 0.12);
  ctx.stroke();
  // Cushioned backrest + seat with stitching
  fillStrokeRect(ctx, -s * 0.2, s * 0.08, s * 0.4, s * 0.28, v.pad, palette.equipStroke, lw);
  drawStitchSeam(ctx, 0, s * 0.12, 0, s * 0.32, palette, lw);
  drawStitchSeam(ctx, -s * 0.16, s * 0.2, s * 0.16, s * 0.2, palette, lw);
}

function drawSmithMachine(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const half = s * 0.42;
  drawDropShadow(ctx, -half, -half * 0.85, half * 2, half * 1.7, s * 0.04, palette);
  // Side tower housings with counterweight plates + guide rods
  for (const dir of [-1, 1]) {
    const tx = dir < 0 ? -half : half - s * 0.14;
    fillStrokeRect(ctx, tx, -half * 0.8, s * 0.14, half * 1.6, v.frame, palette.equipStroke, lw);
    ctx.strokeStyle = palette.metalLight;
    ctx.lineWidth = Math.max(0.55, lw * 0.55);
    for (let i = 1; i <= 5; i++) {
      const yy = -half * 0.8 + (half * 1.6 * i) / 6;
      ctx.beginPath();
      ctx.moveTo(tx + s * 0.02, yy);
      ctx.lineTo(tx + s * 0.12, yy);
      ctx.stroke();
    }
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(0.6, lw * 0.6);
    ctx.beginPath();
    ctx.moveTo(tx + s * 0.07, -half * 0.8 + lw);
    ctx.lineTo(tx + s * 0.07, half * 0.8 - lw);
    ctx.stroke();
  }
  // Rear cross-brace
  fillStrokeRect(ctx, -half + s * 0.14, -half * 0.72, half * 2 - s * 0.28, s * 0.1, v.frame, palette.equipStroke, lw * 0.8);
  // Counterbalanced linear bar + plates
  drawBarbell(ctx, s * 0.06, s * 0.9, 2, palette, lw);
}

function drawPreacherCurl(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  drawDropShadow(ctx, -s * 0.24, -s * 0.34, s * 0.48, s * 0.68, s * 0.04, palette);
  // Base frame
  fillStrokeRect(ctx, -s * 0.14, -s * 0.3, s * 0.28, s * 0.62, v.frame, palette.equipStroke, lw);
  // Wide angled arm pad
  fillStrokeRect(ctx, -s * 0.26, -s * 0.26, s * 0.52, s * 0.22, v.pad, palette.equipStroke, lw);
  drawStitchSeam(ctx, -s * 0.2, -s * 0.15, s * 0.2, -s * 0.15, palette, lw);
  // Contoured seat
  fillStrokeRect(ctx, -s * 0.14, s * 0.1, s * 0.28, s * 0.2, v.pad, palette.equipStroke, lw);
  drawStitchSeam(ctx, 0, s * 0.14, 0, s * 0.26, palette, lw);
  // EZ-curl cambered bar resting in cradle
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1.2, lw * 1.2);
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, -s * 0.32);
  ctx.lineTo(-s * 0.14, -s * 0.28);
  ctx.lineTo(0, -s * 0.34);
  ctx.lineTo(s * 0.14, -s * 0.28);
  ctx.lineTo(s * 0.34, -s * 0.32);
  ctx.stroke();
}

function drawRowingMachine(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  drawDropShadow(ctx, -s * 0.12, -s * 0.42, s * 0.24, s * 0.84, s * 0.04, palette);
  // Monorail with track seam
  fillStrokeRect(ctx, -s * 0.055, -s * 0.26, s * 0.11, s * 0.68, palette.metalLight, palette.equipStroke, lw * 0.8);
  ctx.strokeStyle = palette.metalDark;
  ctx.lineWidth = Math.max(0.5, lw * 0.5);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.26);
  ctx.lineTo(0, s * 0.4);
  ctx.stroke();
  // Front flywheel fan housing + spokes
  ctx.fillStyle = v.frame;
  ctx.beginPath();
  ctx.arc(0, -s * 0.3, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.3);
    ctx.lineTo(Math.cos(ang) * s * 0.12, -s * 0.3 + Math.sin(ang) * s * 0.12);
    ctx.stroke();
  }
  // Flywheel hub
  ctx.strokeStyle = palette.chrome;
  ctx.beginPath();
  ctx.arc(0, -s * 0.3, s * 0.07, 0, Math.PI * 2);
  ctx.stroke();

  // Rear leg stabilizer
  fillStrokeRect(ctx, -s * 0.18, s * 0.38, s * 0.36, s * 0.06, v.frame, palette.equipStroke, lw * 0.7);
  // Foot stretchers with straps
  fillStrokeRect(ctx, -s * 0.16, -s * 0.12, s * 0.1, s * 0.14, palette.padDark, palette.equipStroke, lw * 0.7);
  fillStrokeRect(ctx, s * 0.06, -s * 0.12, s * 0.1, s * 0.14, palette.padDark, palette.equipStroke, lw * 0.7);
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, -s * 0.08);
  ctx.lineTo(-s * 0.1, -s * 0.08);
  ctx.moveTo(s * 0.08, -s * 0.08);
  ctx.lineTo(s * 0.12, -s * 0.08);
  ctx.stroke();
  // Sliding seat with ridge
  fillStrokeRect(ctx, -s * 0.12, s * 0.08, s * 0.24, s * 0.14, v.pad, palette.equipStroke, lw * 0.8);
  drawStitchSeam(ctx, 0, s * 0.12, 0, s * 0.18, palette, lw);
  // T-handle
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1.2, lw * 1.2);
  ctx.beginPath();
  ctx.moveTo(-s * 0.18, -s * 0.16);
  ctx.lineTo(s * 0.18, -s * 0.16);
  ctx.stroke();
}

function drawTreadmill(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const tw = s * 0.5;
  const th = s * 0.84;
  drawDropShadow(ctx, -tw * 0.5, -th * 0.5, tw, th, s * 0.04, palette);
  // Outer side rails
  fillStrokeRect(ctx, -tw * 0.5, -th * 0.5, tw, th, palette.metalMid, palette.equipStroke, lw);
  // Side hand grips
  fillStrokeRect(ctx, -tw * 0.5, -th * 0.24, s * 0.06, th * 0.72, palette.metalLight, palette.equipStroke, lw * 0.6);
  fillStrokeRect(ctx, tw * 0.5 - s * 0.06, -th * 0.24, s * 0.06, th * 0.72, palette.metalLight, palette.equipStroke, lw * 0.6);
  // Dark running belt + slats
  const beltW = tw * 0.72;
  const beltH = th * 0.72;
  fillStrokeRect(ctx, -beltW * 0.5, -th * 0.24, beltW, beltH, palette.padDark, palette.equipStroke, lw * 0.8);
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 7; i++) {
    const yy = -th * 0.24 + (beltH * i) / 8;
    ctx.beginPath();
    ctx.moveTo(-beltW * 0.42, yy);
    ctx.lineTo(beltW * 0.42, yy);
    ctx.stroke();
  }
  // Front upright console + display + button row
  fillStrokeRect(ctx, -tw * 0.52, -th * 0.5, tw * 1.04, th * 0.22, v.frame, palette.equipStroke, lw);
  fillStrokeRect(ctx, -tw * 0.28, -th * 0.45, tw * 0.56, th * 0.11, palette.carGlass, palette.chrome, lw * 0.7);
  ctx.fillStyle = palette.chrome;
  for (const bx of [-tw * 0.22, 0, tw * 0.22]) {
    ctx.beginPath();
    ctx.arc(bx, -th * 0.32, Math.max(1, s * 0.02), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBikeErg(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  drawDropShadow(ctx, -s * 0.18, -s * 0.36, s * 0.36, s * 0.72, s * 0.04, palette);
  // Stabilizer feet
  fillStrokeRect(ctx, -s * 0.22, -s * 0.36, s * 0.44, s * 0.07, v.frame, palette.equipStroke, lw * 0.7);
  fillStrokeRect(ctx, -s * 0.2, s * 0.28, s * 0.4, s * 0.07, v.frame, palette.equipStroke, lw * 0.7);
  // Frame spine
  fillStrokeRect(ctx, -s * 0.06, -s * 0.3, s * 0.12, s * 0.6, v.frame, palette.equipStroke, lw * 0.8);
  // Chain line
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.16);
  ctx.lineTo(0, 0);
  ctx.stroke();
  // Front fan wheel (narrow oval top-down) + blades + hub
  fillStrokeRect(ctx, -s * 0.09, -s * 0.34, s * 0.18, s * 0.26, palette.metalMid, palette.equipStroke, lw);
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 3; i++) {
    const fx = -s * 0.09 + (s * 0.18 * i) / 4;
    ctx.beginPath();
    ctx.moveTo(fx, -s * 0.32);
    ctx.lineTo(fx, -s * 0.08);
    ctx.stroke();
  }
  ctx.fillStyle = palette.chrome;
  ctx.beginPath();
  ctx.arc(0, -s * 0.21, Math.max(1.2, s * 0.028), 0, Math.PI * 2);
  ctx.fill();
  // Bullhorn handlebars
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1.4, lw * 1.4);
  ctx.beginPath();
  ctx.moveTo(-s * 0.26, -s * 0.14);
  ctx.lineTo(-s * 0.24, -s * 0.26);
  ctx.moveTo(s * 0.26, -s * 0.14);
  ctx.lineTo(s * 0.24, -s * 0.26);
  ctx.moveTo(-s * 0.26, -s * 0.14);
  ctx.lineTo(s * 0.26, -s * 0.14);
  ctx.stroke();
  // Crank + pedals
  fillStrokeRect(ctx, -s * 0.22, 0, s * 0.12, s * 0.06, palette.metalLight, palette.equipStroke, lw * 0.6);
  fillStrokeRect(ctx, s * 0.1, s * 0.04, s * 0.12, s * 0.06, palette.metalLight, palette.equipStroke, lw * 0.6);
  ctx.fillStyle = palette.metalDark;
  ctx.beginPath();
  ctx.arc(0, 0.02, Math.max(1.2, s * 0.03), 0, Math.PI * 2);
  ctx.fill();
  // Saddle with nose + stitch
  ctx.fillStyle = v.pad;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.2, s * 0.08, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  drawStitchSeam(ctx, 0, s * 0.16, 0, s * 0.24, palette, lw);
}

function drawSkiErg(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  drawDropShadow(ctx, -s * 0.26, -s * 0.36, s * 0.52, s * 0.72, s * 0.04, palette);
  // Floor stand deck
  fillStrokeRect(ctx, -s * 0.28, -s * 0.26, s * 0.56, s * 0.62, palette.padDark, v.frame, lw);
  // Anti-slip foot marks
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.strokeRect(-s * 0.2, -s * 0.06, s * 0.14, s * 0.3);
  ctx.strokeRect(s * 0.06, -s * 0.06, s * 0.14, s * 0.3);
  // Upright flywheel tower at top edge
  fillStrokeRect(ctx, -s * 0.24, -s * 0.4, s * 0.48, s * 0.18, v.frame, palette.equipStroke, lw);
  // Twin pull handles
  for (const hx of [-s * 0.14, s * 0.14]) {
    ctx.strokeStyle = palette.chrome;
    ctx.lineWidth = Math.max(1, lw);
    ctx.beginPath();
    ctx.moveTo(hx, -s * 0.22);
    ctx.lineTo(hx, -s * 0.08);
    ctx.stroke();
    ctx.fillStyle = v.accent;
    ctx.beginPath();
    ctx.arc(hx, -s * 0.08, Math.max(1.5, s * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAbMat(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const mw = s * 0.46;
  const mh = s * 0.82;
  fillStrokeRect(ctx, -mw * 0.5, -mh * 0.5, mw, mh, v.pad, palette.equipStroke, lw);
  // Fold crease lines
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.beginPath();
  ctx.moveTo(-mw * 0.46, -mh * 0.16);
  ctx.lineTo(mw * 0.46, -mh * 0.16);
  ctx.moveTo(-mw * 0.46, mh * 0.16);
  ctx.lineTo(mw * 0.46, mh * 0.16);
  ctx.stroke();
  // Small ab roller wheel near top
  fillStrokeRect(ctx, -s * 0.12, -mh * 0.4, s * 0.24, s * 0.05, palette.chrome, palette.equipStroke, lw * 0.6);
  fillStrokeRect(ctx, -s * 0.04, -mh * 0.44, s * 0.08, s * 0.13, palette.metalDark, palette.equipStroke, lw * 0.6);
}

function drawFrontDesk(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  // Architectural curved reception counter
  ctx.save();
  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.arc(s * 0.04, s * 0.18, s * 0.44, Math.PI, 0, false);
  ctx.lineTo(s * 0.48, s * 0.26);
  ctx.lineTo(-s * 0.4, s * 0.26);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.woodEquip;
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(0, s * 0.14, s * 0.42, Math.PI, 0, false);
  ctx.arc(0, s * 0.14, s * 0.22, 0, Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Timber ring sheen
  ctx.strokeStyle = palette.woodEquipDark;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  ctx.beginPath();
  ctx.arc(0, s * 0.14, s * 0.38, Math.PI, 0, false);
  ctx.stroke();

  // Dual monitors on the counter brow
  fillStrokeRect(ctx, -s * 0.18, -s * 0.24, s * 0.16, s * 0.09, palette.metalDark, palette.chrome, lw * 0.7);
  fillStrokeRect(ctx, s * 0.02, -s * 0.24, s * 0.16, s * 0.09, palette.metalDark, palette.chrome, lw * 0.7);
  // Keyboard + access card reader
  fillStrokeRect(ctx, -s * 0.1, -s * 0.11, s * 0.2, s * 0.06, palette.metalLight, palette.equipStroke, lw * 0.6);
  fillStrokeRect(ctx, s * 0.22, -s * 0.14, s * 0.07, s * 0.05, palette.ceramic, palette.equipStroke, lw * 0.6);
  // Staff espresso cup
  ctx.fillStyle = palette.ceramic;
  ctx.beginPath();
  ctx.arc(-s * 0.24, -s * 0.12, s * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.6;
  ctx.stroke();
  // Central cash drawer
  fillStrokeRect(ctx, -s * 0.06, -s * 0.02, s * 0.12, s * 0.05, palette.metalMid, palette.equipStroke, lw * 0.6);

  // Staff swivel chair behind counter
  ctx.fillStyle = v.pad;
  ctx.beginPath();
  ctx.arc(0, s * 0.18, s * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.restore();
}

function drawWaterCooler(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  const w = s * 0.46;
  drawDropShadow(ctx, -w * 0.5, -w * 0.5, w, w, s * 0.04, palette);
  fillStrokeRect(ctx, -w * 0.5, -w * 0.5, w, w, palette.ceramic, palette.equipStroke, lw);
  // Chilled water bottle top
  ctx.fillStyle = palette.waterTint;
  ctx.beginPath();
  ctx.arc(0, -s * 0.04, w * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  // Drip grate
  fillStrokeRect(ctx, -w * 0.28, w * 0.24, w * 0.56, w * 0.16, palette.metalMid, palette.equipStroke, lw * 0.6);
}

function drawSmoothieBar(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const cw = s * 0.88;
  const ch = s * 0.42;
  drawDropShadow(ctx, -cw * 0.5, -s * 0.36, cw, ch, s * 0.04, palette);
  fillStrokeRect(ctx, -cw * 0.5, -s * 0.36, cw, ch, palette.ceramic, palette.equipStroke, lw);
  // Blender stations
  for (const bx of [-cw * 0.26, 0]) {
    ctx.fillStyle = palette.metalDark;
    ctx.beginPath();
    ctx.arc(bx, -s * 0.16, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = v.accent;
    ctx.beginPath();
    ctx.arc(bx, -s * 0.16, s * 0.04, 0, Math.PI * 2);
    ctx.fill();
  }
  // Refrigerated display tray
  fillStrokeRect(ctx, cw * 0.14, -s * 0.3, cw * 0.28, ch * 0.66, palette.wallGlassFill, palette.equipStroke, lw * 0.7);
  // Two round barstools in front
  for (const sx of [-cw * 0.24, cw * 0.24]) {
    ctx.fillStyle = palette.woodEquip;
    ctx.beginPath();
    ctx.arc(sx, s * 0.26, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.equipStroke;
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }
}

function drawEspressoBar(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  const cw = s * 0.88;
  const ch = s * 0.44;
  drawDropShadow(ctx, -cw * 0.5, -s * 0.36, cw, ch, s * 0.04, palette);

  // Timber counter with grain
  fillStrokeRect(ctx, -cw * 0.5, -s * 0.36, cw, ch, palette.woodEquip, palette.equipStroke, lw);
  ctx.strokeStyle = palette.woodEquipDark;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 3; i++) {
    const gy = -s * 0.36 + (ch * i) / 4;
    ctx.beginPath();
    ctx.moveTo(-cw * 0.46, gy);
    ctx.lineTo(cw * 0.46, gy);
    ctx.stroke();
  }

  // Dual-group stainless espresso machine body
  fillStrokeRect(ctx, -cw * 0.36, -s * 0.3, cw * 0.44, ch * 0.6, palette.chrome, palette.equipStroke, lw * 0.8);
  for (const gx of [-cw * 0.22, -cw * 0.04]) {
    // Group head
    ctx.fillStyle = palette.metalDark;
    ctx.beginPath();
    ctx.arc(gx, -s * 0.1, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
    // Portafilter handle projecting forward
    ctx.strokeStyle = palette.metalDark;
    ctx.lineWidth = Math.max(1, lw);
    ctx.beginPath();
    ctx.moveTo(gx, -s * 0.05);
    ctx.lineTo(gx + s * 0.05, s * 0.03);
    ctx.stroke();
  }
  // Drip tray + steam wand knob
  fillStrokeRect(ctx, -cw * 0.32, s * 0.005, cw * 0.28, s * 0.05, palette.padDark, palette.equipStroke, lw * 0.6);
  ctx.fillStyle = palette.metalDark;
  ctx.beginPath();
  ctx.arc(-cw * 0.3, -s * 0.23, s * 0.025, 0, Math.PI * 2);
  ctx.fill();

  // Grinder with hopper + knock-box chute
  ctx.fillStyle = palette.metalDark;
  ctx.beginPath();
  ctx.arc(cw * 0.24, -s * 0.16, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.wallGlassFill;
  ctx.beginPath();
  ctx.arc(cw * 0.24, -s * 0.16, s * 0.04, 0, Math.PI * 2);
  ctx.fill();
  fillStrokeRect(ctx, cw * 0.12, -s * 0.08, s * 0.1, s * 0.07, palette.padDark, palette.equipStroke, lw * 0.6);

  // Stacked ceramic cups
  fillStrokeRect(ctx, cw * 0.04, -s * 0.27, cw * 0.09, s * 0.09, palette.ceramic, palette.equipStroke, lw * 0.6);

  // Two guest stools
  for (const sx of [-cw * 0.22, cw * 0.22]) {
    ctx.fillStyle = palette.padDark;
    ctx.beginPath();
    ctx.arc(sx, s * 0.26, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.equipStroke;
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }
}

function drawLockerBank(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const rw = s * 0.9;
  const rh = s * 0.42;
  drawDropShadow(ctx, -rw * 0.5, -rh * 0.5, rw, rh, s * 0.04, palette);
  fillStrokeRect(ctx, -rw * 0.5, -rh * 0.5, rw, rh, v.frame, palette.equipStroke, lw);

  const bays = 4;
  const bayW = rw / bays;

  // Individual doors: divider seams, twin handles, vent grilles, number plates
  for (let i = 0; i < bays; i++) {
    const cx = -rw * 0.5 + (i + 0.5) * bayW;
    // Per-door left/right panels
    ctx.strokeStyle = palette.equipStroke;
    ctx.lineWidth = Math.max(0.6, lw * 0.6);
    ctx.beginPath();
    ctx.moveTo(cx, -rh * 0.5);
    ctx.lineTo(cx, rh * 0.5);
    ctx.stroke();
    // Twin door handles
    ctx.fillStyle = palette.chrome;
    ctx.fillRect(cx - s * 0.035, rh * 0.36, s * 0.03, s * 0.05);
    ctx.fillRect(cx + s * 0.005, rh * 0.36, s * 0.03, s * 0.05);
    // Vent grille slats
    ctx.strokeStyle = palette.metalMid;
    ctx.lineWidth = Math.max(0.5, lw * 0.5);
    for (let vline = 1; vline <= 3; vline++) {
      const vy = -rh * 0.4 + (rh * 0.34 * vline) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.03, vy);
      ctx.lineTo(cx + s * 0.07, vy);
      ctx.stroke();
    }
    // Number plate tick
    ctx.fillStyle = palette.metalLight;
    ctx.fillRect(cx - s * 0.03, -rh * 0.45, s * 0.06, s * 0.03);
  }

  // Front bench with oak slats
  const benchW = rw * 0.86;
  const benchH = s * 0.1;
  fillStrokeRect(ctx, -benchW * 0.5, rh * 0.66, benchW, benchH, palette.wood, palette.equipStroke, lw * 0.7);
  ctx.strokeStyle = palette.woodGrain;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 3; i++) {
    const bx = -benchW * 0.5 + (benchW * i) / 4;
    ctx.beginPath();
    ctx.moveTo(bx, rh * 0.66);
    ctx.lineTo(bx, rh * 0.66 + benchH);
    ctx.stroke();
  }
}

function drawArcadeSpeaker(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const w = s * 0.54;
  const h = s * 0.44;
  drawDropShadow(ctx, -w * 0.5, -h * 0.5, w, h, s * 0.04, palette);
  fillStrokeRect(ctx, -w * 0.5, -h * 0.5, w, h, palette.metalDark, palette.equipStroke, lw);
  // Twin acoustic cones visible through top angled monitor housing
  for (const cx of [-w * 0.22, w * 0.22]) {
    ctx.fillStyle = palette.padDark;
    ctx.beginPath();
    ctx.arc(cx, 0, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = v.accent;
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }
}

function drawPottedPlant(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  // Soft directional cast shadow
  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.arc(s * 0.08, s * 0.09, s * 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Ceramic planter rim
  ctx.fillStyle = palette.ceramic;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw;
  ctx.stroke();

  // Radiating architectural foliage fronds
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + 0.3;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? palette.treeCanopyMid : palette.treeCanopyLight;
    ctx.beginPath();
    ctx.ellipse(s * 0.14, 0, s * 0.16, s * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.treeOutline;
    ctx.lineWidth = Math.max(0.5, lw * 0.6);
    ctx.stroke();
    ctx.restore();
  }
}

function drawMirrorWall(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const mw = s * 0.88;
  const mh = s * 0.16;
  fillStrokeRect(ctx, -mw * 0.5, -s * 0.42, mw, mh, palette.wallGlassFill, v.frame, lw);
  // Diagonal architectural glass reflection ticks
  ctx.strokeStyle = palette.wallGlassSheen;
  ctx.lineWidth = Math.max(0.8, lw * 0.85);
  for (const mx of [-mw * 0.28, 0, mw * 0.28]) {
    ctx.beginPath();
    ctx.moveTo(mx - s * 0.06, -s * 0.28);
    ctx.lineTo(mx + s * 0.06, -s * 0.4);
    ctx.stroke();
  }
}

function drawLapPoolSymbol(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
  insidePoolWater: boolean,
): void {
  if (insidePoolWater) {
    // Subtle starting-block & swim-lane architectural tag inside full multi-tile pool
    const w = s * 0.36;
    const h = s * 0.22;
    fillStrokeRect(ctx, -w * 0.5, -h * 0.5, w, h, palette.poolBlock, palette.equipStroke, lw * 0.8);
    ctx.fillStyle = sampleOceanDepth(0.85);
    ctx.fillRect(-w * 0.28, -h * 0.12, w * 0.56, h * 0.24);
    return;
  }

  // Standalone lap pool tile emblem (4 mini lanes + starting blocks + floats + ladders)
  const w = s * 0.88;
  const h = s * 0.72;
  fillStrokeRect(ctx, -w * 0.5, -h * 0.5, w, h, palette.poolCoping, palette.equipStroke, lw);
  const iw = w * 0.86;
  const ih = h * 0.82;
  const grad = ctx.createLinearGradient(-iw * 0.5, 0, iw * 0.5, 0);
  grad.addColorStop(0, sampleOceanDepth(0.15));
  grad.addColorStop(0.5, sampleOceanDepth(0.65));
  grad.addColorStop(1, sampleOceanDepth(0.95));
  ctx.fillStyle = grad;
  ctx.fillRect(-iw * 0.5, -ih * 0.5, iw, ih);

  // 3 lane-dividing ropes with alternating buoy floats
  for (let i = 1; i <= 3; i++) {
    const ly = -ih * 0.5 + (ih * i) / 4;
    ctx.strokeStyle = palette.poolRopeFloatB;
    ctx.lineWidth = Math.max(0.7, lw * 0.7);
    ctx.beginPath();
    ctx.moveTo(-iw * 0.5, ly);
    ctx.lineTo(iw * 0.5, ly);
    ctx.stroke();
    const floats = 8;
    for (let k = 0; k < floats; k += 2) {
      const fx = -iw * 0.5 + (iw * (k + 0.5)) / floats;
      ctx.fillStyle = palette.poolRopeFloatA;
      ctx.beginPath();
      ctx.arc(fx, ly, Math.max(1.2, s * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Individual starting blocks on the start wall (left)
  for (let i = 0; i < 4; i++) {
    const laneCy = -ih * 0.5 + ((i + 0.5) * ih) / 4;
    fillStrokeRect(ctx, -iw * 0.5 - s * 0.1, laneCy - s * 0.04, s * 0.1, s * 0.08, palette.poolBlock, palette.equipStroke, lw * 0.7);
    ctx.strokeStyle = palette.equipStroke;
    ctx.lineWidth = Math.max(0.5, lw * 0.5);
    ctx.beginPath();
    ctx.moveTo(-iw * 0.5 - s * 0.06, laneCy - s * 0.02);
    ctx.lineTo(-iw * 0.5 - s * 0.06, laneCy + s * 0.02);
    ctx.stroke();
  }

  // Stainless wall ladders on the far wall (right)
  ctx.strokeStyle = palette.poolLadder;
  ctx.lineWidth = Math.max(1, lw);
  for (const dy of [-s * 0.1, s * 0.1]) {
    ctx.beginPath();
    ctx.moveTo(iw * 0.5 + s * 0.02, ih * 0.5 + dy);
    ctx.lineTo(iw * 0.5 + s * 0.11, ih * 0.5 + dy);
    ctx.moveTo(iw * 0.5 + s * 0.06, ih * 0.5 + dy - s * 0.03);
    ctx.lineTo(iw * 0.5 + s * 0.06, ih * 0.5 + dy + s * 0.03);
    ctx.stroke();
  }
}

function drawSaunaBench(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  const bw = s * 0.88;
  const bh = s * 0.52;
  drawDropShadow(ctx, -bw * 0.5, -bh * 0.5, bw, bh, s * 0.04, palette);

  // Lower (rear) cedar tier
  fillStrokeRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh * 0.44, palette.saunaWood, palette.equipStroke, lw);
  ctx.strokeStyle = palette.saunaSlat;
  ctx.lineWidth = Math.max(0.75, lw * 0.75);
  for (let i = 1; i <= 2; i++) {
    const sy = -bh * 0.5 + (bh * 0.44 * i) / 3;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.48, sy);
    ctx.lineTo(bw * 0.48, sy);
    ctx.stroke();
  }

  // Upper (front) tier, tiered forward
  fillStrokeRect(ctx, -bw * 0.47, -bh * 0.2, bw * 0.94, bh * 0.56, palette.saunaWood, palette.equipStroke, lw);
  ctx.lineWidth = Math.max(0.75, lw * 0.75);
  for (let i = 1; i <= 5; i++) {
    const sy = -bh * 0.2 + (bh * 0.56 * i) / 6;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.45, sy);
    ctx.lineTo(bw * 0.45, sy);
    ctx.stroke();
  }

  // Wood-fired heater with glowing stones
  const hx = bw * 0.32;
  const hy = bh * 0.16;
  fillStrokeRect(ctx, hx - s * 0.1, hy - s * 0.1, s * 0.2, s * 0.2, palette.metalDark, palette.equipStroke, lw * 0.8);
  const rocks: Array<[number, number]> = [
    [-0.05, -0.03],
    [0.0, -0.055],
    [0.05, -0.02],
    [-0.03, 0.0],
    [0.03, 0.015],
  ];
  for (const [rx, ry] of rocks) {
    ctx.fillStyle = palette.metalDark;
    ctx.beginPath();
    ctx.arc(hx + rx * s, hy + ry * s, s * 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.saunaGlow;
    ctx.beginPath();
    ctx.arc(hx + rx * s, hy + ry * s, s * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cedar water bucket + ladle beside the heater
  ctx.fillStyle = palette.woodEquip;
  ctx.beginPath();
  ctx.arc(hx - s * 0.16, hy + s * 0.04, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.8, lw * 0.8);
  ctx.beginPath();
  ctx.moveTo(hx - s * 0.16, hy + s * 0.04);
  ctx.lineTo(hx - s * 0.13, hy - s * 0.02);
  ctx.stroke();
}

function drawShowerStall(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  const w = s * 0.82;
  // Porcelain shower tray
  fillStrokeRect(ctx, -w * 0.5, -w * 0.5, w, w, palette.wetTile, palette.wallGlassFrame, lw);
  // Diagonal drainage slope lines
  ctx.strokeStyle = palette.wetTileGrout;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -w * 0.46);
  ctx.lineTo(w * 0.46, w * 0.46);
  ctx.moveTo(w * 0.46, -w * 0.46);
  ctx.lineTo(-w * 0.46, w * 0.46);
  ctx.stroke();

  // Ceiling rain-shower rose with nozzle sprinkles
  const roseR = s * 0.12;
  ctx.fillStyle = palette.chrome;
  ctx.beginPath();
  ctx.arc(0, -s * 0.08, roseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  ctx.fillStyle = palette.metalDark;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * roseR * 0.55, -s * 0.08 + Math.sin(ang) * roseR * 0.55, Math.max(0.8, s * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }

  // Floor drain grid with slits
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.6;
  ctx.beginPath();
  ctx.arc(s * 0.12, s * 0.32, s * 0.07, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.12 - s * 0.07, s * 0.32);
  ctx.lineTo(s * 0.12 + s * 0.07, s * 0.32);
  ctx.moveTo(s * 0.12, s * 0.32 - s * 0.07);
  ctx.lineTo(s * 0.12, s * 0.32 + s * 0.07);
  ctx.stroke();

  // L-shaped glass partition + door handle
  ctx.strokeStyle = palette.wallGlassFill;
  ctx.lineWidth = Math.max(1.5, lw * 1.5);
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, w * 0.5);
  ctx.lineTo(w * 0.2, w * 0.5);
  ctx.lineTo(w * 0.2, -w * 0.22);
  ctx.stroke();
  ctx.fillStyle = palette.chrome;
  ctx.beginPath();
  ctx.arc(w * 0.15, w * 0.32, Math.max(1, s * 0.018), 0, Math.PI * 2);
  ctx.fill();
}

function drawChangingBench(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  const bw = s * 0.82;
  const bh = s * 0.3;
  drawDropShadow(ctx, -bw * 0.5, -bh * 0.5, bw, bh, s * 0.04, palette);
  // Oak slatted bench top
  fillStrokeRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh, palette.wood, palette.equipStroke, lw);
  ctx.strokeStyle = palette.woodGrain;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  // Longitudinal slat seams
  for (let i = 1; i <= 4; i++) {
    const sy = -bh * 0.5 + (bh * i) / 5;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.48, sy);
    ctx.lineTo(bw * 0.48, sy);
    ctx.stroke();
  }
  // Cross-support braces
  for (const bx of [-bw * 0.32, 0, bw * 0.32]) {
    ctx.beginPath();
    ctx.moveTo(bx, -bh * 0.5);
    ctx.lineTo(bx, bh * 0.5);
    ctx.stroke();
  }
  // Steel end leg brackets
  fillStrokeRect(ctx, -bw * 0.4, -bh * 0.54, s * 0.06, bh * 1.08, palette.metalDark, undefined);
  fillStrokeRect(ctx, bw * 0.4 - s * 0.06, -bh * 0.54, s * 0.06, bh * 1.08, palette.metalDark, undefined);
}

function drawTurnstileGate(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  lw: number,
): void {
  // Twin brushed steel turnstile housings + tripod arms
  const podW = s * 0.16;
  const podH = s * 0.52;
  for (const px of [-s * 0.32, s * 0.32]) {
    drawDropShadow(ctx, px - podW * 0.5, -podH * 0.5, podW, podH, s * 0.03, palette);
    fillStrokeRect(ctx, px - podW * 0.5, -podH * 0.5, podW, podH, palette.metalLight, palette.equipStroke, lw);
  }
  // Glass/steel barrier paddles meeting in center
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1.4, lw * 1.3);
  ctx.beginPath();
  ctx.moveTo(-s * 0.24, 0);
  ctx.lineTo(-s * 0.04, -s * 0.08);
  ctx.moveTo(s * 0.24, 0);
  ctx.lineTo(s * 0.04, -s * 0.08);
  ctx.stroke();
  // Center card-reader status dot
  ctx.fillStyle = palette.waterTint;
  ctx.beginPath();
  ctx.arc(s * 0.32, -podH * 0.24, Math.max(1.4, s * 0.04), 0, Math.PI * 2);
  ctx.fill();
}

export function drawStationSymbol(
  ctx: CanvasRenderingContext2D,
  station: GymStation,
  cx: number,
  cy: number,
  options: StationDrawOptions,
): void {
  const { palette, tilePx, insidePoolWater = false } = options;
  const variant = options.variant ?? station.variant;
  const v = getVariantStyle(variant, palette);
  const lw = Math.max(0.75, tilePx * 0.028);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(station.rotation * (Math.PI / 2));

  switch (station.kind) {
    case 'power_rack':
      drawPowerRack(ctx, tilePx, palette, v, lw);
      break;
    case 'bench_press':
      drawBenchPress(ctx, tilePx, palette, v, lw);
      break;
    case 'incline_bench':
      drawInclineBench(ctx, tilePx, palette, v, lw);
      break;
    case 'deadlift_platform':
      drawDeadliftPlatform(ctx, tilePx, palette, v, lw);
      break;
    case 'cable_tower':
      drawCableTower(ctx, tilePx, palette, v, lw);
      break;
    case 'cable_crossover':
      drawCableCrossover(ctx, tilePx, palette, v, lw);
      break;
    case 'lat_pulldown':
      drawLatPulldown(ctx, tilePx, palette, v, lw);
      break;
    case 'dumbbell_rack':
      drawDumbbellRack(ctx, tilePx, palette, v, lw);
      break;
    case 'kettlebell_zone':
      drawKettlebellZone(ctx, tilePx, palette, v, lw);
      break;
    case 'pullup_rig':
      drawPullupRig(ctx, tilePx, palette, v, lw);
      break;
    case 'leg_press':
      drawLegPress(ctx, tilePx, palette, v, lw);
      break;
    case 'smith_machine':
      drawSmithMachine(ctx, tilePx, palette, v, lw);
      break;
    case 'preacher_curl':
      drawPreacherCurl(ctx, tilePx, palette, v, lw);
      break;
    case 'rowing_machine':
      drawRowingMachine(ctx, tilePx, palette, v, lw);
      break;
    case 'treadmill':
      drawTreadmill(ctx, tilePx, palette, v, lw);
      break;
    case 'bike_erg':
      drawBikeErg(ctx, tilePx, palette, v, lw);
      break;
    case 'ski_erg':
      drawSkiErg(ctx, tilePx, palette, v, lw);
      break;
    case 'ab_mat':
      drawAbMat(ctx, tilePx, palette, v, lw);
      break;
    case 'front_desk':
      drawFrontDesk(ctx, tilePx, palette, v, lw);
      break;
    case 'water_cooler':
      drawWaterCooler(ctx, tilePx, palette, lw);
      break;
    case 'smoothie_bar':
      drawSmoothieBar(ctx, tilePx, palette, v, lw);
      break;
    case 'espresso_bar':
      drawEspressoBar(ctx, tilePx, palette, lw);
      break;
    case 'locker_bank':
      drawLockerBank(ctx, tilePx, palette, v, lw);
      break;
    case 'arcade_speaker':
      drawArcadeSpeaker(ctx, tilePx, palette, v, lw);
      break;
    case 'potted_plant':
      drawPottedPlant(ctx, tilePx, palette, lw);
      break;
    case 'mirror_wall':
      drawMirrorWall(ctx, tilePx, palette, v, lw);
      break;
    case 'lap_pool':
      drawLapPoolSymbol(ctx, tilePx, palette, lw, insidePoolWater);
      break;
    case 'sauna_bench':
      drawSaunaBench(ctx, tilePx, palette, lw);
      break;
    case 'shower_stall':
      drawShowerStall(ctx, tilePx, palette, lw);
      break;
    case 'changing_bench':
      drawChangingBench(ctx, tilePx, palette, lw);
      break;
    case 'turnstile_gate':
      drawTurnstileGate(ctx, tilePx, palette, lw);
      break;
    default: {
      const _exhaustive: never = station.kind;
      void _exhaustive;
    }
  }

  ctx.restore();
}

export function drawPoolWaterRegion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tilePx: number,
  timeSec: number,
  reducedMotion: boolean,
  palette: TopDownPalette,
): void {
  const coping = Math.max(2.5, tilePx * 0.11);
  // Crisp stone pool coping border
  fillStrokeRect(
    ctx,
    x - coping,
    y - coping,
    w + coping * 2,
    h + coping * 2,
    palette.poolCoping,
    palette.poolDeckSeam,
    Math.max(1, tilePx * 0.03),
  );

  // Ocean Depth multi-stop pool gradient (shallow rim -> deep lap center)
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, sampleOceanDepth(0.22));
  grad.addColorStop(0.35, sampleOceanDepth(0.55));
  grad.addColorStop(0.75, sampleOceanDepth(0.82));
  grad.addColorStop(1, sampleOceanDepth(0.98));
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Inner edge water shadow (recessed basin depth)
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = palette.shadow;
  ctx.fillRect(x, y, w, Math.max(2.5, tilePx * 0.14));
  ctx.fillRect(x, y, Math.max(2.5, tilePx * 0.14), h);

  // Subtle submerged ceramic tile grid
  const subStep = Math.max(6, tilePx * 0.35);
  ctx.strokeStyle = sampleOceanDepthRgba(0.05, 0.14);
  ctx.lineWidth = 0.6;
  for (let gx = x + subStep; gx < x + w; gx += subStep) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + subStep; gy < y + h; gy += subStep) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }

  // Soft animated water caustics
  const phase = reducedMotion ? 0 : timeSec * 0.85;
  ctx.strokeStyle = palette.poolCaustic;
  ctx.lineWidth = Math.max(0.8, tilePx * 0.03);
  const waveRows = Math.max(3, Math.round(h / (tilePx * 0.85)));
  for (let r = 0; r < waveRows; r++) {
    const wy = y + ((r + 0.5) / waveRows) * h;
    ctx.beginPath();
    const steps = 14;
    for (let s = 0; s <= steps; s++) {
      const px = x + (s / steps) * w;
      const py = wy + Math.sin(s * 0.9 + phase + r * 1.7) * Math.min(4, tilePx * 0.09);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // 4-lane architectural lap lines + floating lane ropes
  const horizontal = w >= h;
  const lanes = 4;
  const laneSpan = (horizontal ? h : w) / lanes;

  // Bottom black/navy T-mark lane centerlines
  ctx.strokeStyle = palette.poolLaneLine;
  ctx.lineWidth = Math.max(1.2, tilePx * 0.05);
  const inset = Math.max(6, tilePx * 0.35);
  const tArm = laneSpan * 0.24;
  for (let i = 0; i < lanes; i++) {
    const center = (horizontal ? y : x) + (i + 0.5) * laneSpan;
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(x + inset, center);
      ctx.lineTo(x + w - inset, center);
      ctx.moveTo(x + inset, center - tArm);
      ctx.lineTo(x + inset, center + tArm);
      ctx.moveTo(x + w - inset, center - tArm);
      ctx.lineTo(x + w - inset, center + tArm);
    } else {
      ctx.moveTo(center, y + inset);
      ctx.lineTo(center, y + h - inset);
      ctx.moveTo(center - tArm, y + inset);
      ctx.lineTo(center + tArm, y + inset);
      ctx.moveTo(center - tArm, y + h - inset);
      ctx.lineTo(center + tArm, y + h - inset);
    }
    ctx.stroke();
  }

  // Floating lane ropes (alternating buoy floats)
  const buoyLen = Math.max(4, tilePx * 0.16);
  for (let i = 1; i < lanes; i++) {
    const pos = (horizontal ? y : x) + i * laneSpan;
    const totalLen = horizontal ? w : h;
    const segments = Math.max(6, Math.floor(totalLen / buoyLen));
    for (let k = 0; k < segments; k++) {
      const start = (k / segments) * totalLen;
      const end = ((k + 0.78) / segments) * totalLen;
      const isEndZone = k < 2 || k >= segments - 2;
      ctx.strokeStyle = isEndZone || k % 2 === 0 ? palette.poolRopeFloatA : palette.poolRopeFloatB;
      ctx.lineWidth = Math.max(1.6, tilePx * 0.065);
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(x + start, pos);
        ctx.lineTo(x + end, pos);
      } else {
        ctx.moveTo(pos, y + start);
        ctx.lineTo(pos, y + end);
      }
      ctx.stroke();
    }
  }

  ctx.restore();

  // Crisp inner pool rim stroke
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = Math.max(0.9, tilePx * 0.025);
  ctx.strokeRect(x, y, w, h);

  // Starting blocks on the start wall
  const blockW = Math.max(4, tilePx * 0.24);
  const blockH = Math.max(5, tilePx * 0.3);
  for (let i = 0; i < lanes; i++) {
    const center = (horizontal ? y : x) + (i + 0.5) * laneSpan;
    if (horizontal) {
      fillStrokeRect(
        ctx,
        x - blockW - coping * 0.2,
        center - blockH * 0.5,
        blockW,
        blockH,
        palette.poolBlock,
        palette.equipStroke,
        Math.max(0.7, tilePx * 0.022),
      );
    } else {
      fillStrokeRect(
        ctx,
        center - blockH * 0.5,
        y - blockW - coping * 0.2,
        blockH,
        blockW,
        palette.poolBlock,
        palette.equipStroke,
        Math.max(0.7, tilePx * 0.022),
      );
    }
  }

  // Stainless steel deck ladders at far end
  ctx.strokeStyle = palette.poolLadder;
  ctx.lineWidth = Math.max(1.2, tilePx * 0.045);
  if (horizontal) {
    const lx = x + w - tilePx * 0.35;
    for (const dy of [-tilePx * 0.14, tilePx * 0.14]) {
      ctx.beginPath();
      ctx.moveTo(lx + dy, y + h - tilePx * 0.12);
      ctx.lineTo(lx + dy, y + h + coping * 0.9);
      ctx.stroke();
    }
  }
}

export function drawTopDownCar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lengthPx: number,
  angleRad: number,
  bodyColorIndex: number,
  palette: TopDownPalette,
): void {
  const len = lengthPx;
  const wid = lengthPx * 0.48;
  const r = wid * 0.32;
  const body = palette.carBodies[Math.abs(bodyColorIndex) % palette.carBodies.length];

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  // Directional soft shadow
  ctx.fillStyle = palette.shadowStrong;
  ctx.beginPath();
  ctx.roundRect(-len * 0.5 + len * 0.06, -wid * 0.5 + len * 0.09, len, wid, r);
  ctx.fill();

  // Crisp architectural sedan body silhouette
  ctx.fillStyle = body;
  ctx.strokeStyle = palette.carOutline;
  ctx.lineWidth = Math.max(0.7, len * 0.022);
  ctx.beginPath();
  ctx.roundRect(-len * 0.5, -wid * 0.5, len, wid, r);
  ctx.fill();
  ctx.stroke();

  // Hood & trunk panel seams (crisp cut lines)
  ctx.strokeStyle = palette.carPanelSeam;
  ctx.lineWidth = Math.max(0.5, len * 0.011);
  ctx.beginPath();
  ctx.moveTo(-len * 0.27, -wid * 0.46);
  ctx.lineTo(-len * 0.27, wid * 0.46);
  ctx.moveTo(len * 0.24, -wid * 0.46);
  ctx.lineTo(len * 0.24, wid * 0.46);
  ctx.stroke();

  // Side mirrors (rounded housings + glass dot)
  for (const side of [-1, 1] as const) {
    const my = side < 0 ? -wid * 0.56 : wid * 0.46;
    ctx.fillStyle = body;
    ctx.strokeStyle = palette.carOutline;
    ctx.lineWidth = Math.max(0.5, len * 0.012);
    ctx.beginPath();
    ctx.roundRect(len * 0.03, my, len * 0.11, wid * 0.1, len * 0.02);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = palette.carGlass;
    ctx.fillRect(len * 0.045, my + wid * 0.02, len * 0.06, wid * 0.05);
  }

  // Greenhouse glass (windshield + rear window)
  ctx.fillStyle = palette.carGlass;
  ctx.strokeStyle = palette.carOutline;
  ctx.lineWidth = Math.max(0.5, len * 0.012);
  ctx.beginPath();
  ctx.roundRect(-len * 0.3, -wid * 0.37, len * 0.58, wid * 0.74, r * 0.5);
  ctx.fill();
  ctx.stroke();

  // Roof panel (slightly darker) with center seam
  ctx.fillStyle = palette.carRoof;
  ctx.beginPath();
  ctx.roundRect(-len * 0.17, -wid * 0.31, len * 0.3, wid * 0.62, r * 0.32);
  ctx.fill();
  ctx.strokeStyle = palette.carPanelSeam;
  ctx.lineWidth = Math.max(0.4, len * 0.008);
  ctx.beginPath();
  ctx.moveTo(0, -wid * 0.29);
  ctx.lineTo(0, wid * 0.29);
  ctx.stroke();

  // Windshield reflection sheen (diagonal crisp streak) + rear-quarter glint
  ctx.strokeStyle = palette.carGlassSheen;
  ctx.lineWidth = Math.max(0.8, len * 0.024);
  ctx.beginPath();
  ctx.moveTo(-len * 0.16, -wid * 0.26);
  ctx.lineTo(-len * 0.04, wid * 0.16);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.5, len * 0.012);
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -wid * 0.27);
  ctx.lineTo(len * 0.18, 0);
  ctx.stroke();

  ctx.restore();
}

export function drawTopDownTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusPx: number,
  seed: number,
  palette: TopDownPalette,
): void {
  const r = Math.max(2, radiusPx);
  const rnd = mulberry32((Math.floor(Math.abs(seed)) * 2654435761 + 1013904223) >>> 0);

  ctx.save();
  ctx.translate(cx, cy);

  // Ground cast shadow (sun upper-left -> shadow lower-right)
  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.ellipse(r * 0.34, r * 0.42, r * 1.08, r * 0.98, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Organic multi-lobed canopy cluster — deterministic per seed
  interface CanopyLobe {
    a: number;
    dist: number;
    rx: number;
    ry: number;
  }
  const lobeCount = 8 + Math.floor(rnd() * 3);
  const lobes: CanopyLobe[] = [];
  for (let i = 0; i < lobeCount; i++) {
    const a = (i / lobeCount) * Math.PI * 2 + rnd() * 0.55;
    lobes.push({
      a,
      dist: r * (0.34 + rnd() * 0.42),
      rx: r * (0.4 + rnd() * 0.24),
      ry: r * (0.3 + rnd() * 0.2),
    });
  }

  const fillCluster = (fill: string, scale: number, ox: number, oy: number): void => {
    ctx.fillStyle = fill;
    for (const lobe of lobes) {
      ctx.save();
      ctx.translate(ox + Math.cos(lobe.a) * lobe.dist * scale, oy + Math.sin(lobe.a) * lobe.dist * scale);
      ctx.rotate(lobe.a);
      ctx.beginPath();
      ctx.ellipse(0, 0, lobe.rx * scale, lobe.ry * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // Cool shaded under-wash (lower-right bias) -> warm sunlit crown (upper-left bias)
  fillCluster(palette.treeCanopyShade, 1.0, r * 0.1, r * 0.12);
  fillCluster(palette.treeCanopyOuter, 0.97, 0, 0);
  fillCluster(palette.treeCanopyMid, 0.74, -r * 0.04, -r * 0.05);
  fillCluster(palette.treeCanopySun, 0.46, -r * 0.14, -r * 0.16);

  // Fine scalloped ink rim around each foliage lobe
  ctx.strokeStyle = palette.treeInk;
  ctx.lineWidth = Math.max(0.7, r * 0.045);
  ctx.lineCap = 'round';
  for (const lobe of lobes) {
    ctx.save();
    ctx.translate(Math.cos(lobe.a) * lobe.dist, Math.sin(lobe.a) * lobe.dist);
    ctx.rotate(lobe.a);
    ctx.beginPath();
    ctx.ellipse(0, 0, lobe.rx * 0.97, lobe.ry * 0.97, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Fine ink branch veins fanning across the crown (wash-on-ink detail)
  ctx.strokeStyle = withAlpha(palette.treeInk, 0.55);
  ctx.lineWidth = Math.max(0.6, r * 0.028);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.4;
    const from = r * 0.16;
    const to = r * (0.7 + rnd() * 0.4);
    const bend = (rnd() - 0.5) * r * 0.18;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    ctx.quadraticCurveTo(
      Math.cos(a) * to * 0.6 + bend,
      Math.sin(a) * to * 0.6 - bend,
      Math.cos(a) * to,
      Math.sin(a) * to,
    );
    ctx.stroke();
  }

  // Sparse feathering stipple dots (soft ink wash texture)
  ctx.fillStyle = withAlpha(palette.treeInk, 0.3);
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = r * (0.2 + rnd() * 0.7);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, Math.max(0.6, r * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawBikeRack(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  widthPx: number,
  heightPx: number,
  angleRad: number,
  count: number,
  palette: TopDownPalette,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  const n = Math.max(2, count);
  const step = widthPx / n;
  // Base mounting rail
  ctx.strokeStyle = palette.metalMid;
  ctx.lineWidth = Math.max(1.2, heightPx * 0.08);
  ctx.beginPath();
  ctx.moveTo(-widthPx * 0.48, 0);
  ctx.lineTo(widthPx * 0.48, 0);
  ctx.stroke();

  // Top-down U-racks + parked bicycle frames & handlebars
  for (let i = 0; i < n; i++) {
    const bx = -widthPx * 0.5 + (i + 0.5) * step;
    // Steel loop
    ctx.strokeStyle = palette.bikeMetal;
    ctx.lineWidth = Math.max(0.9, heightPx * 0.06);
    ctx.beginPath();
    ctx.moveTo(bx, -heightPx * 0.42);
    ctx.lineTo(bx, heightPx * 0.42);
    ctx.stroke();

    // Parked bicycle handlebars (most slots occupied)
    if (i % 3 !== 2) {
      ctx.beginPath();
      ctx.moveTo(bx - step * 0.28, -heightPx * 0.22);
      ctx.lineTo(bx + step * 0.28, -heightPx * 0.22);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawStairConnector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  directionLabel: string,
  destLabel: string,
  palette: TopDownPalette,
): void {
  const lw = Math.max(0.9, Math.min(w, h) * 0.03);
  fillStrokeRect(ctx, x, y, w, h, palette.stairFill, palette.wallStroke, lw);

  // Crisp parallel architectural stair treads
  const treads = Math.max(5, Math.min(9, Math.round(h / 5)));
  ctx.strokeStyle = palette.stairTread;
  ctx.lineWidth = Math.max(0.7, lw * 0.75);
  for (let i = 1; i < treads; i++) {
    const ty = y + (h * i) / treads;
    ctx.beginPath();
    ctx.moveTo(x + lw, ty);
    ctx.lineTo(x + w - lw, ty);
    ctx.stroke();
  }

  // Diagonal architectural cut-line across center
  ctx.strokeStyle = palette.stairArrow;
  ctx.lineWidth = Math.max(0.8, lw * 0.9);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.08, y + h * 0.58);
  ctx.lineTo(x + w * 0.92, y + h * 0.42);
  ctx.stroke();

  // Center directional arrow
  const cx = x + w * 0.5;
  ctx.strokeStyle = palette.stairArrow;
  ctx.lineWidth = Math.max(1.1, lw * 1.15);
  ctx.beginPath();
  ctx.moveTo(cx, y + h * 0.84);
  ctx.lineTo(cx, y + h * 0.18);
  ctx.moveTo(cx - w * 0.14, y + h * 0.32);
  ctx.lineTo(cx, y + h * 0.18);
  ctx.lineTo(cx + w * 0.14, y + h * 0.32);
  ctx.stroke();

  // Compact destination badge at bottom
  const fontSize = Math.max(7, Math.min(10, Math.min(w, h) * 0.24));
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const badgeText = destLabel ? `${directionLabel} ${destLabel}` : directionLabel;
  const textW = ctx.measureText(badgeText).width + 6;
  const badgeH = fontSize + 4;
  fillStrokeRect(
    ctx,
    cx - textW * 0.5,
    y + h - badgeH - 2,
    textW,
    badgeH,
    palette.transferBadgeBg,
    palette.transferBadgeBorder,
    0.8,
  );
  ctx.fillStyle = palette.transferBadgeText;
  ctx.fillText(badgeText, cx, y + h - badgeH * 0.5 - 2);
}

export function drawElevatorConnector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  destLabel: string,
  palette: TopDownPalette,
): void {
  const lw = Math.max(1, Math.min(w, h) * 0.035);
  // Shaft outer frame
  fillStrokeRect(ctx, x, y, w, h, palette.elevatorCab, palette.wallStroke, lw * 1.2);
  // Inner recessed cab box
  const pad = Math.max(2.5, Math.min(w, h) * 0.11);
  ctx.strokeStyle = palette.elevatorCross;
  ctx.lineWidth = Math.max(0.8, lw * 0.85);
  ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2);

  // Architectural diagonal X cab cross-lines
  ctx.beginPath();
  ctx.moveTo(x + pad, y + pad);
  ctx.lineTo(x + w - pad, y + h - pad);
  ctx.moveTo(x + w - pad, y + pad);
  ctx.lineTo(x + pad, y + h - pad);
  ctx.stroke();

  // Sliding door notch on top edge
  ctx.strokeStyle = palette.wallStroke;
  ctx.lineWidth = Math.max(1.5, lw * 1.4);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.28, y + lw * 0.5);
  ctx.lineTo(x + w * 0.72, y + lw * 0.5);
  ctx.stroke();

  // Compact LIFT / destination badge
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const fontSize = Math.max(7, Math.min(9.5, Math.min(w, h) * 0.23));
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = destLabel ? `LIFT ${destLabel}` : 'LIFT';
  const textW = ctx.measureText(label).width + 6;
  const badgeH = fontSize + 4;
  fillStrokeRect(
    ctx,
    cx - textW * 0.5,
    cy - badgeH * 0.5,
    textW,
    badgeH,
    palette.transferBadgeBg,
    palette.transferBadgeBorder,
    0.8,
  );
  ctx.fillStyle = palette.transferBadgeText;
  ctx.fillText(label, cx, cy);
}
