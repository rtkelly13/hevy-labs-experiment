import { worldToScreen, type VoxelCameraState } from './camera';
import { LIGHT_LAB as palette } from './materials';
import type { LightingMix } from './lighting';

function surface() {
  return document.createElement('canvas').getContext('2d')!;
}

function grainTile() {
  const tile = surface();
  tile.canvas.width = tile.canvas.height = 128;
  let seed = 841;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      tile.fillStyle = seed >>> 31 === 0 ? palette.grainDark : palette.grainLight;
      tile.globalAlpha = ((seed >>> 8) & 65535) / 65536;
      tile.fillRect(x, y, 1, 1);
    }
  }
  return tile.canvas;
}

// Window positions are world anchored. The cutaway picks a new window wall
// at each half turn, so mirror the source and direction with it.
export function windowShafts(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  cam: VoxelCameraState,
  yaw: number,
  w: number,
  h: number,
  mix: LightingMix,
) {
  if (!mix.shafts) return;
  const origin = Math.sin(yaw) >= 0 ? 0 : w;
  const end = origin === 0 ? w * 0.64 : w * 0.36;
  const tilt = Math.cos(yaw) >= 0 ? 1 : -1;
  const project = (x: number, y: number, z: number) => worldToScreen(x, y, z, cam, viewW, viewH, yaw);
  const colour = mix.warmth < 0 ? palette.haze : palette.sun;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const bays = Math.max(1, Math.round(h / 42));
  for (let i = 0; i < bays; i++) {
    const y = ((i + 0.5) * h) / bays;
    const half = (h / bays) * 0.28;
    const offset = tilt * Math.min(25, h * 0.15);
    for (const z of [0, 25]) {
      const a = project(origin, y - half, z),
        b = project(origin, y + half, z);
      const c = project(end, y + half * 1.25 + offset, 0),
        d = project(end, y - half * 1.25 + offset, 0);
      const grad = ctx.createLinearGradient(a.sx, a.sy, d.sx, d.sy);
      grad.addColorStop(0, colour);
      grad.addColorStop(0.5, colour + '80');
      grad.addColorStop(1, colour + '00');
      ctx.globalAlpha = mix.shafts * (z ? 0.004 : 0.006);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      for (const p of [b, c, d]) ctx.lineTo(p.sx, p.sy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export class LightingPass {
  private blur?: CanvasRenderingContext2D;
  private noise?: HTMLCanvasElement;

  // A reduced image and a vertical alpha mask approximate a shallow focal
  // plane in screen space. No scene depth or full-frame pixel readback.
  private tiltShift(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
    const b = (this.blur ??= surface());
    const scale = 2 + strength * 0.075;
    const bw = Math.ceil(w / scale),
      bh = Math.ceil(h / scale);
    if (b.canvas.width !== bw || b.canvas.height !== bh) {
      b.canvas.width = bw;
      b.canvas.height = bh;
    }
    b.globalCompositeOperation = 'copy';
    b.imageSmoothingQuality = 'high';
    b.drawImage(ctx.canvas, 0, 0, bw, bh);
    b.globalCompositeOperation = 'destination-in';
    const mask = b.createLinearGradient(0, 0, 0, bh);
    mask.addColorStop(0, palette.ink);
    mask.addColorStop(0.16, palette.ink);
    mask.addColorStop(0.4, 'transparent');
    mask.addColorStop(0.62, 'transparent');
    mask.addColorStop(0.86, palette.ink);
    mask.addColorStop(1, palette.ink);
    b.fillStyle = mask;
    b.fillRect(0, 0, bw, bh);
    ctx.globalAlpha = Math.min(1, strength * 0.012);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(b.canvas, 0, 0, w, h);
  }

  finish(ctx: CanvasRenderingContext2D, w: number, h: number, mix: LightingMix) {
    ctx.save();
    const wash = (color: string | CanvasGradient, mode: GlobalCompositeOperation, alpha: number) => {
      ctx.globalCompositeOperation = mode;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
    };
    if (mix.warmth) {
      const cool = mix.warmth < 0;
      const amount = Math.abs(mix.warmth) / 100;
      wash(cool ? palette.cold : palette.warm, 'soft-light', amount * 0.8);
      wash(cool ? palette.ink : palette.warm, 'source-over', amount * (cool ? 0.31 : 0.13));
    }
    if (mix.contrast > 0) {
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = mix.contrast * 0.008;
      ctx.drawImage(ctx.canvas, 0, 0, w, h);
    } else if (mix.contrast < 0) {
      wash(palette.fade, 'source-over', -mix.contrast * 0.0038);
    }
    if (mix.focus) {
      ctx.globalCompositeOperation = 'source-over';
      this.tiltShift(ctx, w, h, mix.focus);
    }
    if (mix.vignette) {
      ctx.save();
      ctx.scale(w, h);
      const vignette = ctx.createRadialGradient(0.5, 0.5, 0.21, 0.5, 0.5, 0.72);
      vignette.addColorStop(0, palette.ink + '00');
      vignette.addColorStop(1, palette.ink);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = mix.vignette * 0.009;
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, 1, 1);
      ctx.restore();
    }
    if (mix.grain) {
      const noise = ctx.createPattern((this.noise ??= grainTile()), 'repeat');
      if (noise) {
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = mix.grain * 0.00195;
        ctx.fillStyle = noise;
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
  }
}

// Source-driven bloom stays confined to emitters, avoiding a glow on pale
// pavement and heatmap markers in the absence of an HDR buffer.
export function bloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  strength: number,
  cool: boolean,
) {
  const color = cool ? palette.haze : palette.sun;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r);
  halo.addColorStop(0, color);
  halo.addColorStop(0.24, color + '90');
  halo.addColorStop(1, color + '00');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = strength * 0.009;
  ctx.fillStyle = halo;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
