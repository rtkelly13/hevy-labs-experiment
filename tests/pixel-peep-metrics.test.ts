import { describe, expect, it } from 'vitest';
import {
  buildDeterministicProbeState,
  parseRenderProbeConfig,
} from '@/lib/gym/renderProbe';
import {
  analyzeImage,
  compareImages,
  composeContactSheet,
  cropRgba,
  decodePng,
  encodePng,
} from '../scripts/lib/png-metrics.mjs';

function makeCheckerRgba(width: number, height: number, cell: number, accent = false): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dark = ((Math.floor(x / cell) + Math.floor(y / cell)) & 1) === 0;
      const idx = (y * width + x) * 4;
      rgba[idx] = dark ? 48 : accent ? 245 : 230;
      rgba[idx + 1] = dark ? 52 : accent ? 90 : 226;
      rgba[idx + 2] = dark ? 58 : accent ? 36 : 218;
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

describe('renderProbe deterministic state', () => {
  it('produces identical stateHash across repeated parses of the same query', () => {
    const a = buildDeterministicProbeState(
      parseRenderProbeConfig(
        new URLSearchParams(
          'preset=preset-foundry-london&view=plan&floor=gf&theme=print&heatmap=tonnage&focus=rack-1&zoom=3.2&t=0',
        ),
      ),
    );
    const b = buildDeterministicProbeState(
      parseRenderProbeConfig(
        new URLSearchParams(
          'preset=preset-foundry-london&view=plan&floor=gf&theme=print&heatmap=tonnage&focus=rack-1&zoom=3.2&t=0',
        ),
      ),
    );

    expect(a.stateHash).toBe(b.stateHash);
    expect(a.stateHash).toMatch(/^[0-9a-f]{16}$/);
    expect(a.focusTile).toEqual({ x: 1.5, y: 1.5 });
    expect(a.resolvedPan.panX).not.toBe(0);
    expect(a.resolvedPan.panY).not.toBe(0);
  });

  it('changes stateHash when overlays or floor change', () => {
    const gf = buildDeterministicProbeState(parseRenderProbeConfig(new URLSearchParams('floor=gf')));
    const b1 = buildDeterministicProbeState(parseRenderProbeConfig(new URLSearchParams('floor=b1')));
    const desire = buildDeterministicProbeState(
      parseRenderProbeConfig(new URLSearchParams('floor=gf&overlays=desire,muscle')),
    );

    expect(gf.stateHash).not.toBe(b1.stateHash);
    expect(gf.stateHash).not.toBe(desire.stateHash);
    expect(desire.desirePathRibbons.length).toBeGreaterThan(0);
    expect(desire.muscleTerritories).not.toBeNull();
  });
});

describe('png-metrics pure-Node image pipeline', () => {
  it('round-trips RGBA buffers through encodePng/decodePng losslessly', () => {
    const rgba = makeCheckerRgba(32, 24, 4);
    const png = encodePng(32, 24, rgba);
    const decoded = decodePng(png);

    expect(decoded.width).toBe(32);
    expect(decoded.height).toBe(24);
    expect(Buffer.from(decoded.rgba).equals(Buffer.from(rgba))).toBe(true);
  });

  it('analyzes luminance, edge crispness, saturation and pixel diffs accurately', () => {
    const base = { width: 40, height: 40, rgba: makeCheckerRgba(40, 40, 5, false) };
    const hot = { width: 40, height: 40, rgba: makeCheckerRgba(40, 40, 5, true) };

    const baseMetrics = analyzeImage(base);
    const hotMetrics = analyzeImage(hot);
    expect(baseMetrics.edgeCrispness.crispEdgePct).toBeGreaterThan(20);
    expect(hotMetrics.saturation.oversaturatedPct).toBeGreaterThan(baseMetrics.saturation.oversaturatedPct);

    const sameDiff = compareImages(base, base);
    expect(sameDiff.identical).toBe(true);
    expect(sameDiff.changedPixelPct).toBe(0);

    const changedDiff = compareImages(base, hot);
    expect(changedDiff.identical).toBe(false);
    expect(changedDiff.changedPixelPct).toBeGreaterThan(40);
    expect(changedDiff.mae).toBeGreaterThan(10);
  });

  it('crops and stitches contact sheets cleanly', () => {
    const img = { width: 40, height: 40, rgba: makeCheckerRgba(40, 40, 4) };
    const cropped = cropRgba(img, 4, 4, 16, 12);
    expect(cropped.width).toBe(16);
    expect(cropped.height).toBe(12);

    const sheet = composeContactSheet([img, cropped], { cols: 2, tileW: 32, tileH: 20, gap: 4, pad: 6 });
    expect(sheet.width).toBe(6 * 2 + 32 * 2 + 4);
    expect(sheet.height).toBe(6 * 2 + 20);
  });
});
