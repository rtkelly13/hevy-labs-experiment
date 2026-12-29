import type { GymTheme } from '@/lib/gym/schema';
import {
  ART,
  CLUB,
  EXTERIOR_COLORS,
  GYM_ACCENT_COLORS,
  LIGHTING_MOOD_THEMES,
  WALL_STYLE_THEMES,
  WORLD_CHROME_COLORS,
  type ArtDirection,
} from './materials';

// Local elevation coordinates run left to right on screen, even on the reverse orbit.
export const WALL_HEIGHT = 36;
export function wallTexture(
  length: number,
  windowWall: boolean,
  theme: GymTheme,
  direction: ArtDirection,
) {
  const canvas = document.createElement('canvas');
  canvas.width = length * 3;
  canvas.height = WALL_HEIGHT * 3;
  const c = canvas.getContext('2d')!;
  c.scale(3, 3);
  const a = ART[direction],
    wall = WALL_STYLE_THEMES[theme.wallStyle];
  const accent = GYM_ACCENT_COLORS[theme.accent];
  const night = theme.lighting === 'night' || direction === 'dusk';
  const box = (
    color: string | CanvasGradient,
    x: number,
    y: number,
    w: number,
    h: number,
    alpha = 1,
  ) => {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
    c.globalAlpha = 1;
  };
  const white = WORLD_CHROME_COLORS.bubbleBg;
  const face = windowWall ? wall.wallLeft : wall.wallRight;
  if (direction === 'club') {
    const trim = theme.accent === 'cobalt' ? CLUB.teal : accent;
    const gradient = c.createLinearGradient(0, 0, 0, 36);
    gradient.addColorStop(0, CLUB.white);
    gradient.addColorStop(1, CLUB.mint);
    box(gradient, 0, 0, length, 36);
    box(face, 0, 0, length, 36, theme.wallStyle === 'slate' ? 0.07 : 0.36);
    box(trim, 0, 28, length, 8);
    box(CLUB.deep, 0, 34, length, 2);
    box(CLUB.white, 0, 27, length, 1);
    if (windowWall) {
      const n = Math.max(2, Math.round(length / 38));
      for (let i = 0; i < n; i++) {
        const pitch = (length - 6) / n,
          x = 5 + i * pitch,
          w = pitch - 4;
        const sky = c.createLinearGradient(0, 4, 0, 29);
        sky.addColorStop(0, night ? a.pane : LIGHTING_MOOD_THEMES[theme.lighting].windowSky);
        sky.addColorStop(1, night ? CLUB.mint : CLUB.white);
        c.save();
        c.shadowColor = CLUB.deep;
        c.shadowBlur = 5;
        c.shadowOffsetY = 3;
        c.fillStyle = CLUB.white;
        c.beginPath();
        c.roundRect(x - 1, 3, w + 2, 28, 3);
        c.fill();
        c.restore();
        c.save();
        c.beginPath();
        c.roundRect(x, 4, w, 25, 2);
        c.clip();
        box(sky, x, 4, w, 25);
        for (let k = 0; k < 7; k++) {
          c.fillStyle = k % 2 ? CLUB.teal : CLUB.mint;
          c.beginPath();
          c.arc(x + (k * w) / 6, 30, 4 + ((k * 7 + i) % 6), 0, Math.PI * 2);
          c.fill();
        }
        c.save();
        c.transform(1, 0, -0.55, 1, 10, 0);
        box(CLUB.white, x + w * 0.32, 3, 4, 30, 0.36);
        box(CLUB.white, x + w * 0.32 + 6, 3, 1.4, 30, 0.55);
        c.restore();
        box(CLUB.white, x + w / 2 - 1, 3, 1.4, 30);
        box(CLUB.white, x, 10, w, 1.2);
        c.restore();
      }
    } else {
      // Painted mural and a backlit studio wordmark.
      for (const s of [-1, 1]) {
        const edge = s < 0 ? 0 : length;
        for (const [radius, colour] of [
          [39, trim],
          [32, CLUB.gold],
          [24, CLUB.coral],
        ] as const) {
          c.fillStyle = colour;
          c.beginPath();
          c.arc(edge, 34, radius, 0, Math.PI * 2);
          c.fill();
        }
        if (length > 125) {
          c.strokeStyle = trim;
          c.lineWidth = 2.6;
          c.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const x = edge - s * (41 + 6 * i);
            c.beginPath();
            c.moveTo(x, 19);
            c.lineTo(x + 5, 10);
            c.stroke();
          }
        }
      }
      const width = Math.min(length * 0.54, 75);
      c.fillStyle = CLUB.deep;
      c.beginPath();
      c.roundRect((length - width) / 2, 4, width, 21, 10.5);
      c.fill();
      c.fillStyle = CLUB.white;
      c.font = '900 italic 15px sans-serif';
      c.textAlign = 'center';
      c.fillText('HEVY', length * 0.5, 20, width - 8);
    }
    box(CLUB.deep, 0, 0, length, 1.3, 0.22);
    return canvas;
  }
  box(face, 0, 0, length, 36);
  box(
    direction === 'storybook' ? a.curb : a.shade,
    0,
    0,
    length,
    36,
    direction === 'storybook' ? 0.43 : 0.2,
  );
  if (wall.pattern === 'slats') {
    for (let x = 0; x < length; x += 4) {
      box(wall.seamColor, x, 0, 1, 36);
      box(a.curb, x + 1, 0, 0.5, 36, 0.5);
    }
  } else {
    const row = wall.pattern === 'brick' ? 4 : wall.pattern === 'tile' ? 6 : 12;
    const pitch = wall.pattern === 'tile' ? 6 : row * 2;
    for (let y = 0; y < 36; y += row) {
      box(wall.seamColor, 0, y, length, 0.6);
      for (let x = (y / row) % 2 && wall.pattern === 'brick' ? -pitch / 2 : 0; x < length; x += pitch) {
        box(wall.seamColor, x, y, 0.6, row);
        if ((x + y * 3) % 7 < 3) box(a.curb, x + 1, y + 1, pitch - 1, row - 1, 0.09);
      }
    }
  }
  box(a.ink, 0, 30, length, 6, 0.42);
  box(wall.baseboard, 0, 32, length, 4);
  box(a.curb, 0, 31, length, 1);
  box(a.ink, 0, 0, length, 5);
  box(accent, 0, 1, length, 2);
  box(a.ink, 0, 5, length, 2, 0.28);
  const post = (x: number) => {
    box(a.ink, x, 0, 6, 36, 0.45);
    box(a.timber, x, 0, 3, 35);
    box(a.curb, x, 0, 1, 35, 0.65);
    box(a.ink, x - 1, 29, 5, 7);
    box(a.curb, x - 1, 29, 5, 1);
  };
  post(1);
  post(length - 5);
  const pane = (x: number, w: number) => {
    box(a.ink, x - 2, 6, w + 4, 24);
    const sky = c.createLinearGradient(0, 7, 0, 27);
    sky.addColorStop(0, night ? a.pane : LIGHTING_MOOD_THEMES[theme.lighting].windowSky);
    sky.addColorStop(1, night ? a.light : white);
    box(sky, x, 7, w, 20);
    for (let j = 0; j < w - 3; j += 4) {
      const h = 3 + ((j * 7) % 9);
      box(a.ink, x + j, 27 - h, 4, h, night ? 0.66 : 0.23);
      if (night) box(a.light, x + j + 1, 28 - h, 1, 1);
    }
    c.save();
    c.beginPath();
    c.rect(x, 7, w, 20);
    c.clip();
    c.transform(1, 0, -0.55, 1, 12, 0);
    for (let i = x; i < x + w; i += 25) {
      box(white, i, 7, 4, 20, 0.2);
      box(white, i + 6, 7, 1, 20, 0.3);
    }
    c.restore();
    for (let i = 1, n = Math.max(1, Math.round(w / 13)); i < n; i++)
      box(a.ink, x + (i * w) / n, 7, 1.5, 20);
    box(a.ink, x, 12, w, 1.2);
    box(a.curb, x - 3, 28, w + 6, 1.6);
    box(a.ink, x - 2, 30, w + 5, 1, 0.38);
  };
  if (windowWall) {
    const bays = Math.max(1, Math.floor(length / 48));
    for (let i = 0; i < bays; i++) {
      const pitch = (length - 6) / bays;
      pane(9 + i * pitch, pitch - 12);
      if (i) post(2 + i * pitch);
    }
  } else {
    const w = Math.min(74, length - 16),
      x = (length - w) / 2;
    for (let i = 8; i < length - 8; i += 3)
      if (i < x - 2 || i > x + w + 2) box(a.timber, i, 5, 1.6, 26, 0.75);
    box(a.ink, x - 1, 7, w + 2, 21, 0.45);
    box(a.ink, x, 6, w, 20);
    box(accent, x + 1, 7, w - 2, 1);
    box(accent, x + 1, 24, w - 2, 1);
    c.save();
    c.shadowColor = direction === 'dusk' ? a.light : accent;
    c.shadowBlur = direction === 'print' ? 0 : 10;
    c.fillStyle = direction === 'dusk' ? a.light : white;
    c.textAlign = 'center';
    c.font = '900 italic 15px sans-serif';
    c.fillText('HEVY', length / 2, 21, w - 8);
    c.restore();
    if (length >= 116) {
      const mid = x / 2;
      box(a.ink, mid - 11, 11, 22, 10);
      c.font = 'bold 6.8px monospace';
      c.textAlign = 'center';
      c.fillStyle = EXTERIOR_COLORS.neonGlow;
      c.fillText('06:30', mid, 18.5);
      const cx = length - mid;
      box(a.ink, cx - 11, 10, 22, 13);
      box(a.light, cx - 9, 16, 18, 1.5);
      for (const s of [-1, 1]) {
        box(a.light, cx + s * 5 - 1, 12, 2, 9);
        box(a.light, cx + s * 8 - 1, 14, 2, 5);
      }
    }
  }
  return canvas;
}
