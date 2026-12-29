import { describe, expect, it } from 'vitest';
import { PRESET_GYMS } from '@/lib/gym/presets';
import {
  computeAllFloorsLayout,
  computeFlowRibbonMetrics,
  computeSingleLevelTransform,
  hitTestAllFloorsPanel,
  screenToAllFloorsTile,
  screenToGridTile,
} from '@/components/gym/topdown/renderer';
import {
  OCEAN_DEPTH_RAMP,
  SOLAR_DISTANCE_RAMP,
  TOPDOWN_PALETTES,
  getMuscleTerritoryStyle,
  sampleFlowRibbonColors,
  sampleOceanDepth,
  sampleSolarDistance,
  sampleSolarDistanceRgba,
} from '@/components/gym/topdown/topdownPalette';

describe('topdownPalette ramps', () => {
  it('interpolates sampleSolarDistance smoothly across 0..1 and clamps out-of-range inputs', () => {
    expect(sampleSolarDistance(0)).toBe(SOLAR_DISTANCE_RAMP[0]);
    expect(sampleSolarDistance(1)).toBe(SOLAR_DISTANCE_RAMP[SOLAR_DISTANCE_RAMP.length - 1]);
    expect(sampleSolarDistance(-0.5)).toBe(SOLAR_DISTANCE_RAMP[0]);
    expect(sampleSolarDistance(1.8)).toBe(SOLAR_DISTANCE_RAMP[SOLAR_DISTANCE_RAMP.length - 1]);

    // 7 stops => index 3 at t = 0.5 is exact stop #CF4238
    expect(sampleSolarDistance(0.5)).toBe('#CF4238');

    // Midpoint between stop 0 (#050F1E) and stop 1 (#3841A7)
    const quarterStop = sampleSolarDistance(1 / 12);
    expect(quarterStop).toMatch(/^#[0-9A-F]{6}$/);
    expect(quarterStop).not.toBe(SOLAR_DISTANCE_RAMP[0]);
    expect(quarterStop).not.toBe(SOLAR_DISTANCE_RAMP[1]);

    // RGBA helper returns valid rgba() string
    expect(sampleSolarDistanceRgba(1, 0.5)).toBe('rgba(255, 207, 103, 0.500)');
    expect(sampleSolarDistanceRgba(Number.NaN, 0.25)).toBe('rgba(5, 15, 30, 0.250)');
  });

  it('interpolates sampleOceanDepth smoothly across 0..1 and clamps out-of-range inputs', () => {
    expect(sampleOceanDepth(0)).toBe(OCEAN_DEPTH_RAMP[0]);
    expect(sampleOceanDepth(1)).toBe(OCEAN_DEPTH_RAMP[OCEAN_DEPTH_RAMP.length - 1]);
    expect(sampleOceanDepth(-2)).toBe(OCEAN_DEPTH_RAMP[0]);
    expect(sampleOceanDepth(4)).toBe(OCEAN_DEPTH_RAMP[OCEAN_DEPTH_RAMP.length - 1]);

    const mid = sampleOceanDepth(0.5);
    expect(mid).toMatch(/^#[0-9A-F]{6}$/);
    expect(mid).not.toBe(OCEAN_DEPTH_RAMP[0]);
    expect(mid).not.toBe(OCEAN_DEPTH_RAMP[OCEAN_DEPTH_RAMP.length - 1]);
  });
});

describe('computeSingleLevelTransform & screenToGridTile', () => {
  it('computes a centered architectural transform and round-trips every grid tile accurately', () => {
    const transform = computeSingleLevelTransform({
      width: 960,
      height: 600,
      gridWidth: 14,
      gridHeight: 10,
      levelId: 'gf',
      hasSiteApron: true,
    });

    expect(transform.tilePx).toBeGreaterThan(20);
    expect(transform.sheetX).toBeGreaterThan(0);
    expect(transform.sheetY).toBeGreaterThan(0);
    expect(transform.originX).toBeGreaterThan(transform.sheetX);
    expect(transform.originY).toBeGreaterThan(transform.sheetY);

    // Test corners and interior tiles round-trip
    const testCoords = [
      { x: 0, y: 0 },
      { x: 13, y: 0 },
      { x: 0, y: 9 },
      { x: 13, y: 9 },
      { x: 6, y: 4 },
    ];
    for (const { x, y } of testCoords) {
      const sx = transform.originX + (x + 0.5) * transform.tilePx;
      const sy = transform.originY + (y + 0.5) * transform.tilePx;
      expect(screenToGridTile(sx, sy, transform)).toEqual({ x, y, levelId: 'gf' });
    }

    // Out-of-bounds points outside the building footprint return null
    expect(screenToGridTile(transform.originX - 2, transform.originY + 5, transform)).toBeNull();
    expect(
      screenToGridTile(
        transform.originX + transform.gridW * transform.tilePx + 2,
        transform.originY + 5,
        transform,
      ),
    ).toBeNull();
    expect(
      screenToGridTile(
        transform.originX + 5,
        transform.originY + transform.gridH * transform.tilePx + 2,
        transform,
      ),
    ).toBeNull();
  });

  it('preserves screenToGridTile accuracy under zoom and pan offsets', () => {
    const zoomed = computeSingleLevelTransform({
      width: 840,
      height: 520,
      gridWidth: 12,
      gridHeight: 10,
      levelId: 'b1',
      hasSiteApron: false,
      zoom: 1.75,
      panX: 42,
      panY: -28,
    });

    const sx = zoomed.originX + 7.5 * zoomed.tilePx;
    const sy = zoomed.originY + 3.5 * zoomed.tilePx;
    expect(screenToGridTile(sx, sy, zoomed)).toEqual({ x: 7, y: 3, levelId: 'b1' });
  });
});

describe('computeAllFloorsLayout', () => {
  const foundry = PRESET_GYMS.find((g) => g.id === 'preset-foundry-london');
  const wfhStudio = PRESET_GYMS.find((g) => g.id === 'preset-wfh-studio-london');

  it('lays out 3-floor preset-foundry-london side-by-side on wide viewports and 2-up on narrow viewports', () => {
    expect(foundry).toBeDefined();
    if (!foundry) return;
    expect(foundry.levels).toHaveLength(3);

    const wide = computeAllFloorsLayout({
      width: 1120,
      height: 580,
      levels: foundry.levels,
    });
    expect(wide.columns).toBe(3);
    expect(wide.rows).toBe(1);
    expect(wide.panels.map((p) => p.code)).toEqual(['B1', 'GF', 'L1']);

    // Verify panels are non-overlapping left-to-right
    expect(wide.panels[0].panelX + wide.panels[0].panelW).toBeLessThan(wide.panels[1].panelX);
    expect(wide.panels[1].panelX + wide.panels[1].panelW).toBeLessThan(wide.panels[2].panelX);

    // Round-trip tile hit-test on every floor panel
    for (const panel of wide.panels) {
      const sx = panel.transform.originX + 2.5 * panel.transform.tilePx;
      const sy = panel.transform.originY + 3.5 * panel.transform.tilePx;
      expect(screenToAllFloorsTile(sx, sy, wide)).toEqual({
        x: 2,
        y: 3,
        levelId: panel.levelId,
      });
      expect(hitTestAllFloorsPanel(sx, sy, wide)?.levelId).toBe(panel.levelId);
    }

    // Medium / narrow viewport switches cleanly to 2-up grid (2 columns, 2 rows)
    const medium = computeAllFloorsLayout({
      width: 640,
      height: 540,
      levels: foundry.levels,
    });
    expect(medium.columns).toBe(2);
    expect(medium.rows).toBe(2);
    expect(medium.panels).toHaveLength(3);
    expect(medium.panels[2].panelY).toBeGreaterThan(medium.panels[0].panelY);
  });

  it('lays out 1-floor preset-wfh-studio-london as a single unified panel', () => {
    expect(wfhStudio).toBeDefined();
    if (!wfhStudio) return;
    expect(wfhStudio.levels).toHaveLength(1);

    const layout = computeAllFloorsLayout({
      width: 900,
      height: 540,
      levels: wfhStudio.levels,
    });

    expect(layout.columns).toBe(1);
    expect(layout.rows).toBe(1);
    expect(layout.panels).toHaveLength(1);
    expect(layout.panels[0].code).toBe('GF');
    expect(layout.panels[0].transform.gridW).toBe(8);
    expect(layout.panels[0].transform.gridH).toBe(8);

    const sx = layout.panels[0].transform.originX + 4.5 * layout.panels[0].transform.tilePx;
    const sy = layout.panels[0].transform.originY + 5.5 * layout.panels[0].transform.tilePx;
    expect(screenToAllFloorsTile(sx, sy, layout)).toEqual({
      x: 4,
      y: 5,
      levelId: 'gf',
    });
  });
});

describe('flow ribbons & muscle territory overlays', () => {
  it('scales desire-path flow ribbon stroke width and opacity monotonically with occurrences', () => {
    const low = computeFlowRibbonMetrics(1, 10, 40);
    const high = computeFlowRibbonMetrics(10, 10, 40);

    expect(low.weight).toBeCloseTo(0.1);
    expect(high.weight).toBeCloseTo(1);
    expect(high.strokeWidth).toBeGreaterThan(low.strokeWidth);
    expect(high.glowWidth).toBeGreaterThan(high.strokeWidth);

    const lowColors = sampleFlowRibbonColors(low.weight, 'print');
    const highColors = sampleFlowRibbonColors(high.weight, 'blueprint');
    expect(lowColors.core).toMatch(/^rgba\(/);
    expect(highColors.glow).toMatch(/^rgba\(/);
  });

  it('resolves curated editorial muscle territory styles & short labels across print and blueprint themes', () => {
    const quads = getMuscleTerritoryStyle('quadriceps', 'print');
    const back = getMuscleTerritoryStyle('upper back', 'blueprint');
    const custom = getMuscleTerritoryStyle('forearm flexors', 'print');

    expect(quads.shortLabel).toBe('QUADS');
    expect(quads.fill).toMatch(/^rgba\(/);
    expect(back.shortLabel).toBe('BACK');
    expect(back.badgeBg).toMatch(/^#[0-9A-F]{6}$/);
    expect(custom.shortLabel).toBe('FOREARM F');
  });

  it('uses light architectural stone-grey rubber and muted sage turf in print palette for greyscale legibility', () => {
    const print = TOPDOWN_PALETTES.print;
    expect(print.rubber).toBe('#C2C0B8');
    expect(print.rubberSeam).toBe('#B5B2A8');
    expect(print.turf).toBe('#7D9476');
  });
});
