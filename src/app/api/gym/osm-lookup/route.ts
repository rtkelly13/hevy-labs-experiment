import { NextResponse } from 'next/server';
import { readHevyEnv } from '@/lib/auth/config';
import { isDemoModeEnabled, readOAuthSession } from '@/lib/auth/session';
import {
  SAMPLE_OSM_FOOTPRINTS,
  buildOverpassGymQuery,
  type OverpassElement,
  type OverpassResponse,
} from '@/lib/gym/acquisition';
import {
  attachQuotaHeaders,
  enforceApiQuota,
  type QuotaConnectionMode,
} from '@/lib/quota/guard';
import {
  getCachedOsmFootprint,
  setCachedOsmFootprint,
} from '@/lib/quota/osmCache';

const OVERPASS_INTERPRETER_URL = 'https://overpass-api.de/api/interpreter';
const OVERPASS_TIMEOUT_MS = 4_000;
const DEFAULT_RADIUS_METERS = 350;
const MIN_RADIUS_METERS = 50;
const MAX_RADIUS_METERS = 1_500;

interface CachedOsmFootprintPayload {
  ok: true;
  source: 'overpass';
  query: { lat: number; lng: number; radius: number };
  elements: OverpassElement[];
}

async function resolveOsmAuthContext(): Promise<{
  mode: QuotaConnectionMode;
  userId?: string;
}> {
  try {
    if (await isDemoModeEnabled()) {
      return { mode: 'demo' };
    }

    const session = await readOAuthSession();
    if (session) {
      return { mode: 'oauth', userId: session.userId };
    }
  } catch {
    // Fallback cleanly when invoked outside Next.js request cookie scope
  }

  if (readHevyEnv().localApiKey) {
    return { mode: 'api-key' };
  }

  return { mode: 'disconnected' };
}

function parseBoundedNumber(
  raw: string | null,
  min: number,
  max: number,
): number | null {
  if (raw === null || raw.trim() === '') return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
}

function hasValidPolygonGeometry(el: OverpassElement): boolean {
  return Array.isArray(el.geometry) && el.geometry.length >= 3;
}

function buildOfflineFallbackResponse(
  lat: number,
  lng: number,
  radius: number,
  note: string,
) {
  return NextResponse.json(
    {
      ok: true,
      source: 'offline_fallback' as const,
      cached: false,
      query: { lat, lng, radius },
      fallbackSample: SAMPLE_OSM_FOOTPRINTS[0],
      note,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-OSM-Cache': 'MISS',
      },
    },
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const lat = parseBoundedNumber(url.searchParams.get('lat'), -90, 90);
  if (lat === null) {
    return NextResponse.json(
      { ok: false, error: 'Invalid lat parameter. Expected a number between -90 and 90.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const lng = parseBoundedNumber(url.searchParams.get('lng'), -180, 180);
  if (lng === null) {
    return NextResponse.json(
      { ok: false, error: 'Invalid lng parameter. Expected a number between -180 and 180.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const rawRadius = url.searchParams.get('radius');
  let radius = DEFAULT_RADIUS_METERS;
  if (rawRadius !== null && rawRadius.trim() !== '') {
    const parsedRadius = parseBoundedNumber(
      rawRadius,
      MIN_RADIUS_METERS,
      MAX_RADIUS_METERS,
    );
    if (parsedRadius === null) {
      return NextResponse.json(
        {
          ok: false,
          error: `Invalid radius parameter. Expected a number between ${MIN_RADIUS_METERS} and ${MAX_RADIUS_METERS} meters.`,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    radius = Math.round(parsedRadius);
  }

  const authContext = await resolveOsmAuthContext();
  const cached = getCachedOsmFootprint<CachedOsmFootprintPayload>(lat, lng, radius);

  if (cached) {
    const quota = await enforceApiQuota(request, 'osm_overpass_cache_hit', authContext);
    if (!quota.allowed) {
      return quota.response;
    }

    return attachQuotaHeaders(
      NextResponse.json(
        {
          ...cached,
          cached: true,
        },
        {
          headers: {
            'Cache-Control': 'no-store',
            'X-OSM-Cache': 'HIT',
          },
        },
      ),
      quota.headers,
    );
  }

  const quota = await enforceApiQuota(request, 'osm_overpass_lookup', authContext);
  if (!quota.allowed) {
    return quota.response;
  }

  const overpassQuery = buildOverpassGymQuery(lat, lng, radius);

  try {
    const response = await fetch(OVERPASS_INTERPRETER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
        'User-Agent': 'HevyLabsGymAtlas/0.1 (+https://developers.hevy.com)',
      },
      body: new URLSearchParams({ data: overpassQuery }).toString(),
      signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
      cache: 'no-store',
    });

    if (!response.ok) {
      return attachQuotaHeaders(
        buildOfflineFallbackResponse(
          lat,
          lng,
          radius,
          `Overpass API returned HTTP ${response.status}. Loaded bundled OSM footprint sample so synthesis continues offline.`,
        ),
        quota.headers,
      );
    }

    const payload = (await response.json()) as Partial<OverpassResponse>;
    const elements = Array.isArray(payload.elements)
      ? payload.elements.filter(hasValidPolygonGeometry)
      : [];

    if (elements.length === 0) {
      return attachQuotaHeaders(
        buildOfflineFallbackResponse(
          lat,
          lng,
          radius,
          `No OpenStreetMap fitness building polygons found within ${radius}m of (${lat.toFixed(4)}, ${lng.toFixed(4)}). Loaded bundled OSM sample instead.`,
        ),
        quota.headers,
      );
    }

    const resultPayload: CachedOsmFootprintPayload = {
      ok: true,
      source: 'overpass',
      query: { lat, lng, radius },
      elements,
    };

    setCachedOsmFootprint(lat, lng, radius, resultPayload);

    return attachQuotaHeaders(
      NextResponse.json(
        {
          ...resultPayload,
          cached: false,
        },
        {
          headers: {
            'Cache-Control': 'no-store',
            'X-OSM-Cache': 'MISS',
          },
        },
      ),
      quota.headers,
    );
  } catch (err) {
    const reason =
      err instanceof Error && err.name === 'TimeoutError'
        ? `Overpass API timed out after ${OVERPASS_TIMEOUT_MS / 1000}s`
        : 'Overpass API unreachable or offline';
    return attachQuotaHeaders(
      buildOfflineFallbackResponse(
        lat,
        lng,
        radius,
        `${reason}. Loaded bundled OSM footprint sample so synthesis continues seamlessly.`,
      ),
      quota.headers,
    );
  }
}
