import type { HevyExerciseTemplate, HevyWorkout } from '@/lib/hevy/types';
import { FLOOR_BY_KIND, STATION_BY_KIND } from './catalog';
import { solveGymLayoutFromWorkouts } from './layoutSolver';
import { projectWorkoutsOntoGym } from './mapper';
import {
  DEFAULT_GYM_THEME,
  GYM_SPEC_VERSION,
  getAllStations,
  parseGymSpec,
  type FloorKind,
  type GymDoor,
  type GymFloorTile,
  type GymLevel,
  type GymLevelConnector,
  type GymLocation,
  type GymRoom,
  type GymSpec,
  type GymStation,
  type GymTheme,
  type GymWallSegment,
  type SurroundingStyle,
} from './schema';

const DEFAULT_ACQUISITION_TIMESTAMP = '2026-12-29T00:00:00.000Z';
const METERS_PER_DEGREE_LAT = 111_320;
const MIN_GRID_DIM = 8;
const MAX_GRID_DIM = 20;
const DEFAULT_TILE_SIZE_METERS = 1.4;

export type GeoJsonPosition = readonly [number, number] | readonly [number, number, number];

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: ReadonlyArray<ReadonlyArray<GeoJsonPosition>>;
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: ReadonlyArray<ReadonlyArray<ReadonlyArray<GeoJsonPosition>>>;
}

export interface GeoJsonFeature {
  type: 'Feature';
  id?: string | number;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
  properties?: Record<string, unknown> | null;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: ReadonlyArray<GeoJsonFeature>;
}

export interface OverpassPoint {
  lat: number;
  lon: number;
}

export interface OverpassElement {
  type?: string;
  id?: number | string;
  tags?: Record<string, string>;
  geometry?: ReadonlyArray<OverpassPoint>;
}

export interface OverpassResponse {
  version?: number;
  generator?: string;
  elements: ReadonlyArray<OverpassElement>;
}

export interface OsmFootprintSample {
  id: string;
  label: string;
  city: string;
  country: string;
  floors: 1 | 2 | 3;
  shapeSummary: string;
  surroundings: SurroundingStyle;
  geojson: GeoJsonFeature;
}

export interface ImportGeoJsonFootprintOptions {
  id?: string;
  name?: string;
  description?: string;
  city?: string;
  country?: string;
  brand?: string;
  floors?: 1 | 2 | 3;
  tileSizeMeters?: number;
  exteriorFloor?: 'void' | 'concrete';
  rotateToPrincipalAxis?: boolean;
  surroundings?: SurroundingStyle;
  workouts?: readonly HevyWorkout[];
  templates?: readonly HevyExerciseTemplate[];
  createdAt?: string;
  updatedAt?: string;
}

export interface GeoJsonFootprintImportMetrics {
  sourceFormat:
    | 'geojson-polygon'
    | 'geojson-feature'
    | 'geojson-feature-collection'
    | 'overpass';
  vertexCount: number;
  footprintWidthMeters: number;
  footprintDepthMeters: number;
  footprintAreaSqm: number;
  rotationDegrees: number;
  gridWidth: number;
  gridHeight: number;
  tileSizeMeters: number;
  interiorTileCount: number;
  exteriorTileCount: number;
  wallSegmentCount: number;
  stationCount: number;
  centroid: { lat: number; lng: number };
}

export type ImportGeoJsonFootprintResult =
  | {
      ok: true;
      gym: GymSpec;
      metrics: GeoJsonFootprintImportMetrics;
      warnings: string[];
    }
  | { ok: false; errors: string[] };

export interface WalkthroughCostEstimateOptions {
  gymCount?: number;
  keyframesPerGym?: number;
  vlmCostPerImageUsd?: number;
  outputTokensCostUsd?: number;
  gpu3dgsCostPerGymUsd?: number;
}

export interface WalkthroughCostEstimate {
  gymCount: number;
  keyframesPerGym: number;
  keyframeVlm: {
    perGymUsd: number;
    rangeUsd: { min: number; max: number };
    totalUsd: number;
    serverCompute: string;
    strengths: readonly string[];
  };
  gpu3dgs: {
    perGymUsd: number;
    rangeUsd: { min: number; max: number };
    totalUsd: number;
    serverCompute: string;
    failureModes: readonly string[];
  };
  savingsMultiplier: number;
  totalSavingsUsd: number;
  costReductionPct: number;
}

export type AcquisitionGateId =
  | 'hasGeoLocation'
  | 'hasArchitecturalEnvelope'
  | 'hasEquipmentCoverage'
  | 'hasExplicitHevyBindings'
  | 'hasAmenitiesAndContext';

export type AcquisitionReadinessTier = 'seeded' | 'mapped' | 'verified';

export interface AcquisitionReadinessCheck {
  id: AcquisitionGateId;
  label: string;
  passed: boolean;
  weight: number;
  detail: string;
}

export interface MicroContributionPrompt {
  id: string;
  gateId: AcquisitionGateId;
  title: string;
  description: string;
  impactPoints: number;
  estimatedSeconds: number;
  unmappedExercises?: readonly string[];
}

export interface AcquisitionReadinessReport {
  score: number;
  tier: AcquisitionReadinessTier;
  passedCount: number;
  totalChecks: number;
  coveragePct: number;
  unmappedCount: number;
  checks: AcquisitionReadinessCheck[];
  microContributions: MicroContributionPrompt[];
}

interface ExtractedPolygonData {
  sourceFormat: GeoJsonFootprintImportMetrics['sourceFormat'];
  outerRing: Array<readonly [number, number]>;
  holeRings: Array<Array<readonly [number, number]>>;
  properties: Record<string, unknown>;
}

