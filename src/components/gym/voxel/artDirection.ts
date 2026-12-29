import { ART, PRINT_INKS, WORLD_CHROME_COLORS, hexToRgb, type ArtDirection } from './materials';

const pigments = PRINT_INKS.map(hexToRgb);

// Separate neutral planes from the two spot-colour families before quantising.
function printInk(r: number, g: number, b: number, value: number) {
  if (value < 50) return 0;
  if (Math.max(r, g, b) - Math.min(r, g, b) < 35) {
    if (value < 95) return 1;
    if (value < 155) return 2;
    return value < 195 ? 3 : 4;
  }
  if (r > g && r > b) {
    if (g > r * 0.7) return 6;
    return r > 225 ? 9 : 5;
  }
  if (g > b * 0.85) return value < 128 ? 7 : 8;
  return 1;
}

// Applied once to a texture or a strip of slices, never to the full viewport.
export function finishSurface(ctx: CanvasRenderingContext2D, direction: ArtDirection, sprite = false) {
  if (direction === 'club' && !sprite) return;
  const { width, height } = ctx.canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    const value = (r * 2 + g * 3 + b) / 6;
    if (direction === 'print') {
      data.set(pigments[printInk(r, g, b, value)], i);
    } else if (direction === 'club') {
      data[i] = r * 1.08 + 7;
      data[i + 1] = g * 1.06 + 12;
      data[i + 2] = b + 15;
    } else if (direction === 'storybook') {
      data[i] = r * 0.94 + 22;
      data[i + 1] = g * 0.9 + 12;
      data[i + 2] = b * 0.78 + 26;
    } else if (direction === 'toy') {
      const edge = sprite && !data[i - width * 4 + 3] ? 32 : 0;
      data[i] = r * 1.38 - value * 0.26 + edge;
      data[i + 1] = g * 1.32 - value * 0.21 + edge;
      data[i + 2] = b * 1.25 - value * 0.15 + edge;
    } else {
      data[i] = r * 1.13 - 9;
      data[i + 1] = g * 0.91;
      data[i + 2] = b * 0.94 + 28;
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function backdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  direction: ArtDirection,
  time: number,
) {
  const art = ART[direction];
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, art.sky);
  sky.addColorStop(1, art.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  if (direction === 'club') {
    const glow = ctx.createRadialGradient(w * 0.4, h * 0.33, 0, w * 0.4, h * 0.33, w * 0.66);
    glow.addColorStop(0, art.curb);
    glow.addColorStop(1, art.curb + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  } else if (direction === 'print') {
    ctx.fillStyle = art.ink;
    ctx.globalAlpha = 0.18;
    for (let y = 0; y < h; y += 9) for (let x = (y % 2) * 4; x < w; x += 9) ctx.fillRect(x, y, 1, 1);
  } else if (direction === 'dusk') {
    ctx.fillStyle = art.light;
    for (let i = 0; i < 75; i++) {
      ctx.globalAlpha = 0.44 + 0.3 * Math.sin(i + time / 800);
      ctx.fillRect((i * 137.7) % w, (i * i * 13.5) % (h * 0.55), i % 3 ? 1 : 2, 1);
    }
  } else {
    ctx.fillStyle = WORLD_CHROME_COLORS.bubbleBg;
    ctx.globalAlpha = 0.21;
    for (let i = 0; i < 7; i++) {
      const x = ((time * 0.004 + i * 193) % (w + 180)) - 90,
        y = 24 + ((i * 109) % (h * 0.45));
      ctx.beginPath();
      ctx.roundRect(x - 65, y, 130, 12, 6);
      ctx.roundRect(x - 35, y - 10, 75, 20, 10);
      ctx.roundRect(x - 10, y - 18, 32, 22, 11);
      ctx.fill();
    }
  }
  ctx.restore();
}
