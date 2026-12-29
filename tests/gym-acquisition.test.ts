import { beforeEach, describe, expect, it } from 'vitest';
import { GET as osmLookupGet } from '@/app/api/gym/osm-lookup/route';
import { resetOsmCacheForTests } from '@/lib/quota/osmCache';
import { resetMemoryQuotaStoreForTests } from '@/lib/quota/store';
import {
  BRAND_ARCHETYPES,
  SAMPLE_OSM_FOOTPRINTS,
  buildOverpassGymQuery,
  buildSatelliteTileGrid,
  computeAcquisitionReadiness,
  estimateWalkthroughCost,
  importGeoJsonFootprintToGym,
  seedGymFromLocationAndBrand,
  type BrandArchetypeId,
  type OverpassResponse,
} from '@/lib/gym/acquisition';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { GYM_SPEC_VERSION, getAllStations, parseGymSpec, type GymSpec } from '@/lib/gym/schema';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Multi-funnel gym data acquisition pipeline', () => {
  const snapshot = buildDemoSnapshot();

  beforeEach(() => {
    resetMemoryQuotaStoreForTests();
    resetOsmCacheForTests();
  });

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

  it('seeds valid multi-floor GymSpec 0.1-beta clubs for all 5 BrandArchetypeIds with non-overlapping stations', () => {
    expect(BRAND_ARCHETYPES).toHaveLength(5);

    const expectedFloors: Record<BrandArchetypeId, number> = {
      leisure_club_pool: 3,
      budget_24_7: 2,
      strength_warehouse: 1,
      boutique_studio: 1,
      hotel_compact: 1,
    };

    for (const arch of BRAND_ARCHETYPES) {
      const gym = seedGymFromLocationAndBrand({
        name: `Test ${arch.label}`,
        city: 'London',
        country: 'United Kingdom',
        lat: 51.5229,
        lng: -0.0856,
        archetype: arch.id,
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
      });

      const parsed = parseGymSpec(gym);
      expect(parsed.ok).toBe(true);
      expect(gym.schemaVersion).toBe(GYM_SPEC_VERSION);
      expect(gym.levels).toHaveLength(expectedFloors[arch.id]);
      expect(gym.location?.city).toBe('London');
      expect(gym.location?.country).toBe('United Kingdom');
      expect(gym.location?.lat).toBeCloseTo(51.5229, 4);
      expect(gym.location?.lng).toBeCloseTo(-0.0856, 4);
      expect(gym.theme?.surroundings).toBe(arch.defaultSurroundings);
      expect(gym.amenities?.length ?? 0).toBeGreaterThanOrEqual(arch.amenities.length);
      for (const amenity of arch.amenities) {
        expect(gym.amenities).toContain(amenity);
      }

      // Every level has unique, non-overlapping stations that never sit on void or connector tiles
      for (const level of gym.levels) {
        expect(level.stations.length).toBeGreaterThan(0);
        expect(level.rooms?.length ?? 0).toBeGreaterThan(0);
        expect(level.walls?.length ?? 0).toBeGreaterThanOrEqual(4);

        const voidCoords = new Set(
          level.floors.filter((f) => f.kind === 'void').map((f) => `${f.x},${f.y}`),
        );
        const connectorCoords = new Set(
          (level.connectors ?? []).map((c) => `${c.x},${c.y}`),
        );
        const stationCoords = new Set<string>();

        for (const st of level.stations) {
          const key = `${st.x},${st.y}`;
          expect(voidCoords.has(key)).toBe(false);
          expect(connectorCoords.has(key)).toBe(false);
          expect(stationCoords.has(key)).toBe(false);
          stationCoords.add(key);
        }
      }
    }

    // Verify brand-specific architectural signatures
    const leisure = seedGymFromLocationAndBrand({
      name: 'David Lloyd Canary',
      city: 'London',
      country: 'United Kingdom',
      lat: 51.5054,
      lng: -0.0235,
      archetype: 'leisure_club_pool',
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });
    expect(leisure.levels.map((l) => l.code)).toEqual(['B1', 'GF', 'L1']);
    const b1Kinds = new Set(leisure.levels[0].stations.map((s) => s.kind));
    expect(b1Kinds.has('lap_pool')).toBe(true);
    expect(b1Kinds.has('sauna_bench')).toBe(true);
    expect(b1Kinds.has('shower_stall')).toBe(true);
    expect(b1Kinds.has('changing_bench')).toBe(true);
    const gfKinds = new Set(leisure.levels[1].stations.map((s) => s.kind));
    expect(gfKinds.has('front_desk')).toBe(true);
    expect(gfKinds.has('turnstile_gate')).toBe(true);
    expect(leisure.levels.every((l) => (l.connectors?.length ?? 0) >= 1)).toBe(true);

    const budget = seedGymFromLocationAndBrand({
      name: 'PureGym Shoreditch',
      city: 'London',
      country: 'United Kingdom',
      lat: 51.5229,
      lng: -0.0856,
      archetype: 'budget_24_7',
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });
    expect(budget.levels.map((l) => l.code)).toEqual(['GF', 'L1']);
    expect(budget.levels[0].stations.some((s) => s.kind === 'turnstile_gate')).toBe(true);
    expect(budget.levels[0].rooms?.some((r) => r.kind === 'turf')).toBe(true);
    expect(budget.levels[1].rooms?.some((r) => r.kind === 'cardio')).toBe(true);

    const warehouse = seedGymFromLocationAndBrand({
      name: 'Iron Forge Depot',
      city: 'Berlin',
      country: 'Germany',
      lat: 52.5072,
      lng: 13.4465,
      archetype: 'strength_warehouse',
    });
    expect(warehouse.levels[0].stations.filter((s) => s.kind === 'power_rack').length).toBeGreaterThanOrEqual(2);
    expect(warehouse.levels[0].stations.filter((s) => s.kind === 'deadlift_platform').length).toBeGreaterThanOrEqual(2);

    const boutique = seedGymFromLocationAndBrand({
      name: 'Cedar & Kettle',
      city: 'New York',
      country: 'United States',
      lat: 40.7421,
      lng: -73.9918,
      archetype: 'boutique_studio',
    });
    expect(boutique.theme?.wallStyle).toBe('wood_panel');
    expect(boutique.levels[0].stations.some((s) => s.kind === 'kettlebell_zone')).toBe(true);
    expect(boutique.levels[0].stations.some((s) => s.kind === 'rowing_machine')).toBe(true);

    const hotel = seedGymFromLocationAndBrand({
      name: 'Grand Hotel Fitness',
      city: 'Tokyo',
      country: 'Japan',
      lat: 35.6495,
      lng: 139.7031,
      archetype: 'hotel_compact',
    });
    const hotelKinds = new Set(hotel.levels[0].stations.map((s) => s.kind));
    expect(hotelKinds.has('treadmill')).toBe(true);
    expect(hotelKinds.has('dumbbell_rack')).toBe(true);
    expect(hotelKinds.has('cable_tower')).toBe(true);

    // Combining a non-rectangular OSM L-shape footprint with 3-floor leisure_club_pool stays valid & void-safe
    const withFootprint = seedGymFromLocationAndBrand({
      name: 'Shoreditch L-Block Wellness',
      city: 'London',
      country: 'United Kingdom',
      lat: 51.5229,
      lng: -0.0856,
      archetype: 'leisure_club_pool',
      footprint: SAMPLE_OSM_FOOTPRINTS[0].geojson,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });
    expect(parseGymSpec(withFootprint).ok).toBe(true);
    expect(withFootprint.levels).toHaveLength(3);
    for (const level of withFootprint.levels) {
      const voidCoords = new Set(
        level.floors.filter((f) => f.kind === 'void').map((f) => `${f.x},${f.y}`),
      );
      expect(voidCoords.size).toBeGreaterThan(0);
      const stationCoords = new Set<string>();
      for (const st of level.stations) {
        const key = `${st.x},${st.y}`;
        expect(voidCoords.has(key)).toBe(false);
        expect(stationCoords.has(key)).toBe(false);
        stationCoords.add(key);
      }
    }
  });

  it('computes accurate Web Mercator slippy-map tile coordinates, Esri URL, and ground scale via buildSatelliteTileGrid', () => {
    // Equator prime meridian at zoom 18 -> exact center tile (131072, 131072)
    const equator = buildSatelliteTileGrid(0, 0, 18);
    expect(equator.zoom).toBe(18);
    expect(equator.tileX).toBe(131_072);
    expect(equator.tileY).toBe(131_072);
    expect(equator.tileUrl).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/131072/131072',
    );
    expect(equator.metersPerPixel).toBeCloseTo(0.5972, 3);
    expect(equator.tileSpanMeters).toBeCloseTo(152.9, 1);
    expect(equator.tiles).toHaveLength(9);

    // London latitude scales meters/pixel by cos(51.5074 deg)
    const london = buildSatelliteTileGrid(51.5074, -0.1278, 18);
    expect(london.tileX).toBe(130_978);
    expect(london.tileY).toBe(87_169);
    expect(london.tileUrl).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/87169/130978',
    );
    expect(london.metersPerPixel).toBeCloseTo(0.3717, 3);
    expect(london.tileSpanMeters).toBeCloseTo(95.2, 1);
    expect(london.boundsMeters.widthMeters).toBe(london.tileSpanMeters);
    expect(london.boundsMeters.areaSqm).toBeGreaterThan(9_000);
    expect(london.geoBounds.south).toBeLessThanOrEqual(51.5074);
    expect(london.geoBounds.north).toBeGreaterThanOrEqual(51.5074);
    expect(london.geoBounds.west).toBeLessThanOrEqual(-0.1278);
    expect(london.geoBounds.east).toBeGreaterThanOrEqual(-0.1278);

    // Extreme zoom and polar latitudes are clamped safely
    const clamped = buildSatelliteTileGrid(95, 200, 99);
    expect(clamped.zoom).toBe(19);
    expect(Number.isFinite(clamped.metersPerPixel)).toBe(true);
    expect(clamped.tileUrl).toContain('/World_Imagery/MapServer/tile/19/');
  });

  it('validates lat, lng, and radius bounds on GET /api/gym/osm-lookup', async () => {
    const missingLat = await osmLookupGet(new Request('http://localhost:3000/api/gym/osm-lookup?lng=-0.1'));
    expect(missingLat.status).toBe(400);

    const outOfRangeLat = await osmLookupGet(
      new Request('http://localhost:3000/api/gym/osm-lookup?lat=120&lng=-0.1'),
    );
    expect(outOfRangeLat.status).toBe(400);

    const outOfRangeLng = await osmLookupGet(
      new Request('http://localhost:3000/api/gym/osm-lookup?lat=51.5&lng=-200'),
    );
    expect(outOfRangeLng.status).toBe(400);

    const outOfRangeRadius = await osmLookupGet(
      new Request('http://localhost:3000/api/gym/osm-lookup?lat=51.5&lng=-0.1&radius=5000'),
    );
    expect(outOfRangeRadius.status).toBe(400);
  });
});