interface LocalPoint {
  x: number;
  y: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function slugify(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'osm-gym';
}

function readStringProp(props: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const val = props[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

function readPositiveIntProp(
  props: Record<string, unknown>,
  keys: readonly string[],
): number | undefined {
  for (const key of keys) {
    const val = props[key];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 1) {
      return Math.round(val);
    }
    if (typeof val === 'string') {
      const parsed = Number.parseInt(val.trim(), 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        return parsed;
      }
    }
  }
  return undefined;
}

function localMetersToGeoJsonRing(
  originLat: number,
  originLng: number,
  pointsMeters: ReadonlyArray<readonly [number, number]>,
  rotationDeg = 0,
): Array<readonly [number, number]> {
  const cosLat = Math.max(0.1, Math.cos((originLat * Math.PI) / 180));
  const rad = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  const ring = pointsMeters.map(([eastM, southM]) => {
    const rx = eastM * cosR - southM * sinR;
    const ry = eastM * sinR + southM * cosR;
    const lng = roundTo(originLng + rx / (METERS_PER_DEGREE_LAT * cosLat), 6);
    const lat = roundTo(originLat - ry / METERS_PER_DEGREE_LAT, 6);
    return [lng, lat] as const;
  });

  if (ring.length > 0) {
    ring.push(ring[0]);
  }
  return ring;
}

export const SAMPLE_OSM_FOOTPRINTS: readonly OsmFootprintSample[] = [
  {
    id: 'london-l-shape-club',
    label: 'London L-Shape Club',
    city: 'London',
    country: 'United Kingdom',
    floors: 2,
    shapeSummary: 'L-shaped courtyard perimeter (~22m × 18m)',
    surroundings: 'city_street',
    geojson: {
      type: 'Feature',
      id: 'osm-way-4821901',
      properties: {
        name: 'Shoreditch L-Block Athletic',
        'addr:city': 'London',
        'addr:country': 'United Kingdom',
        'building:levels': '2',
        leisure: 'fitness_centre',
        brand: 'Shoreditch L-Block',
        surroundings: 'city_street',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          localMetersToGeoJsonRing(
            51.5229,
            -0.0856,
            [
              [-11, -9],
              [1, -9],
              [1, -1],
              [11, -1],
              [11, 9],
              [-11, 9],
            ],
            6,
          ),
        ],
      },
    },
  },
  {
    id: 'tokyo-two-floor-lot',
    label: 'Tokyo 2-Floor Lot',
    city: 'Tokyo',
    country: 'Japan',
    floors: 2,
    shapeSummary: 'Narrow 2-floor Shibuya parcel (~11.5m × 20m)',
    surroundings: 'city_street',
    geojson: {
      type: 'Feature',
      id: 'osm-way-9142750',
      properties: {
        name: 'Daikanyama Vertical Barbell',
        'addr:city': 'Tokyo',
        'addr:country': 'Japan',
        'building:levels': '2',
        leisure: 'fitness_centre',
        brand: 'Daikanyama Barbell',
        surroundings: 'city_street',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          localMetersToGeoJsonRing(
            35.6495,
            139.7031,
            [
              [-5.8, -10],
              [5.8, -10],
              [5.8, 10],
              [-5.8, 10],
            ],
            -12,
          ),
        ],
      },
    },
  },
  {
    id: 'berlin-warehouse',
    label: 'Berlin Warehouse',
    city: 'Berlin',
    country: 'Germany',
    floors: 1,
    shapeSummary: 'Industrial warehouse rectangle (~25m × 15.5m)',
    surroundings: 'industrial_yard',
    geojson: {
      type: 'Feature',
      id: 'osm-way-6391408',
      properties: {
        name: 'Spree Depot Strength Hall',
        'addr:city': 'Berlin',
        'addr:country': 'Germany',
        'building:levels': '1',
        leisure: 'fitness_centre',
        sport: 'fitness',
        brand: 'Spree Depot',
        surroundings: 'industrial_yard',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          localMetersToGeoJsonRing(
            52.5072,
            13.4465,
            [
              [-12.6, -7.7],
              [12.6, -7.7],
              [12.6, 7.7],
              [-12.6, 7.7],
            ],
            4,
          ),
        ],
      },
    },
  },
];

function validateGeoJsonRing(raw: unknown): Array<readonly [number, number]> | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const ring: Array<readonly [number, number]> = [];
  for (const coord of raw) {
    if (!Array.isArray(coord) || coord.length < 2) return null;
    const lng = coord[0];
    const lat = coord[1];
    if (
      typeof lng !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lng) ||
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    ring.push([lng, lat] as const);
  }
  return ring;
}

function validateOverpassGeometry(raw: unknown): Array<readonly [number, number]> | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const ring: Array<readonly [number, number]> = [];
  for (const pt of raw) {
    if (!isRecord(pt)) return null;
    const lat = pt.lat;
    const lon = pt.lon;
    if (
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      return null;
    }
    ring.push([lon, lat] as const);
  }
  return ring;
}

function computeRingDegreeArea(ring: ReadonlyArray<readonly [number, number]>): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

function extractPolygonFromGeometry(
  geometry: unknown,
): { outerRing: Array<readonly [number, number]>; holeRings: Array<Array<readonly [number, number]>> } | null {
  if (!isRecord(geometry)) return null;

  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    const outer = validateGeoJsonRing(geometry.coordinates[0]);
    if (!outer) return null;
    const holes: Array<Array<readonly [number, number]>> = [];
    for (let i = 1; i < geometry.coordinates.length; i++) {
      const hole = validateGeoJsonRing(geometry.coordinates[i]);
      if (hole) holes.push(hole);
    }
    return { outerRing: outer, holeRings: holes };
  }

  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    let bestOuter: Array<readonly [number, number]> | null = null;
    let bestHoles: Array<Array<readonly [number, number]>> = [];
    let bestArea = -1;

    for (const poly of geometry.coordinates) {
      if (!Array.isArray(poly) || poly.length === 0) continue;
      const outer = validateGeoJsonRing(poly[0]);
      if (!outer) continue;
      const area = computeRingDegreeArea(outer);
      if (area > bestArea) {
        bestArea = area;
        bestOuter = outer;
        bestHoles = [];
        for (let i = 1; i < poly.length; i++) {
          const hole = validateGeoJsonRing(poly[i]);
          if (hole) bestHoles.push(hole);
        }
      }
    }

    if (bestOuter) {
      return { outerRing: bestOuter, holeRings: bestHoles };
    }
  }

  return null;
}

function extractOverpassElement(
  elements: readonly unknown[],
): ExtractedPolygonData | null {
  let best: ExtractedPolygonData | null = null;
  let bestArea = -1;

  for (const el of elements) {
    if (!isRecord(el)) continue;
    const ring = validateOverpassGeometry(el.geometry);
    if (!ring) continue;
    const area = computeRingDegreeArea(ring);
    if (area > bestArea) {
      bestArea = area;
      const props: Record<string, unknown> = isRecord(el.tags) ? { ...el.tags } : {};
      if (el.id !== undefined && props.osmId === undefined) {
        props.osmId = String(el.id);
      }
      best = {
        sourceFormat: 'overpass',
        outerRing: ring,
        holeRings: [],
        properties: props,
      };
    }
  }

  return best;
}

