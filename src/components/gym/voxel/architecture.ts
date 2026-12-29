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
    // Mature architectural cutaway wall: flat limestone field, concrete
    // entablature and baseboard, calm glazing with tall mullions (window wall)
    // or a matte stone signage plaque (non-window wall).
    box(CLUB.stone, 0, 0, length, 36);
    box(face, 0, 0, length, 36, 0.16);
    box(CLUB.concrete, 0, 31, length, 5);
    box(CLUB.ink, 0, 30.6, length, 1);
    box(CLUB.ink, 0, 35.4, length, 0.8);
    box(CLUB.timber, 0, 0, length, 1.6);
    box(CLUB.ink, 0, 1.6, length, 0.7, 0.35);
    if (windowWall) {
      const bays = Math.max(2, Math.round(length / 40));
      for (let i = 0; i < bays; i++) {
        const pitch = (length - 6) / bays,
          x = 5 + i * pitch,
          w = pitch - 7,
          top = 5,
          bot = 30;
        box(CLUB.glassDeep, x, top, w, bot - top);
        box(CLUB.glass, x, top, w, (bot - top) * 0.55);
        box(CLUB.mullion, x - 1.5, top - 1, w + 3, 1.2);
        box(CLUB.mullion, x - 1.5, bot - 0.5, w + 3, 1.2);
        for (let m = 1; m < 3; m++) box(CLUB.mullion, x + (m * w) / 3, top, 1, bot - top);
        box(CLUB.mullion, x, top + (bot - top) * 0.55 - 0.5, w, 1);
        box(CLUB.ink, x - 1.5, top - 1, w + 3, bot - top + 2, 0.16);
      }
    } else {
      box(CLUB.timber, 0, 8, length, 1.1);
      box(CLUB.ink, 0, 9.1, length, 0.6, 0.3);
      for (let x = 0; x < length; x += 16) box(CLUB.stoneDark, x, 9, 0.7, 21, 0.4);
      const w = Math.min(length * 0.34, 64),
        sx = (length - w) / 2,
        sy = 12;
      box(CLUB.sign, sx - 2, sy, w + 4, 7.5);
      box(CLUB.ink, sx - 2, sy, w + 4, 0.8, 0.55);
      c.fillStyle = CLUB.signText;
      c.font = '600 8px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('HEVY', length * 0.5, sy + 4, w - 6);
    }
    box(CLUB.ink, 0, 0, length, 0.8, 0.22);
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
