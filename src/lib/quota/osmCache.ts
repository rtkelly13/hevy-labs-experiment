export const OSM_CACHE_TTL_MS = 900_000;
export const OSM_CACHE_MAX_ENTRIES = 250;

interface OsmCacheEntry {
  value: unknown;
  expiresAtMs: number;
  storedAtMs: number;
}

interface OsmCacheState {
  entries: Map<string, OsmCacheEntry>;
  hits: number;
  misses: number;
}

export interface OsmCacheStats {
  hits: number;
  misses: number;
  entries: number;
}

declare global {
  var __hevyLabsOsmCache: OsmCacheState | undefined;
}

function getCacheState(): OsmCacheState {
  if (!globalThis.__hevyLabsOsmCache) {
    globalThis.__hevyLabsOsmCache = {
      entries: new Map<string, OsmCacheEntry>(),
      hits: 0,
      misses: 0,
    };
  }
  return globalThis.__hevyLabsOsmCache;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function roundCoordBucket(degrees: number): number {
  const rounded = Math.round(degrees * 1_000) / 1_000;
  return normalizeZero(rounded);
}

function roundRadiusBucket(radiusMeters: number): number {
  const bucketed = Math.round(radiusMeters / 50) * 50;
  return Math.max(50, bucketed);
}

function pruneExpired(entries: Map<string, OsmCacheEntry>, nowMs: number): void {
  for (const [key, entry] of entries.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      entries.delete(key);
    }
  }
}

export function buildOsmCacheKey(lat: number, lng: number, radius: number): string {
  const latBucket = roundCoordBucket(lat).toFixed(3);
  const lngBucket = roundCoordBucket(lng).toFixed(3);
  const radiusBucket = roundRadiusBucket(radius);
  return `osm:${latBucket}:${lngBucket}:${radiusBucket}`;
}

export function getCachedOsmFootprint<T = unknown>(
  lat: number,
  lng: number,
  radius: number,
  nowMs: number = Date.now(),
): T | null {
  const state = getCacheState();
  const key = buildOsmCacheKey(lat, lng, radius);
  const entry = state.entries.get(key);

  if (!entry) {
    state.misses += 1;
    return null;
  }

  if (entry.expiresAtMs <= nowMs) {
    state.entries.delete(key);
    state.misses += 1;
    return null;
  }

  state.hits += 1;
  return entry.value as T;
}

export function setCachedOsmFootprint<T = unknown>(
  lat: number,
  lng: number,
  radius: number,
  value: T,
  nowMs: number = Date.now(),
): void {
  const state = getCacheState();
  const key = buildOsmCacheKey(lat, lng, radius);

  if (state.entries.has(key)) {
    state.entries.delete(key);
  } else if (state.entries.size >= OSM_CACHE_MAX_ENTRIES) {
    pruneExpired(state.entries, nowMs);
    while (state.entries.size >= OSM_CACHE_MAX_ENTRIES) {
      const oldestKey = state.entries.keys().next().value;
      if (oldestKey === undefined) break;
      state.entries.delete(oldestKey);
    }
  }

  state.entries.set(key, {
    value,
    storedAtMs: nowMs,
    expiresAtMs: nowMs + OSM_CACHE_TTL_MS,
  });
}

export function getOsmCacheStats(nowMs: number = Date.now()): OsmCacheStats {
  const state = getCacheState();
  pruneExpired(state.entries, nowMs);
  return {
    hits: state.hits,
    misses: state.misses,
    entries: state.entries.size,
  };
}

export function resetOsmCacheForTests(): void {
  globalThis.__hevyLabsOsmCache = undefined;
}