function extractFootprintInput(rawInput: unknown): {
  data: ExtractedPolygonData | null;
  errors: string[];
} {
  let parsed: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { data: null, errors: ['Footprint input is empty.'] };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON';
      return { data: null, errors: [`Invalid GeoJSON / Overpass JSON: ${msg}`] };
    }
  }

  if (Array.isArray(parsed)) {
    const overpass = extractOverpassElement(parsed);
    if (overpass) return { data: overpass, errors: [] };
    return {
      data: null,
      errors: [
        'Array input must contain at least one Overpass element with a geometry array of >= 3 { lat, lon } points.',
      ],
    };
  }

  if (!isRecord(parsed)) {
    return {
      data: null,
      errors: ['Footprint input must be a GeoJSON object or Overpass JSON payload.'],
    };
  }

  // Overpass response `{ elements: [...] }`
  if (Array.isArray(parsed.elements)) {
    const overpass = extractOverpassElement(parsed.elements);
    if (overpass) return { data: overpass, errors: [] };
    return {
      data: null,
      errors: [
        'Overpass response has no elements with a valid polygon geometry (expected elements[].geometry with >= 3 { lat, lon } points).',
      ],
    };
  }

  // Single Overpass element `{ geometry: [{ lat, lon }, ...], tags?: {...} }`
  if (Array.isArray(parsed.geometry)) {
    const overpass = extractOverpassElement([parsed]);
    if (overpass) return { data: overpass, errors: [] };
  }

  // GeoJSON FeatureCollection
  if (parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
    for (const feature of parsed.features) {
      if (!isRecord(feature) || feature.type !== 'Feature') continue;
      const poly = extractPolygonFromGeometry(feature.geometry);
      if (poly) {
        return {
          data: {
            sourceFormat: 'geojson-feature-collection',
            outerRing: poly.outerRing,
            holeRings: poly.holeRings,
            properties: isRecord(feature.properties) ? { ...feature.properties } : {},
          },
          errors: [],
        };
      }
    }
    return {
      data: null,
      errors: ['FeatureCollection contains no valid Polygon or MultiPolygon features.'],
    };
  }

  // GeoJSON Feature
  if (parsed.type === 'Feature') {
    const poly = extractPolygonFromGeometry(parsed.geometry);
    if (poly) {
      return {
        data: {
          sourceFormat: 'geojson-feature',
          outerRing: poly.outerRing,
          holeRings: poly.holeRings,
          properties: isRecord(parsed.properties) ? { ...parsed.properties } : {},
        },
        errors: [],
      };
    }
    return {
      data: null,
      errors: ['GeoJSON Feature geometry must be a valid Polygon or MultiPolygon.'],
    };
  }

  // Bare GeoJSON Polygon / MultiPolygon
  const poly = extractPolygonFromGeometry(parsed);
  if (poly) {
    return {
      data: {
        sourceFormat: 'geojson-polygon',
        outerRing: poly.outerRing,
        holeRings: poly.holeRings,
        properties: {},
      },
      errors: [],
    };
  }

  return {
    data: null,
    errors: [
      'Unsupported footprint format. Provide a GeoJSON Polygon, Feature, FeatureCollection, or Overpass elements[].geometry JSON.',
    ],
  };
}

function stripClosingVertex(
  ring: ReadonlyArray<readonly [number, number]>,
): Array<readonly [number, number]> {
  if (ring.length < 2) return [...ring];
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9) {
    return ring.slice(0, -1);
  }
  return [...ring];
}

function computeGeoCentroid(ring: ReadonlyArray<readonly [number, number]>): {
  lat: number;
  lng: number;
} {
  const unique = stripClosingVertex(ring);
  let signedArea2 = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < unique.length; i++) {
    const [x1, y1] = unique[i];
    const [x2, y2] = unique[(i + 1) % unique.length];
    const cross = x1 * y2 - x2 * y1;
    signedArea2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  if (Math.abs(signedArea2) > 1e-12) {
    return {
      lng: roundTo(cx / (3 * signedArea2), 6),
      lat: roundTo(cy / (3 * signedArea2), 6),
    };
  }

  const avgLng = unique.reduce((acc, p) => acc + p[0], 0) / Math.max(1, unique.length);
  const avgLat = unique.reduce((acc, p) => acc + p[1], 0) / Math.max(1, unique.length);
  return {
    lng: roundTo(avgLng, 6),
    lat: roundTo(avgLat, 6),
  };
}

function projectToLocalMeters(
  ring: ReadonlyArray<readonly [number, number]>,
  centroid: { lat: number; lng: number },
): LocalPoint[] {
  const cosLat = Math.max(0.1, Math.cos((centroid.lat * Math.PI) / 180));
  return stripClosingVertex(ring).map(([lng, lat]) => ({
    x: (lng - centroid.lng) * METERS_PER_DEGREE_LAT * cosLat,
    y: -(lat - centroid.lat) * METERS_PER_DEGREE_LAT,
  }));
}

function computeLocalPolygonArea(points: readonly LocalPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function rotatePoint(pt: LocalPoint, angleRad: number): LocalPoint {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: pt.x * c - pt.y * s,
    y: pt.x * s + pt.y * c,
  };
}

function normalizeQuarterTurnAngle(rad: number): number {
  let a = rad;
  const halfPi = Math.PI / 2;
  while (a <= -Math.PI / 4) a += halfPi;
  while (a > Math.PI / 4) a -= halfPi;
  return a;
}

function findPrincipalAxisAngle(points: readonly LocalPoint[]): number {
  let bestAngle = 0;
  let bestArea = Number.POSITIVE_INFINITY;

  const candidateAngles = new Set<number>([0]);
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (dx * dx + dy * dy < 1e-6) continue;
    const edgeAngle = normalizeQuarterTurnAngle(Math.atan2(dy, dx));
    candidateAngles.add(roundTo(edgeAngle, 5));
  }

  for (const angle of candidateAngles) {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const pt of points) {
      const r = rotatePoint(pt, -angle);
      if (r.x < minX) minX = r.x;
      if (r.x > maxX) maxX = r.x;
      if (r.y < minY) minY = r.y;
      if (r.y > maxY) maxY = r.y;
    }

    const area = (maxX - minX) * (maxY - minY);
    if (area < bestArea - 1e-6) {
      bestArea = area;
      bestAngle = angle;
    }
  }

  return bestAngle;
}

