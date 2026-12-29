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

  // Center knurl mark
  ctx.strokeStyle = palette.metalDark;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-half * 0.14, y);
  ctx.lineTo(half * 0.14, y);
  ctx.stroke();

  // Collars & bumper plates on both sleeves
  const plateColors = [palette.plateRed, palette.plateBlue, palette.plateYellow, palette.plateGreen];
  const sleeveStart = half * 0.58;
  const plateW = Math.max(1.6, span * 0.06);
  const plateH = Math.max(4.5, span * 0.24);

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
      const px = side * (sleeveStart + i * (plateW * 1.15));
      const h = plateH * (1 - i * 0.1);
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
    }
  }
}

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

function drawPowerRack(
  ctx: CanvasRenderingContext2D,
  s: number,
  palette: TopDownPalette,
  v: VariantAccentStyle,
  lw: number,
): void {
  const half = s * 0.42;
  const post = Math.max(2.2, s * 0.1);

  // Subtle footprint shadow
  drawDropShadow(ctx, -half, -half, half * 2, half * 2, s * 0.04, palette);

  // Base platform rail & spotter bars
  ctx.strokeStyle = v.frame;
  ctx.lineWidth = Math.max(1.4, lw * 1.6);
  ctx.strokeRect(-half + post * 0.5, -half + post * 0.5, half * 2 - post, half * 2 - post);

  // Inner safety rails
  ctx.strokeStyle = palette.metalMid;
  ctx.lineWidth = Math.max(1, lw * 1.1);
  ctx.beginPath();
  ctx.moveTo(-half + post, -half + post);
  ctx.lineTo(-half + post, half - post);
  ctx.moveTo(half - post, -half + post);
  ctx.lineTo(half - post, half - post);
  ctx.stroke();

  // Rear pull-up crossbar
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-half + post, -half + post * 0.5);
  ctx.lineTo(half - post, -half + post * 0.5);
  ctx.stroke();

  // Four corner structural uprights
  const corners: Array<[number, number]> = [
    [-half, -half],
    [half - post, -half],
    [-half, half - post],
    [half - post, half - post],
  ];
  for (const [cx, cy] of corners) {
    fillStrokeRect(ctx, cx, cy, post, post, v.frame, palette.equipStroke, lw * 0.8);
  }

  // Olympic barbell seated in front J-cups
  drawBarbell(ctx, half * 0.32, s * 0.94, 2, palette, lw);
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

  // Rear uprights & catch base
  fillStrokeRect(ctx, -s * 0.34, -s * 0.38, s * 0.68, s * 0.1, v.frame, palette.equipStroke, lw);

  // Leather bench pad with center stitch
  fillStrokeRect(ctx, -benchW * 0.5, -benchH * 0.42, benchW, benchH, v.pad, palette.equipStroke, lw);
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  ctx.beginPath();
  ctx.moveTo(0, -benchH * 0.36);
  ctx.lineTo(0, benchH * 0.5);
  ctx.stroke();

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

  // Steel spine & rear hinge
  fillStrokeRect(ctx, -s * 0.06, -s * 0.38, s * 0.12, s * 0.74, v.frame, palette.equipStroke, lw * 0.8);

  // Upper backrest pad (tapered architectural silhouette)
  fillStrokeRect(ctx, -w * 0.5, -s * 0.34, w, s * 0.42, v.pad, palette.equipStroke, lw);
  // Subtle incline shading strip at top of backrest
  ctx.fillStyle = palette.equipInnerLine;
  ctx.fillRect(-w * 0.44, -s * 0.32, w * 0.88, s * 0.09);

  // Lower seat pad
  fillStrokeRect(ctx, -w * 0.44, s * 0.12, w * 0.88, s * 0.22, v.pad, palette.equipStroke, lw);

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
  // Steel perimeter border
  fillStrokeRect(ctx, -half, -half, half * 2, half * 2, palette.rubber, v.frame, Math.max(1.2, lw * 1.2));

  // Center oak lifting inlay
  const inlayW = half * 0.92;
  fillStrokeRect(
    ctx,
    -inlayW * 0.5,
    -half + lw,
    inlayW,
    half * 2 - lw * 2,
    palette.wood,
    palette.woodGrain,
    lw * 0.7,
  );
  // Oak plank grain lines
  ctx.strokeStyle = palette.woodGrain;
  ctx.lineWidth = Math.max(0.5, lw * 0.5);
  for (const gx of [-inlayW * 0.22, 0, inlayW * 0.22]) {
    ctx.beginPath();
    ctx.moveTo(gx, -half + lw * 2);
    ctx.lineTo(gx, half - lw * 2);
    ctx.stroke();
  }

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
  // Internal stack plates lines
  ctx.strokeStyle = palette.metalLight;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 3; i++) {
    const yy = -s * 0.34 + (bh * i) / 4;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.38, yy);
    ctx.lineTo(bw * 0.38, yy);
    ctx.stroke();
  }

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

  // Overhead crossbeam bridge
  fillStrokeRect(ctx, -xOff, -s * 0.07, xOff * 2, s * 0.14, v.frame, palette.equipStroke, lw);
  // Center pull-up grips
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-s * 0.12, -s * 0.11);
  ctx.lineTo(-s * 0.12, s * 0.11);
  ctx.moveTo(s * 0.12, -s * 0.11);
  ctx.lineTo(s * 0.12, s * 0.11);
  ctx.stroke();

  // Left & right weight stacks
  fillStrokeRect(ctx, -xOff - towerW * 0.5, -towerH * 0.5, towerW, towerH, v.frame, palette.equipStroke, lw);
  fillStrokeRect(ctx, xOff - towerW * 0.5, -towerH * 0.5, towerW, towerH, v.frame, palette.equipStroke, lw);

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
  // Weight stack rear column
  fillStrokeRect(ctx, -s * 0.22, -s * 0.38, s * 0.44, s * 0.24, v.frame, palette.equipStroke, lw);
  // Spine rail
  fillStrokeRect(ctx, -s * 0.06, -s * 0.14, s * 0.12, s * 0.48, palette.metalMid, palette.equipStroke, lw * 0.7);
  // Seat pad
  fillStrokeRect(ctx, -s * 0.14, s * 0.1, s * 0.28, s * 0.26, v.pad, palette.equipStroke, lw);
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
  // Diamond-plate footplate at front
  fillStrokeRect(ctx, -s * 0.24, -s * 0.36, s * 0.48, s * 0.22, palette.metalLight, palette.equipStroke, lw);
  // Side weight plate horns
  fillStrokeRect(ctx, -s * 0.4, -s * 0.24, s * 0.12, s * 0.18, palette.plateRed, palette.equipStroke, lw * 0.7);
  fillStrokeRect(ctx, s * 0.28, -s * 0.24, s * 0.12, s * 0.18, palette.plateRed, palette.equipStroke, lw * 0.7);
  // Twin chrome slide rails
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(1, lw);
  ctx.beginPath();
  ctx.moveTo(-s * 0.16, -s * 0.14);
  ctx.lineTo(-s * 0.16, s * 0.12);
  ctx.moveTo(s * 0.16, -s * 0.14);
  ctx.lineTo(s * 0.16, s * 0.12);
  ctx.stroke();
  // Cushioned backrest + seat
  fillStrokeRect(ctx, -s * 0.2, s * 0.08, s * 0.4, s * 0.28, v.pad, palette.equipStroke, lw);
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
  // Side tower housings
  fillStrokeRect(ctx, -half, -half * 0.8, s * 0.14, half * 1.6, v.frame, palette.equipStroke, lw);
  fillStrokeRect(ctx, half - s * 0.14, -half * 0.8, s * 0.14, half * 1.6, v.frame, palette.equipStroke, lw);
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
  // Contoured seat
  fillStrokeRect(ctx, -s * 0.14, s * 0.1, s * 0.28, s * 0.2, v.pad, palette.equipStroke, lw);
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
  // Monorail
  fillStrokeRect(ctx, -s * 0.055, -s * 0.26, s * 0.11, s * 0.68, palette.metalLight, palette.equipStroke, lw * 0.8);
  // Front flywheel fan housing
  ctx.fillStyle = v.frame;
  ctx.beginPath();
  ctx.arc(0, -s * 0.3, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw;
  ctx.stroke();
  // Flywheel vent ring
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  ctx.beginPath();
  ctx.arc(0, -s * 0.3, s * 0.07, 0, Math.PI * 2);
  ctx.stroke();

  // Rear leg stabilizer
  fillStrokeRect(ctx, -s * 0.18, s * 0.38, s * 0.36, s * 0.06, v.frame, palette.equipStroke, lw * 0.7);
  // Foot stretchers
  fillStrokeRect(ctx, -s * 0.16, -s * 0.12, s * 0.1, s * 0.14, palette.padDark, palette.equipStroke, lw * 0.7);
  fillStrokeRect(ctx, s * 0.06, -s * 0.12, s * 0.1, s * 0.14, palette.padDark, palette.equipStroke, lw * 0.7);
  // Sliding seat
  fillStrokeRect(ctx, -s * 0.12, s * 0.08, s * 0.24, s * 0.14, v.pad, palette.equipStroke, lw * 0.8);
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
  // Dark running belt
  const beltW = tw * 0.72;
  const beltH = th * 0.72;
  fillStrokeRect(ctx, -beltW * 0.5, -th * 0.24, beltW, beltH, palette.padDark, palette.equipStroke, lw * 0.8);
  // Belt slat lines
  ctx.strokeStyle = palette.equipInnerLine;
  ctx.lineWidth = Math.max(0.6, lw * 0.6);
  for (let i = 1; i <= 5; i++) {
    const yy = -th * 0.24 + (beltH * i) / 6;
    ctx.beginPath();
    ctx.moveTo(-beltW * 0.42, yy);
    ctx.lineTo(beltW * 0.42, yy);
    ctx.stroke();
  }
  // Front upright console + display screen
  fillStrokeRect(ctx, -tw * 0.52, -th * 0.5, tw * 1.04, th * 0.22, v.frame, palette.equipStroke, lw);
  fillStrokeRect(ctx, -tw * 0.28, -th * 0.45, tw * 0.56, th * 0.11, palette.carGlass, palette.chrome, lw * 0.7);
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
  // Front fan wheel (narrow oval top-down)
  fillStrokeRect(ctx, -s * 0.09, -s * 0.34, s * 0.18, s * 0.26, palette.metalMid, palette.equipStroke, lw);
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
  // Pedals
  fillStrokeRect(ctx, -s * 0.22, 0, s * 0.12, s * 0.06, palette.metalLight, palette.equipStroke, lw * 0.6);
  fillStrokeRect(ctx, s * 0.1, s * 0.04, s * 0.12, s * 0.06, palette.metalLight, palette.equipStroke, lw * 0.6);
  // Saddle
  ctx.fillStyle = v.pad;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.2, s * 0.08, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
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

  // Monitor terminal on counter
  fillStrokeRect(ctx, -s * 0.12, -s * 0.2, s * 0.24, s * 0.09, palette.metalDark, palette.chrome, lw * 0.7);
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
  // Timber counter
  fillStrokeRect(ctx, -cw * 0.5, -s * 0.36, cw, ch, palette.woodEquip, palette.equipStroke, lw);
  // Dual-group stainless espresso machine
  fillStrokeRect(ctx, -cw * 0.36, -s * 0.28, cw * 0.44, ch * 0.56, palette.chrome, palette.equipStroke, lw * 0.8);
  for (const gx of [-cw * 0.24, -cw * 0.06]) {
    ctx.fillStyle = palette.metalDark;
    ctx.beginPath();
    ctx.arc(gx, -s * 0.06, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grinder + cup tray
  ctx.fillStyle = palette.metalDark;
  ctx.beginPath();
  ctx.arc(cw * 0.24, -s * 0.16, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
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
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = Math.max(0.7, lw * 0.75);
  for (let i = 1; i < bays; i++) {
    const lx = -rw * 0.5 + i * bayW;
    ctx.beginPath();
    ctx.moveTo(lx, -rh * 0.5);
    ctx.lineTo(lx, rh * 0.5);
    ctx.stroke();
  }
  // Door lip ticks along front edge
  ctx.strokeStyle = palette.chrome;
  ctx.lineWidth = Math.max(0.8, lw * 0.8);
  for (let i = 0; i < bays; i++) {
    const lx = -rw * 0.5 + (i + 0.25) * bayW;
    ctx.beginPath();
    ctx.moveTo(lx, rh * 0.5);
    ctx.lineTo(lx + bayW * 0.5, rh * 0.5);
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

  // Standalone lap pool tile emblem (4 mini lanes + starting blocks)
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

  // 3 lane dividers (creating 4 lanes)
  ctx.strokeStyle = palette.poolRopeFloatB;
  ctx.lineWidth = Math.max(0.7, lw * 0.7);
  for (let i = 1; i <= 3; i++) {
    const ly = -ih * 0.5 + (ih * i) / 4;
    ctx.beginPath();
    ctx.moveTo(-iw * 0.5, ly);
    ctx.lineTo(iw * 0.5, ly);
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
  // Upper & lower cedar slatted tiers
  fillStrokeRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh, palette.saunaWood, palette.equipStroke, lw);
  ctx.strokeStyle = palette.saunaSlat;
  ctx.lineWidth = Math.max(0.75, lw * 0.75);
  for (let i = 1; i <= 4; i++) {
    const sy = -bh * 0.5 + (bh * i) / 5;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.48, sy);
    ctx.lineTo(bw * 0.48, sy);
    ctx.stroke();
  }
  // Subtle warm stove accent dot in corner
  ctx.fillStyle = palette.metalDark;
  ctx.beginPath();
  ctx.arc(bw * 0.34, -bh * 0.32, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.saunaGlow;
  ctx.beginPath();
  ctx.arc(bw * 0.34, -bh * 0.32, s * 0.04, 0, Math.PI * 2);
  ctx.fill();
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
  // Centered stainless rain shower rose & drain
  ctx.fillStyle = palette.chrome;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.equipStroke;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  // Glass partition lip along front
  ctx.strokeStyle = palette.wallGlassFill;
  ctx.lineWidth = Math.max(1.5, lw * 1.5);
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, w * 0.5);
  ctx.lineTo(w * 0.16, w * 0.5);
  ctx.stroke();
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
  ctx.beginPath();
  ctx.moveTo(-bw * 0.48, -bh * 0.16);
  ctx.lineTo(bw * 0.48, -bh * 0.16);
  ctx.moveTo(-bw * 0.48, bh * 0.16);
  ctx.lineTo(bw * 0.48, bh * 0.16);
  ctx.stroke();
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
