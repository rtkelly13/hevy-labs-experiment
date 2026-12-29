import { describe, expect, it } from 'vitest';
import {
  SAMPLE_OSM_FOOTPRINTS,
  buildOverpassGymQuery,
  computeAcquisitionReadiness,
  estimateWalkthroughCost,
  importGeoJsonFootprintToGym,
  type OverpassResponse,
} from '@/lib/gym/acquisition';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { GYM_SPEC_VERSION, getAllStations, parseGymSpec, type GymSpec } from '@/lib/gym/schema';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Multi-funnel gym data acquisition pipeline', () => {
  const snapshot = buildDemoSnapshot();

  it('converts all 3 SAMPLE_OSM_FOOTPRINTS into valid GymSpec 0.1-beta layouts with centroids and perimeter walls', () => {
    expect(SAMPLE_OSM_FOOTPRINTS).toHaveLength(3);

    for (const sample of SAMPLE_OSM_FOOTPRINTS) {
      const result = importGeoJsonFootprintToGym(sample.geojson, {
        floors: sample.floors,
        surroundings: sample.surroundings,
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) continue;

      const parsed = parseGymSpec(result.gym);
      expect(parsed.ok).toBe(true);
      expect(result.gym.schemaVersion).toBe(GYM_SPEC_VERSION);
      expect(result.gym.levels).toHaveLength(sample.floors);
      expect(result.gym.location?.city).toBe(sample.city);
      expect(result.gym.location?.country).toBe(sample.country);
      expect(result.metrics.gridWidth).toBeGreaterThanOrEqual(8);
      expect(result.metrics.gridWidth).toBeLessThanOrEqual(20);
      expect(result.metrics.gridHeight).toBeGreaterThanOrEqual(8);
      expect(result.metrics.gridHeight).toBeLessThanOrEqual(20);
      expect(result.metrics.wallSegmentCount).toBeGreaterThanOrEqual(4);
      expect(result.metrics.stationCount).toBeGreaterThan(0);

      // Every level has perimeter walls, non-overlapping stations, and no station placed on void tiles
      for (const level of result.gym.levels) {
        expect(level.walls?.length ?? 0).toBeGreaterThanOrEqual(4);
        const voidCoords = new Set(
          level.floors.filter((f) => f.kind === 'void').map((f) => `${f.x},${f.y}`),
        );
        const stationCoords = new Set<string>();
        for (const st of level.stations) {
          const key = `${st.x},${st.y}`;
          expect(voidCoords.has(key)).toBe(false);
          expect(stationCoords.has(key)).toBe(false);
          stationCoords.add(key);
        }
      }
    }

    // Specifically verify London L-Shape produces exterior void cutout tiles & realistic London centroid
    const london = SAMPLE_OSM_FOOTPRINTS.find((s) => s.id === 'london-l-shape-club')!;
    const londonRes = importGeoJsonFootprintToGym(london.geojson, { floors: 2 });
    expect(londonRes.ok).toBe(true);
    if (londonRes.ok) {
      expect(londonRes.metrics.centroid.lat).toBeGreaterThan(51.5);
      expect(londonRes.metrics.centroid.lat).toBeLessThan(51.55);
      expect(londonRes.metrics.centroid.lng).toBeGreaterThan(-0.12);
      expect(londonRes.metrics.centroid.lng).toBeLessThan(-0.05);
      expect(londonRes.metrics.exteriorTileCount).toBeGreaterThan(0);
      const gf = londonRes.gym.levels.find((l) => l.id === 'gf')!;
      expect(gf.floors.some((f) => f.kind === 'void')).toBe(true);
      expect(gf.walls?.length ?? 0).toBeGreaterThanOrEqual(6);
    }

    // Verify Tokyo narrow 2-floor lot has reciprocal multi-floor connectors & Tokyo centroid
    const tokyo = SAMPLE_OSM_FOOTPRINTS.find((s) => s.id === 'tokyo-two-floor-lot')!;
    const tokyoRes = importGeoJsonFootprintToGym(tokyo.geojson, { floors: 2 });
    expect(tokyoRes.ok).toBe(true);
    if (tokyoRes.ok) {
      expect(tokyoRes.metrics.centroid.lat).toBeGreaterThan(35.6);
      expect(tokyoRes.metrics.centroid.lng).toBeGreaterThan(139.6);
      expect(tokyoRes.gym.levels).toHaveLength(2);
      expect(tokyoRes.gym.levels.every((l) => (l.connectors?.length ?? 0) > 0)).toBe(true);
    }

    // Verify Berlin warehouse footprint area & Berlin centroid
    const berlin = SAMPLE_OSM_FOOTPRINTS.find((s) => s.id === 'berlin-warehouse')!;
    const berlinRes = importGeoJsonFootprintToGym(berlin.geojson);
    expect(berlinRes.ok).toBe(true);
    if (berlinRes.ok) {
      expect(berlinRes.metrics.centroid.lat).toBeGreaterThan(52.45);
      expect(berlinRes.metrics.centroid.lng).toBeGreaterThan(13.35);
      expect(berlinRes.metrics.footprintAreaSqm).toBeGreaterThan(300);
      expect(berlinRes.gym.levels).toHaveLength(1);
    }
  });

  it('imports Overpass API elements[].geometry responses, raw arrays, FeatureCollections, and bare Polygons', () => {
    const overpassPayload: OverpassResponse = {
      version: 0.6,
      generator: 'Overpass API',
      elements: [
        {
          type: 'way',
          id: 778899,
          tags: {
            name: 'Canal Side Barbell',
            leisure: 'fitness_centre',
            'addr:city': 'Dublin',
            'addr:country': 'Ireland',
            'building:levels': '2',
          },
          geometry: [
            { lat: 53.3499, lon: -6.2605 },
            { lat: 53.3499, lon: -6.2602 },
            { lat: 53.3497, lon: -6.2602 },
            { lat: 53.3497, lon: -6.2605 },
            { lat: 53.3499, lon: -6.2605 },
          ],
        },
      ],
    };

    const overpassResult = importGeoJsonFootprintToGym(overpassPayload, {
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });
    expect(overpassResult.ok).toBe(true);
    if (overpassResult.ok) {
      expect(overpassResult.metrics.sourceFormat).toBe('overpass');
      expect(parseGymSpec(overpassResult.gym).ok).toBe(true);
      expect(overpassResult.gym.name).toBe('Canal Side Barbell');
      expect(overpassResult.gym.location?.city).toBe('Dublin');
      expect(overpassResult.gym.location?.country).toBe('Ireland');
      expect(overpassResult.gym.levels).toHaveLength(2);
      expect(getAllStations(overpassResult.gym).length).toBeGreaterThan(0);
    }

    // Direct array of Overpass elements as JSON string
    const arrayResult = importGeoJsonFootprintToGym(JSON.stringify(overpassPayload.elements));
    expect(arrayResult.ok).toBe(true);
    if (arrayResult.ok) {
      expect(arrayResult.metrics.sourceFormat).toBe('overpass');
      expect(parseGymSpec(arrayResult.gym).ok).toBe(true);
    }

    // GeoJSON FeatureCollection & bare Polygon
    const sampleFeature = SAMPLE_OSM_FOOTPRINTS[2].geojson;
    const fcResult = importGeoJsonFootprintToGym({
      type: 'FeatureCollection',
      features: [sampleFeature],
    });
    expect(fcResult.ok).toBe(true);
    if (fcResult.ok) {
      expect(fcResult.metrics.sourceFormat).toBe('geojson-feature-collection');
      expect(parseGymSpec(fcResult.gym).ok).toBe(true);
    }

    const polyResult = importGeoJsonFootprintToGym(sampleFeature.geometry, {
      exteriorFloor: 'concrete',
    });
    expect(polyResult.ok).toBe(true);
    if (polyResult.ok) {
      expect(polyResult.metrics.sourceFormat).toBe('geojson-polygon');
      expect(parseGymSpec(polyResult.gym).ok).toBe(true);
    }

    // Invalid inputs return clear errors
    expect(importGeoJsonFootprintToGym('').ok).toBe(false);
    expect(importGeoJsonFootprintToGym('{not-json').ok).toBe(false);
    expect(importGeoJsonFootprintToGym({ elements: [] }).ok).toBe(false);
  });

  it('builds valid Overpass QL queries for nearby fitness_centre and sport=fitness footprints', () => {
    const defaultQuery = buildOverpassGymQuery(51.5155, -0.0922);
    expect(defaultQuery).toContain('[out:json][timeout:25];');
    expect(defaultQuery).toContain('way["leisure"="fitness_centre"](around:500,51.51550,-0.09220);');
    expect(defaultQuery).toContain('way["sport"="fitness"](around:500,51.51550,-0.09220);');
    expect(defaultQuery).toContain('out body geom;');

    const customQuery = buildOverpassGymQuery(35.6728, 139.8174, 1200);
    expect(customQuery).toContain('(around:1200,35.67280,139.81740)');

    // Clamps extreme radius safely
    const clampedMin = buildOverpassGymQuery(52.5, 13.4, 5);
    expect(clampedMin).toContain('around:50,');
    const clampedMax = buildOverpassGymQuery(52.5, 13.4, 999_999);
    expect(clampedMax).toContain('around:10000,');
  });

  it('scores seeded, mapped, and verified gyms cleanly with actionable micro-contributions', () => {
    // 1. Minimal seeded gym: no location, no walls/rooms, 1 generic station, minimal surroundings
    const seededGym: GymSpec = {
      schemaVersion: GYM_SPEC_VERSION,
      id: 'bare-seeded-gym',
      name: 'Unverified Seed Gym',
      createdAt: '2026-12-29T00:00:00.000Z',
      updatedAt: '2026-12-29T00:00:00.000Z',
      theme: {
        wallStyle: 'plaster',
        lighting: 'day',
        accent: 'crimson',
        surroundings: 'minimal',
      },
      levels: [
        {
          id: 'gf',
          code: 'GF',
          name: 'Main Floor',
          elevation: 0,
          grid: { width: 10, height: 10, defaultFloor: 'rubber' },
          floors: [],
          stations: [
            { id: 's-1', kind: 'power_rack', x: 2, y: 2, rotation: 0, label: 'Power Rack' },
          ],
        },
      ],
    };

    const seededReport = computeAcquisitionReadiness(
      seededGym,
      snapshot.workouts,
      snapshot.exerciseTemplates,
    );
    expect(seededReport.tier).toBe('seeded');
    expect(seededReport.score).toBeLessThan(40);
    expect(seededReport.microContributions.length).toBeGreaterThanOrEqual(4);
    expect(
      seededReport.microContributions.some((c) => c.gateId === 'hasGeoLocation'),
    ).toBe(true);
    expect(
      seededReport.microContributions.some(
        (c) => c.gateId === 'hasEquipmentCoverage' && c.title.includes('unmapped'),
      ),
    ).toBe(true);

    // 2. Mapped gym: OSM footprint import with location + walls + rooms (before custom Hevy bindings)
    const osmImport = importGeoJsonFootprintToGym(SAMPLE_OSM_FOOTPRINTS[2].geojson);
    expect(osmImport.ok).toBe(true);
    if (osmImport.ok) {
      const mappedReport = computeAcquisitionReadiness(
        osmImport.gym,
        snapshot.workouts,
        snapshot.exerciseTemplates,
      );
      expect(mappedReport.tier).toBe('mapped');
      expect(mappedReport.score).toBeGreaterThanOrEqual(40);
      expect(mappedReport.score).toBeLessThan(80);
      expect(mappedReport.checks.find((c) => c.id === 'hasGeoLocation')?.passed).toBe(true);
      expect(mappedReport.checks.find((c) => c.id === 'hasArchitecturalEnvelope')?.passed).toBe(true);
    }

    // 3. Verified flagship gym: Foundry Athletic Club passes all 5 verification gates
    const verifiedReport = computeAcquisitionReadiness(
      PRESET_GYMS[0],
      snapshot.workouts,
      snapshot.exerciseTemplates,
    );
    expect(verifiedReport.tier).toBe('verified');
    expect(verifiedReport.score).toBe(100);
    expect(verifiedReport.passedCount).toBe(5);
    expect(verifiedReport.coveragePct).toBeGreaterThanOrEqual(75);

    // 4. Multi-floor gym missing connectors triggers connector micro-contribution
    const disconnectedMultiFloor: GymSpec = {
      ...PRESET_GYMS[0],
      id: 'disconnected-club',
      levels: PRESET_GYMS[0].levels.map((level) => ({
        ...level,
        connectors: undefined,
      })),
    };
    const disconnectedReport = computeAcquisitionReadiness(
      disconnectedMultiFloor,
      snapshot.workouts,
      snapshot.exerciseTemplates,
    );
    expect(
      disconnectedReport.checks.find((c) => c.id === 'hasArchitecturalEnvelope')?.passed,
    ).toBe(false);
    expect(
      disconnectedReport.microContributions.some((c) =>
        c.title.toLowerCase().includes('connector'),
      ),
    ).toBe(true);
  });

  it('computes realistic Keyframe VLM vs GPU 3DGS acquisition unit economics', () => {
    const estimate = estimateWalkthroughCost();

    expect(estimate.gymCount).toBe(10_000);
    expect(estimate.keyframesPerGym).toBe(6);
    expect(estimate.keyframeVlm.perGymUsd).toBeGreaterThanOrEqual(0.004);
    expect(estimate.keyframeVlm.perGymUsd).toBeLessThanOrEqual(0.01);
    expect(estimate.gpu3dgs.perGymUsd).toBeGreaterThanOrEqual(0.15);
    expect(estimate.gpu3dgs.perGymUsd).toBeLessThanOrEqual(0.8);
    expect(estimate.keyframeVlm.totalUsd).toBeCloseTo(40, 1);
    expect(estimate.gpu3dgs.totalUsd).toBeCloseTo(4500, 1);
    expect(estimate.savingsMultiplier).toBeGreaterThan(50);
    expect(estimate.costReductionPct).toBeGreaterThan(95);
    expect(estimate.gpu3dgs.failureModes.some((m) => m.toLowerCase().includes('mirror'))).toBe(true);
    expect(estimate.gpu3dgs.failureModes.some((m) => m.toLowerCase().includes('jump cut'))).toBe(true);

    const custom = estimateWalkthroughCost({
      gymCount: 1_000,
      keyframesPerGym: 12,
      gpu3dgsCostPerGymUsd: 0.6,
    });
    expect(custom.gymCount).toBe(1_000);
    expect(custom.keyframeVlm.perGymUsd).toBeCloseTo(0.007, 4);
    expect(custom.totalSavingsUsd).toBeCloseTo(593, 0);
  });
});