function pointInLocalPolygon(px: number, py: number, polygon: readonly LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersects =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function buildMergedPerimeterWalls(
  inside: readonly (readonly boolean[])[],
  width: number,
  height: number,
  levelId: string,
): { walls: GymWallSegment[]; entranceDoor: GymDoor | null } {
  // Collect unit horizontal edges keyed by y, and vertical edges keyed by x.
  const hEdgesByY = new Map<number, number[]>();
  const vEdgesByX = new Map<number, number[]>();

  const addH = (y: number, x: number) => {
    const list = hEdgesByY.get(y) ?? [];
    list.push(x);
    hEdgesByY.set(y, list);
  };
  const addV = (x: number, y: number) => {
    const list = vEdgesByX.get(x) ?? [];
    list.push(y);
    vEdgesByX.set(x, list);
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside[y][x]) continue;
      if (y === 0 || !inside[y - 1][x]) addH(y, x);
      if (y === height - 1 || !inside[y + 1][x]) addH(y + 1, x);
      if (x === 0 || !inside[y][x - 1]) addV(x, y);
      if (x === width - 1 || !inside[y][x + 1]) addV(x + 1, y);
    }
  }

  const walls: GymWallSegment[] = [];
  let wallCounter = 1;
  let entranceDoor: GymDoor | null = null;
  let bestDoorY = -1;
  let bestDoorSpan = -1;

  const sortedYs = Array.from(hEdgesByY.keys()).sort((a, b) => a - b);
  for (const y of sortedYs) {
    const xs = Array.from(new Set(hEdgesByY.get(y) ?? [])).sort((a, b) => a - b);
    let start = xs[0];
    let prev = xs[0];
    for (let i = 1; i <= xs.length; i++) {
      const curr = xs[i];
      if (curr === prev + 1) {
        prev = curr;
        continue;
      }
      const x1 = start;
      const x2 = prev + 1;
      const span = x2 - x1;
      const isSouthFacade = y === height;
      walls.push({
        id: `${levelId}-perim-h-${wallCounter++}`,
        x1,
        y1: y,
        x2,
        y2: y,
        kind: isSouthFacade && span >= 3 ? 'glass' : 'solid',
      });
      if (y > bestDoorY || (y === bestDoorY && span > bestDoorSpan)) {
        bestDoorY = y;
        bestDoorSpan = span;
        entranceDoor = {
          id: `${levelId}-entry-door`,
          x: Math.min(width - 1, Math.floor((x1 + x2) / 2)),
          y,
          orientation: 'h',
          kind: 'double',
        };
      }
      start = curr;
      prev = curr;
    }
  }

  const sortedXs = Array.from(vEdgesByX.keys()).sort((a, b) => a - b);
  for (const x of sortedXs) {
    const ys = Array.from(new Set(vEdgesByX.get(x) ?? [])).sort((a, b) => a - b);
    let start = ys[0];
    let prev = ys[0];
    for (let i = 1; i <= ys.length; i++) {
      const curr = ys[i];
      if (curr === prev + 1) {
        prev = curr;
        continue;
      }
      walls.push({
        id: `${levelId}-perim-v-${wallCounter++}`,
        x1: x,
        y1: start,
        x2: x,
        y2: prev + 1,
        kind: 'solid',
      });
      start = curr;
      prev = curr;
    }
  }

  return { walls, entranceDoor };
}

function findLargestInteriorRect(
  inside: readonly (readonly boolean[])[],
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } {
  const heights = new Array<number>(width).fill(0);
  let best = { x: 0, y: 0, width: 1, height: 1 };
  let bestArea = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      heights[x] = inside[y][x] ? heights[x] + 1 : 0;
    }
    for (let left = 0; left < width; left++) {
      let minH = heights[left];
      if (minH === 0) continue;
      for (let right = left; right < width; right++) {
        if (heights[right] === 0) break;
        if (heights[right] < minH) minH = heights[right];
        const rectW = right - left + 1;
        const area = rectW * minH;
        if (area > bestArea) {
          bestArea = area;
          best = {
            x: left,
            y: y - minH + 1,
            width: rectW,
            height: minH,
          };
        }
      }
    }
  }

  return best;
}

function inferCityFromCoordinates(lat: number, lng: number): { city: string; country: string } {
  const knownCities: ReadonlyArray<{
    city: string;
    country: string;
    lat: number;
    lng: number;
  }> = [
    { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
    { city: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
    { city: 'Berlin', country: 'Germany', lat: 52.52, lng: 13.405 },
    { city: 'New York', country: 'United States', lat: 40.7128, lng: -74.006 },
    { city: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
    { city: 'Dublin', country: 'Ireland', lat: 53.3498, lng: -6.2603 },
    { city: 'Copenhagen', country: 'Denmark', lat: 55.6761, lng: 12.5683 },
  ];

  for (const candidate of knownCities) {
    if (Math.abs(candidate.lat - lat) <= 0.45 && Math.abs(candidate.lng - lng) <= 0.45) {
      return { city: candidate.city, country: candidate.country };
    }
  }

  return { city: 'Mapped District', country: 'OpenStreetMap' };
}

function inferSurroundings(
  props: Record<string, unknown>,
  explicit?: SurroundingStyle,
): SurroundingStyle {
  if (explicit) return explicit;
  const raw = readStringProp(props, ['surroundings']);
  if (
    raw === 'retail_carpark' ||
    raw === 'suburban_garden' ||
    raw === 'city_street' ||
    raw === 'industrial_yard' ||
    raw === 'minimal'
  ) {
    return raw;
  }
  const building = readStringProp(props, ['building', 'landuse']);
  if (building === 'warehouse' || building === 'industrial') return 'industrial_yard';
  if (building === 'retail' || building === 'commercial') return 'retail_carpark';
  return 'city_street';
}

function pickInteriorSlots(
  inside: readonly (readonly boolean[])[],
  width: number,
  height: number,
  blocked: ReadonlySet<string>,
): Array<{ x: number; y: number }> {
  const spaced: Array<{ x: number; y: number }> = [];
  const fallback: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside[y][x]) continue;
      const key = `${x},${y}`;
      if (blocked.has(key)) continue;

      const hasWalkableNeighbor =
        (x > 0 && inside[y][x - 1]) ||
        (x < width - 1 && inside[y][x + 1]) ||
        (y > 0 && inside[y - 1][x]) ||
        (y < height - 1 && inside[y + 1][x]);

      if (hasWalkableNeighbor && x % 2 === 1 && y % 2 === 1) {
        spaced.push({ x, y });
      } else {
        fallback.push({ x, y });
      }
    }
  }

  return [...spaced, ...fallback];
}

export function importGeoJsonFootprintToGym(
  input: unknown,
  options: ImportGeoJsonFootprintOptions = {},
): ImportGeoJsonFootprintResult {
  const { data, errors } = extractFootprintInput(input);
  if (!data || errors.length > 0) {
    return {
      ok: false,
      errors: errors.length > 0 ? errors : ['Unable to parse building footprint.'],
    };
  }

  const uniqueOuter = stripClosingVertex(data.outerRing);
  if (uniqueOuter.length < 3) {
    return {
      ok: false,
      errors: ['Building footprint polygon must have at least 3 distinct vertices.'],
    };
  }

  const warnings: string[] = [];
  const centroid = computeGeoCentroid(data.outerRing);
  const rawOuterMeters = projectToLocalMeters(data.outerRing, centroid);
  const rawHolesMeters = data.holeRings.map((hole) => projectToLocalMeters(hole, centroid));
  const areaSqm = computeLocalPolygonArea(rawOuterMeters);

  if (areaSqm < 4) {
    return {
      ok: false,
      errors: ['Building footprint area is too small (< 4 m²) to discretize into a gym grid.'],
    };
  }

  const shouldRotate = options.rotateToPrincipalAxis ?? true;
  const principalAngleRad = shouldRotate ? findPrincipalAxisAngle(rawOuterMeters) : 0;
  const rotatedOuter = rawOuterMeters.map((pt) => rotatePoint(pt, -principalAngleRad));
  const rotatedHoles = rawHolesMeters.map((hole) =>
    hole.map((pt) => rotatePoint(pt, -principalAngleRad)),
  );

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const pt of rotatedOuter) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const bboxWidth = Math.max(1, maxX - minX);
  const bboxDepth = Math.max(1, maxY - minY);
  const targetTileSize = Math.max(
    0.8,
    Math.min(3.5, options.tileSizeMeters ?? DEFAULT_TILE_SIZE_METERS),
  );

  const longestDim = Math.max(bboxWidth, bboxDepth);
  let effectiveTileSize = targetTileSize;
  if (longestDim / effectiveTileSize > MAX_GRID_DIM) {
    effectiveTileSize = longestDim / MAX_GRID_DIM;
    warnings.push(
      `Scaled tile resolution to ${roundTo(effectiveTileSize, 2)} m/tile so the footprint fits inside a ${MAX_GRID_DIM}×${MAX_GRID_DIM} grid.`,
    );
  } else if (longestDim / effectiveTileSize < MIN_GRID_DIM) {
    effectiveTileSize = longestDim / MIN_GRID_DIM;
  }

  const gridWidth = Math.max(
    MIN_GRID_DIM,
    Math.min(MAX_GRID_DIM, Math.round(bboxWidth / effectiveTileSize)),
  );
  const gridHeight = Math.max(
    MIN_GRID_DIM,
    Math.min(MAX_GRID_DIM, Math.round(bboxDepth / effectiveTileSize)),
  );

  const inside: boolean[][] = [];
  let interiorTileCount = 0;

  for (let gy = 0; gy < gridHeight; gy++) {
    const row: boolean[] = [];
    const py = minY + ((gy + 0.5) / gridHeight) * bboxDepth;
    for (let gx = 0; gx < gridWidth; gx++) {
      const px = minX + ((gx + 0.5) / gridWidth) * bboxWidth;
      let cellInside = pointInLocalPolygon(px, py, rotatedOuter);
      if (cellInside) {
        for (const hole of rotatedHoles) {
          if (pointInLocalPolygon(px, py, hole)) {
            cellInside = false;
            break;
          }
        }
      }
      row.push(cellInside);
      if (cellInside) interiorTileCount += 1;
    }
    inside.push(row);
  }

  if (interiorTileCount === 0) {
    for (let gy = 0; gy < gridHeight; gy++) {
      for (let gx = 0; gx < gridWidth; gx++) {
        inside[gy][gx] = true;
      }
    }
    interiorTileCount = gridWidth * gridHeight;
    warnings.push('Thin polygon rasterized using its full oriented bounding box.');
  }

  const exteriorTileCount = gridWidth * gridHeight - interiorTileCount;
  const exteriorFloor: FloorKind = options.exteriorFloor ?? 'void';

  const inferredLocation = inferCityFromCoordinates(centroid.lat, centroid.lng);
  const city =
    options.city?.trim() ||
    readStringProp(data.properties, ['addr:city', 'city', 'town']) ||
    inferredLocation.city;
  const country =
    options.country?.trim() ||
    readStringProp(data.properties, ['addr:country', 'country']) ||
    inferredLocation.country;
  const brand =
    options.brand?.trim() ||
    readStringProp(data.properties, ['brand', 'operator']);

  const name =
    options.name?.trim() ||
    readStringProp(data.properties, ['name', 'official_name']) ||
    `${city} OSM Footprint Gym`;
  const id = options.id?.trim() || `osm-${slugify(name)}`;
  const idPrefix = slugify(id).slice(0, 12);

  const propLevels = readPositiveIntProp(data.properties, ['building:levels', 'levels']);
  const clampedPropLevels =
    propLevels !== undefined
      ? (Math.max(1, Math.min(3, propLevels)) as 1 | 2 | 3)
      : undefined;
  const resolvedFloors: 1 | 2 | 3 = options.floors ?? clampedPropLevels ?? 1;

  const workouts = options.workouts ?? [];
  const templates = options.templates ?? [];

  // Use deterministic workout demand solver to determine floor-by-floor starter stations.
  const solvedReference = solveGymLayoutFromWorkouts({
    workouts,
    templates,
    options: {
      id: `${id}-seed`,
      name,
      floors: resolvedFloors,
      gridWidth,
      gridHeight,
    },
  });

  // Choose shared vertical-core connector tiles inside the footprint for multi-floor gyms.
  const interiorCells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      if (inside[y][x]) interiorCells.push({ x, y });
    }
  }

  const stairAnchor =
    interiorCells[interiorCells.length - 1] ?? {
      x: Math.floor(gridWidth / 2),
      y: Math.floor(gridHeight / 2),
    };
  const liftAnchor =
    interiorCells.length >= 24 && interiorCells[interiorCells.length - 3]
      ? interiorCells[interiorCells.length - 3]
      : null;

  const mainRoomRect = findLargestInteriorRect(inside, gridWidth, gridHeight);
  const levels: GymLevel[] = [];
  let totalWallSegments = 0;
  let totalStations = 0;

  for (let levelIdx = 0; levelIdx < solvedReference.levels.length; levelIdx++) {
    const refLevel = solvedReference.levels[levelIdx];
    const { walls, entranceDoor } = buildMergedPerimeterWalls(
      inside,
      gridWidth,
      gridHeight,
      refLevel.id,
    );
    totalWallSegments += walls.length;

    const floors: GymFloorTile[] = [];
    for (let y = 0; y < gridHeight; y++) {
      for (let x = 0; x < gridWidth; x++) {
        if (!inside[y][x]) {
          floors.push({ x, y, kind: exteriorFloor });
        }
      }
    }

    // Accent strip inside the largest inscribed room for visual clarity.
    if (refLevel.id === 'gf' && mainRoomRect.width >= 4 && mainRoomRect.height >= 4) {
      const woodEndX = Math.min(mainRoomRect.x + mainRoomRect.width - 1, mainRoomRect.x + 2);
      const woodEndY = Math.min(mainRoomRect.y + mainRoomRect.height - 1, mainRoomRect.y + 1);
      for (let y = mainRoomRect.y; y <= woodEndY; y++) {
        for (let x = mainRoomRect.x; x <= woodEndX; x++) {
          if (inside[y][x]) floors.push({ x, y, kind: 'wood' });
        }
      }
    }

    const blocked = new Set<string>();
    const adjacentLevelIds: string[] = [];
    if (levelIdx > 0) adjacentLevelIds.push(solvedReference.levels[levelIdx - 1].id);
    if (levelIdx < solvedReference.levels.length - 1) {
      adjacentLevelIds.push(solvedReference.levels[levelIdx + 1].id);
    }

    let connectors: GymLevelConnector[] | undefined;
    if (adjacentLevelIds.length > 0) {
      connectors = [
        {
          id: `${refLevel.id}-stairs`,
          kind: 'stairs',
          x: stairAnchor.x,
          y: stairAnchor.y,
          connectsLevels: adjacentLevelIds,
          label: 'Perimeter Stair Core',
        },
      ];
      blocked.add(`${stairAnchor.x},${stairAnchor.y}`);

      if (
        liftAnchor &&
        (liftAnchor.x !== stairAnchor.x || liftAnchor.y !== stairAnchor.y)
      ) {
        connectors.push({
          id: `${refLevel.id}-lift`,
          kind: 'elevator',
          x: liftAnchor.x,
          y: liftAnchor.y,
          connectsLevels: adjacentLevelIds,
          label: 'Club Lift',
        });
        blocked.add(`${liftAnchor.x},${liftAnchor.y}`);
      }
    }

    if (entranceDoor && entranceDoor.orientation === 'h') {
      const entryTileY = Math.min(gridHeight - 1, Math.max(0, entranceDoor.y - 1));
      blocked.add(`${entranceDoor.x},${entryTileY}`);
    }

    const slots = pickInteriorSlots(inside, gridWidth, gridHeight, blocked);
    const placedStations: GymStation[] = [];
    const kindCounters = new Map<string, number>();

    for (const refStation of refLevel.stations) {
      if (slots.length === 0) break;
      const slot = slots.shift();
      if (!slot) break;
      const count = (kindCounters.get(refStation.kind) ?? 0) + 1;
      kindCounters.set(refStation.kind, count);
      placedStations.push({
        id: `${idPrefix}-${refLevel.id}-${refStation.kind.replace(/_/g, '-')}-${count}`,
        kind: refStation.kind,
        x: slot.x,
        y: slot.y,
        rotation: refStation.rotation,
        ...(refStation.label ? { label: refStation.label } : {}),
        ...(refStation.variant ? { variant: refStation.variant } : {}),
      });
    }

    totalStations += placedStations.length;

    const roomKind: GymRoom['kind'] =
      refLevel.id === 'b1' ? 'pool' : refLevel.id === 'l1' ? 'cardio' : 'strength';
    const rooms: GymRoom[] = [
      {
        id: `${refLevel.id}-footprint-main`,
        name: refLevel.name,
        kind: roomKind,
        x: mainRoomRect.x,
        y: mainRoomRect.y,
        width: mainRoomRect.width,
        height: mainRoomRect.height,
      },
    ];

    const defaultFloor: FloorKind =
      refLevel.id === 'b1' ? 'pool_deck' : 'rubber';

    const level: GymLevel = {
      id: refLevel.id,
      code: refLevel.code,
      name: refLevel.name,
      elevation: refLevel.elevation,
      grid: {
        width: gridWidth,
        height: gridHeight,
        defaultFloor,
      },
      floors,
      rooms,
      walls,
      ...(entranceDoor ? { doors: [entranceDoor] } : {}),
      ...(connectors ? { connectors } : {}),
      stations: placedStations,
    };

    levels.push(level);
  }

  const location: GymLocation = {
    city,
    country,
    lat: centroid.lat,
    lng: centroid.lng,
    ...(brand ? { brand } : {}),
  };

  const theme: GymTheme = {
    ...DEFAULT_GYM_THEME,
    surroundings: inferSurroundings(data.properties, options.surroundings),
  };

  const createdAt = options.createdAt ?? DEFAULT_ACQUISITION_TIMESTAMP;
  const updatedAt = options.updatedAt ?? createdAt;

  const candidate: GymSpec = {
    schemaVersion: GYM_SPEC_VERSION,
    id,
    name,
    description:
      options.description?.trim() ||
      `Imported from OpenStreetMap / GeoJSON building footprint (${roundTo(bboxWidth, 1)}m × ${roundTo(bboxDepth, 1)}m, ${Math.round(areaSqm)} m²) and seeded with ${totalStations} stations.`,
    author: 'hevy-labs-osm-importer',
    createdAt,
    updatedAt,
    location,
    theme,
    amenities: [
      `${Math.round(areaSqm)} m² OSM Footprint`,
      `${resolvedFloors}-Floor Layout`,
      ...(workouts.length > 0 ? ['Hevy Workout-Seeded Equipment'] : ['Starter Equipment Kit']),
    ],
    levels,
  };

  const validated = parseGymSpec(candidate);
  if (!validated.ok) {
    return {
      ok: false,
      errors: validated.errors,
    };
  }

  return {
    ok: true,
    gym: validated.gym,
    metrics: {
      sourceFormat: data.sourceFormat,
      vertexCount: uniqueOuter.length,
      footprintWidthMeters: roundTo(bboxWidth, 1),
      footprintDepthMeters: roundTo(bboxDepth, 1),
      footprintAreaSqm: roundTo(areaSqm, 1),
      rotationDegrees: roundTo((principalAngleRad * 180) / Math.PI, 1),
      gridWidth,
      gridHeight,
      tileSizeMeters: roundTo(effectiveTileSize, 2),
      interiorTileCount,
      exteriorTileCount,
      wallSegmentCount: totalWallSegments,
      stationCount: totalStations,
      centroid,
    },
    warnings,
  };
}

export function buildOverpassGymQuery(
  lat: number,
  lng: number,
  radiusMeters = 500,
): string {
  const safeLat = Number.isFinite(lat) ? Math.max(-90, Math.min(90, lat)) : 51.5155;
  const safeLng = Number.isFinite(lng) ? Math.max(-180, Math.min(180, lng)) : -0.0922;
  const safeRadius = Number.isFinite(radiusMeters)
    ? Math.max(50, Math.min(10_000, Math.round(radiusMeters)))
    : 500;

  const latStr = safeLat.toFixed(5);
  const lngStr = safeLng.toFixed(5);

  return [
    '[out:json][timeout:25];',
    '(',
    `  way["leisure"="fitness_centre"](around:${safeRadius},${latStr},${lngStr});`,
    `  relation["leisure"="fitness_centre"](around:${safeRadius},${latStr},${lngStr});`,
    `  way["sport"="fitness"](around:${safeRadius},${latStr},${lngStr});`,
    `  relation["sport"="fitness"](around:${safeRadius},${latStr},${lngStr});`,
    ');',
    'out body geom;',
  ].join('\n');
}

export function estimateWalkthroughCost(
  options: WalkthroughCostEstimateOptions = {},
): WalkthroughCostEstimate {
  const gymCount = Math.max(1, Math.round(options.gymCount ?? 10_000));
  const keyframesPerGym = Math.max(1, Math.min(24, Math.round(options.keyframesPerGym ?? 6)));
  const vlmCostPerImageUsd = Math.max(0.0001, options.vlmCostPerImageUsd ?? 0.0005);
  const outputTokensCostUsd = Math.max(0.0002, options.outputTokensCostUsd ?? 0.001);
  const gpu3dgsPerGymUsd = Math.max(0.05, options.gpu3dgsCostPerGymUsd ?? 0.45);

  const keyframePerGymUsd = roundTo(
    keyframesPerGym * vlmCostPerImageUsd + outputTokensCostUsd,
    4,
  );
  const keyframeTotalUsd = roundTo(keyframePerGymUsd * gymCount, 2);
  const gpu3dgsTotalUsd = roundTo(gpu3dgsPerGymUsd * gymCount, 2);
  const totalSavingsUsd = roundTo(Math.max(0, gpu3dgsTotalUsd - keyframeTotalUsd), 2);
  const savingsMultiplier =
    keyframePerGymUsd > 0 ? roundTo(gpu3dgsPerGymUsd / keyframePerGymUsd, 1) : 1;
  const costReductionPct =
    gpu3dgsPerGymUsd > 0
      ? roundTo(((gpu3dgsPerGymUsd - keyframePerGymUsd) / gpu3dgsPerGymUsd) * 100, 1)
      : 0;

  return {
    gymCount,
    keyframesPerGym,
    keyframeVlm: {
      perGymUsd: keyframePerGymUsd,
      rangeUsd: { min: 0.004, max: 0.01 },
      totalUsd: keyframeTotalUsd,
      serverCompute: 'Zero (in-browser canvas sampler + deterministic layout solver)',
      strengths: [
        'Handles full-wall gym mirrors without SfM reflection explosions',
        'Resilient to walkthrough jump cuts, doorway transitions, and multi-floor stairs',
        'Outputs editable semantic GymSpec 0.1-beta JSON ready for Hevy mapping & A* routing',
      ],
    },
    gpu3dgs: {
      perGymUsd: roundTo(gpu3dgsPerGymUsd, 2),
      rangeUsd: { min: 0.15, max: 0.8 },
      totalUsd: gpu3dgsTotalUsd,
      serverCompute: 'Dedicated GPU cluster (COLMAP pose estimation + 3DGS training)',
      failureModes: [
        'Wall-to-wall gym mirrors poison Structure-from-Motion camera poses',
        'Jump cuts, crowded aisles, and stair climbs fracture 3D Gaussian point clouds',
        'Produces multi-megabyte splats without structured Hevy station bindings or routing',
      ],
    },
    savingsMultiplier,
    totalSavingsUsd,
    costReductionPct,
  };
}

function isCustomStationLabel(station: GymStation): boolean {
  const label = station.label?.trim();
  if (!label) return false;
  const def = STATION_BY_KIND[station.kind];
  const normalizedLabel = label.replace(/\s*#\d+$/i, '').trim().toLowerCase();
  const normalizedDefault = def.name.trim().toLowerCase();
  return normalizedLabel.length > 0 && normalizedLabel !== normalizedDefault;
}

export function computeAcquisitionReadiness(
  gym: GymSpec,
  workouts: readonly HevyWorkout[] = [],
  templates: readonly HevyExerciseTemplate[] = [],
): AcquisitionReadinessReport {
  const allStations = getAllStations(gym);
  const equipmentStations = allStations.filter(
    ({ station }) => STATION_BY_KIND[station.kind].isEquipment,
  );
  const nonTrainingStations = allStations.filter(
    ({ station }) => !STATION_BY_KIND[station.kind].isEquipment,
  );

  // Gate 1: Geo-location
  const loc = gym.location;
  const hasGeoLocation = Boolean(
    loc &&
      loc.city.trim().length > 0 &&
      loc.city.trim().toLowerCase() !== 'mapped district' &&
      loc.country.trim().length > 0 &&
      Number.isFinite(loc.lat) &&
      Number.isFinite(loc.lng) &&
      !(loc.lat === 0 && loc.lng === 0),
  );

  // Gate 2: Architectural envelope
  let totalRooms = 0;
  let totalWalls = 0;
  let totalDoors = 0;
  let levelsWithConnectors = 0;
  for (const level of gym.levels) {
    totalRooms += level.rooms?.length ?? 0;
    totalWalls += level.walls?.length ?? 0;
    totalDoors += level.doors?.length ?? 0;
    if ((level.connectors?.length ?? 0) > 0) {
      levelsWithConnectors += 1;
    }
  }
  const needsConnectors = gym.levels.length > 1;
  const hasValidConnectors = !needsConnectors || levelsWithConnectors === gym.levels.length;
  const hasArchitecturalFeatures = totalRooms > 0 || totalWalls > 0 || totalDoors > 0;
  const hasArchitecturalEnvelope = hasArchitecturalFeatures && hasValidConnectors;

  // Gate 3: Equipment coverage (>= 75% of active workout exercise entries)
  const projection = projectWorkoutsOntoGym({
    gym,
    workouts,
    templates,
  });
  const coveragePct =
    projection.totalExerciseEntries > 0
      ? Math.round((projection.matchedExercisesCount / projection.totalExerciseEntries) * 100)
      : equipmentStations.length >= 4
        ? 100
        : Math.round((equipmentStations.length / 4) * 100);
  const unmappedCount = projection.unmappedExercises.length;
  const hasEquipmentCoverage =
    projection.totalExerciseEntries > 0
      ? coveragePct >= 75
      : equipmentStations.length >= 4;

  // Gate 4: Explicit Hevy bindings or curated station labels
  const explicitBindingCount = allStations.filter(
    ({ station }) =>
      (station.hevyBinding?.templateIds?.length ?? 0) > 0 ||
      (station.hevyBinding?.keywords?.length ?? 0) > 0,
  ).length;
  const customLabelCount = equipmentStations.filter(({ station }) =>
    isCustomStationLabel(station),
  ).length;
  const hasExplicitHevyBindings = explicitBindingCount > 0 || customLabelCount >= 3;

  // Gate 5: Amenities, surroundings & wet/support spaces
  const hasSurroundings = Boolean(
    gym.theme?.surroundings && gym.theme.surroundings !== 'minimal',
  );
  const hasWetOrSupportRoom = gym.levels.some((level) =>
    (level.rooms ?? []).some(
      (room) =>
        room.kind === 'reception' ||
        room.kind === 'changing' ||
        room.kind === 'showers' ||
        room.kind === 'sauna' ||
        room.kind === 'pool' ||
        room.kind === 'lobby',
    ),
  );
  const hasWetOrSupportFloor = gym.levels.some((level) =>
    level.floors.some(
      (tile) =>
        tile.kind === 'tile' ||
        tile.kind === 'wet_tile' ||
        tile.kind === 'sauna_wood' ||
        tile.kind === 'pool_deck' ||
        (tile.kind === 'void' && !FLOOR_BY_KIND[tile.kind].walkable),
    ),
  );
  const hasAmenities = (gym.amenities?.length ?? 0) > 0;
  const hasSupportSpaces =
    nonTrainingStations.length > 0 || hasWetOrSupportRoom || (hasAmenities && hasWetOrSupportFloor);
  const hasAmenitiesAndContext = hasSurroundings && hasSupportSpaces;

  const checks: AcquisitionReadinessCheck[] = [
    {
      id: 'hasGeoLocation',
      label: 'Atlas Geo-Location',
      passed: hasGeoLocation,
      weight: 20,
      detail: hasGeoLocation && loc
        ? `${loc.city}, ${loc.country} (${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)})`
        : 'Missing verified city & lat/lng coordinates',
    },
    {
      id: 'hasArchitecturalEnvelope',
      label: 'Architectural Envelope',
      passed: hasArchitecturalEnvelope,
      weight: 20,
      detail: hasArchitecturalEnvelope
        ? `${totalRooms} rooms · ${totalWalls} walls · ${totalDoors} doors${needsConnectors ? ` · ${levelsWithConnectors}/${gym.levels.length} floors linked` : ''}`
        : needsConnectors && !hasValidConnectors
          ? `Multi-floor club missing stair/elevator connectors (${levelsWithConnectors}/${gym.levels.length} levels linked)`
          : 'Add rooms, perimeter walls, or entry doors',
    },
    {
      id: 'hasEquipmentCoverage',
      label: 'Hevy Equipment Coverage',
      passed: hasEquipmentCoverage,
      weight: 20,
      detail:
        projection.totalExerciseEntries > 0
          ? `${coveragePct}% of workout entries mapped (${projection.matchedExercisesCount}/${projection.totalExerciseEntries})`
          : `${equipmentStations.length} equipment stations placed (min 4 recommended)`,
    },
    {
      id: 'hasExplicitHevyBindings',
      label: 'Explicit Hevy Bindings',
      passed: hasExplicitHevyBindings,
      weight: 20,
      detail:
        explicitBindingCount > 0
          ? `${explicitBindingCount} station${explicitBindingCount === 1 ? '' : 's'} with explicit Hevy template bindings`
          : customLabelCount >= 3
            ? `${customLabelCount} stations customized with club-specific labels`
            : 'Pin explicit Hevy template IDs or customize station labels',
    },
    {
      id: 'hasAmenitiesAndContext',
      label: 'Amenities & Surroundings',
      passed: hasAmenitiesAndContext,
      weight: 20,
      detail: hasAmenitiesAndContext
        ? `${gym.theme?.surroundings ?? 'context'} · ${nonTrainingStations.length} support fixtures · ${gym.amenities?.length ?? 0} amenities`
        : 'Set exterior surroundings and tag reception, lockers, or wet spaces',
    },
  ];

  const score = checks.reduce((sum, check) => sum + (check.passed ? check.weight : 0), 0);
  const passedCount = checks.filter((c) => c.passed).length;
  const tier: AcquisitionReadinessTier =
    score >= 80 ? 'verified' : score >= 40 ? 'mapped' : 'seeded';

  const microContributions: MicroContributionPrompt[] = [];

  if (!hasGeoLocation) {
    microContributions.push({
      id: 'mc-geo-location',
      gateId: 'hasGeoLocation',
      title: 'Confirm building coordinates for Atlas listing',
      description:
        'Import the building perimeter from OpenStreetMap or pin exact city & lat/lng coordinates so travellers can discover this club.',
      impactPoints: 20,
      estimatedSeconds: 15,
    });
  }

  if (!hasArchitecturalEnvelope) {
    if (needsConnectors && !hasValidConnectors) {
      microContributions.push({
        id: 'mc-floor-connectors',
        gateId: 'hasArchitecturalEnvelope',
        title: 'Add floor connectors for multi-level routing',
        description:
          'Place reciprocal stairs or elevator shafts on every floor so A* pathfinding can calculate multi-floor workout travel.',
        impactPoints: 20,
        estimatedSeconds: 20,
      });
    } else {
      microContributions.push({
        id: 'mc-envelope-walls',
        gateId: 'hasArchitecturalEnvelope',
        title: 'Trace perimeter walls, rooms, and entry doors',
        description:
          'Draw the main room zones and perimeter walls (or import an OSM building polygon) to lock in architectural scale.',
        impactPoints: 20,
        estimatedSeconds: 30,
      });
    }
  }

  if (unmappedCount > 0) {
    const sampleTitles = projection.unmappedExercises.slice(0, 4).map((ex) => ex.title);
    microContributions.push({
      id: 'mc-pin-unmapped',
      gateId: 'hasEquipmentCoverage',
      title: `Pin ${unmappedCount} unmapped exercise${unmappedCount === 1 ? '' : 's'} to stations`,
      description: `Missing stations for: ${sampleTitles.join(', ')}${unmappedCount > sampleTitles.length ? ` (+${unmappedCount - sampleTitles.length} more)` : ''}.`,
      impactPoints: hasEquipmentCoverage ? 5 : 20,
      estimatedSeconds: 25,
      unmappedExercises: sampleTitles,
    });
  } else if (!hasEquipmentCoverage) {
    microContributions.push({
      id: 'mc-add-equipment',
      gateId: 'hasEquipmentCoverage',
      title: 'Add starter training stations to reach 4+ equipment bays',
      description:
        'Drop power racks, benches, cables, or ergs onto the floor so Hevy routines can map onto real stations.',
      impactPoints: 20,
      estimatedSeconds: 20,
    });
  }

  if (!hasExplicitHevyBindings) {
    microContributions.push({
      id: 'mc-hevy-bindings',
      gateId: 'hasExplicitHevyBindings',
      title: 'Bind Hevy exercise templates or label key stations',
      description:
        'Attach explicit hevyBinding.templateIds or name club-specific machines (e.g. "Eleiko Platform #1", "Woodway Runner") for high-precision matching.',
      impactPoints: 20,
      estimatedSeconds: 20,
    });
  }

  if (!hasAmenitiesAndContext) {
    microContributions.push({
      id: 'mc-amenities-context',
      gateId: 'hasAmenitiesAndContext',
      title: 'Tag surroundings, reception, and wet/support spaces',
      description:
        'Pick a realistic street/carpark/garden setting and drop reception desk, lockers, showers, or sauna amenities.',
      impactPoints: 20,
      estimatedSeconds: 15,
    });
  }

  return {
    score,
    tier,
    passedCount,
    totalChecks: checks.length,
    coveragePct,
    unmappedCount,
    checks,
    microContributions,
  };
}
