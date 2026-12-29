'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '@rtkelly-labs/design-system';
import type { GymSpec } from '@/lib/gym/schema';

export interface GymAtlasTravelArc {
  fromGymId: string;
  toGymId: string;
  workoutsCount: number;
}

export interface GymAtlasCongestionSummary {
  overallOccupancy: number;
  band: 'quiet' | 'moderate' | 'busy' | 'peak';
}

export interface GymAtlasMapProps {
  gyms: readonly GymSpec[];
  /** Backward-compatible active gym id prop. */
  activeGymId?: string;
  /** Optional alias for activeGymId; takes precedence when provided. */
  selectedGymId?: string;
  onSelectGym: (gymId: string) => void;
  pinPickMode?: boolean;
  onPickCoordinates?: (lat: number, lng: number) => void;
  /** Optional 0-100 compatibility score per gym id for pin badges and semantic coding. */
  compatibilityByGymId?: Readonly<Record<string, number>>;
  /** Optional strength travelogue arcs connecting gyms tagged via @gym:<slug>. */
  travelArcs?: readonly GymAtlasTravelArc[];
  /** Optional live congestion summary per gym id, surfaced in pin tooltips and popups. */
  congestionByGymId?: Readonly<Record<string, GymAtlasCongestionSummary>>;
  /** Optional amenity filter to narrow visible pins cleanly. */
  selectedAmenity?: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveCssToken(varName: string, fallbackVarName?: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return 'currentColor';
  }
  const styles = window.getComputedStyle(document.documentElement);
  const direct = styles.getPropertyValue(varName).trim();
  if (direct) return direct;
  if (fallbackVarName) {
    const fallback = styles.getPropertyValue(fallbackVarName).trim();
    if (fallback) return fallback;
  }
  return 'currentColor';
}

function getCompatibilityCssVar(score: number): string {
  if (score >= 80) return 'var(--ds-intent-success)';
  if (score >= 55) return 'var(--ds-intent-warning)';
  return 'var(--ds-intent-danger)';
}

function getCongestionCssVar(band: GymAtlasCongestionSummary['band']): string {
  switch (band) {
    case 'quiet':
      return 'var(--ds-intent-success)';
    case 'moderate':
      return 'var(--ds-intent-info)';
    case 'busy':
      return 'var(--ds-intent-warning)';
    case 'peak':
      return 'var(--ds-intent-danger)';
  }
}

function formatCongestionBand(band: GymAtlasCongestionSummary['band']): string {
  switch (band) {
    case 'quiet':
      return 'QUIET';
    case 'moderate':
      return 'MODERATE';
    case 'busy':
      return 'BUSY';
    case 'peak':
      return 'PEAK';
  }
}

function buildCurvedArcPoints(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  segments = 16,
): Array<[number, number]> {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const distance = Math.hypot(dLat, dLng);
  // Subtle lift proportional to span so both intercontinental and cross-city arcs curve naturally.
  const lift = Math.min(14, distance * 0.18);
  const midLat = (from.lat + to.lat) / 2 + lift;
  const midLng = (from.lng + to.lng) / 2;

  const points: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const lat = inv * inv * from.lat + 2 * inv * t * midLat + t * t * to.lat;
    const lng = inv * inv * from.lng + 2 * inv * t * midLng + t * t * to.lng;
    points.push([lat, lng]);
  }
  return points;
}

/**
 * Matches a GymSpec against a curated or free-text amenity filter.
 * Shared across GymAtlasMap and AtlasIntelligencePanel so map pins and filters stay in sync.
 */
export function gymMatchesAmenity(
  gym: GymSpec,
  amenity: string | null | undefined,
): boolean {
  const normalized = (amenity ?? '').trim().toLowerCase();
  if (!normalized || normalized === 'all') {
    return true;
  }

  const amenitiesText = (gym.amenities ?? []).join(' ').toLowerCase();
  const metaText = `${gym.name} ${gym.description ?? ''} ${gym.location?.brand ?? ''} ${amenitiesText}`.toLowerCase();

  if (normalized === 'multi-floor' || normalized === 'multi floor') {
    return gym.levels.length > 1;
  }

  if (normalized === '25m pool' || normalized === 'pool') {
    return (
      amenitiesText.includes('pool') ||
      gym.levels.some(
        (lvl) =>
          lvl.stations.some((s) => s.kind === 'lap_pool') ||
          (lvl.rooms ?? []).some((r) => r.kind === 'pool'),
      )
    );
  }

  if (normalized === 'sauna') {
    return (
      amenitiesText.includes('sauna') ||
      gym.levels.some(
        (lvl) =>
          lvl.stations.some((s) => s.kind === 'sauna_bench') ||
          (lvl.rooms ?? []).some((r) => r.kind === 'sauna'),
      )
    );
  }

  if (normalized === 'sprint turf' || normalized === 'turf') {
    return (
      amenitiesText.includes('turf') ||
      gym.levels.some(
        (lvl) =>
          lvl.grid.defaultFloor === 'turf' ||
          lvl.floors.some((f) => f.kind === 'turf') ||
          (lvl.rooms ?? []).some((r) => r.kind === 'turf'),
      )
    );
  }

  if (normalized === 'calibrated plates' || normalized === 'calibrated') {
    const hasPlatform = gym.levels.some((lvl) =>
      lvl.stations.some((s) => s.kind === 'deadlift_platform'),
    );
    const hasRack = gym.levels.some((lvl) =>
      lvl.stations.some((s) => s.kind === 'power_rack'),
    );
    return (
      metaText.includes('calibrated') ||
      metaText.includes('competition') ||
      metaText.includes('olympic') ||
      (hasPlatform && hasRack)
    );
  }

  if (normalized === 'home studio' || normalized === 'home') {
    return (
      metaText.includes('home') ||
      metaText.includes('garage') ||
      metaText.includes('wfh')
    );
  }

  return metaText.includes(normalized);
}

function buildPinHtml(params: {
  gym: GymSpec;
  isActive: boolean;
  compatibilityScore?: number;
  congestion?: GymAtlasCongestionSummary;
}): string {
  const { gym, isActive, compatibilityScore, congestion } = params;
  const labelText =
    compatibilityScore !== undefined
      ? `${Math.round(compatibilityScore)}%`
      : `${gym.levels.length}F`;
  const scoreVar =
    compatibilityScore !== undefined
      ? getCompatibilityCssVar(compatibilityScore)
      : 'var(--ds-border-strong)';

  const containerBg = isActive ? 'var(--ds-accent-primary)' : 'var(--ds-surface-base)';
  const containerFg = isActive ? 'var(--ds-text-inverse)' : 'var(--ds-text-primary)';
  const leftStripe = isActive
    ? '3px solid var(--ds-border-strong)'
    : `3px solid ${scoreVar}`;
  const shadow = isActive
    ? '3px 3px 0 var(--ds-shadow-color)'
    : '2px 2px 0 var(--ds-shadow-color)';
  const scale = isActive ? 'scale(1.12)' : 'scale(1)';

  const congestionDotHtml = congestion
    ? `<span style="display:inline-block;width:5px;height:5px;margin-left:4px;background:${getCongestionCssVar(
        congestion.band,
      )};border:1px solid var(--ds-border-strong);flex-shrink:0;"></span>`
    : '';

  return `<div style="display:inline-flex;align-items:center;justify-content:center;padding:2px 6px;border:2px solid var(--ds-border-strong);border-left:${leftStripe};background:${containerBg};color:${containerFg};font-family:var(--ds-font-mono),monospace;font-size:10px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.15;white-space:nowrap;box-shadow:${shadow};transform:translate(-50%,-50%) ${scale};">${labelText}${congestionDotHtml}</div>`;
}

function buildTooltipHtml(params: {
  gym: GymSpec;
  compatibilityScore?: number;
  congestion?: GymAtlasCongestionSummary;
}): string {
  const { gym, compatibilityScore, congestion } = params;
  const safeName = escapeHtml(gym.name);
  const locationLabel = gym.location
    ? `${escapeHtml(gym.location.city)}, ${escapeHtml(gym.location.country)}`
    : 'Custom coordinates';
  const floorLabel = `${gym.levels.length}F`;

  const compatLine =
    compatibilityScore !== undefined
      ? `<div style="margin-top:4px;display:flex;justify-content:space-between;gap:12px;"><span>COMPATIBILITY</span><strong style="color:${getCompatibilityCssVar(
          compatibilityScore,
        )};">${Math.round(compatibilityScore)}%</strong></div>`
      : '';

  const congestionLine = congestion
    ? `<div style="margin-top:2px;display:flex;justify-content:space-between;gap:12px;"><span>LIVE LOAD</span><strong style="color:${getCongestionCssVar(
        congestion.band,
      )};">${Math.round(congestion.overallOccupancy * 100)}% · ${formatCongestionBand(
        congestion.band,
      )}</strong></div>`
    : '';

  const amenityPreview =
    gym.amenities && gym.amenities.length > 0
      ? `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed var(--ds-border-subtle);color:var(--ds-text-muted);font-size:9px;">${escapeHtml(
          gym.amenities.slice(0, 3).join(' · '),
        )}</div>`
      : '';

  return `<div style="min-width:170px;padding:4px 2px;font-family:var(--ds-font-mono),monospace;font-size:10px;line-height:1.35;color:var(--ds-text-primary);background:var(--ds-surface-raised);">
    <div style="font-weight:900;text-transform:uppercase;">${safeName}</div>
    <div style="color:var(--ds-text-muted);font-size:9px;">${locationLabel} · ${floorLabel}</div>
    ${compatLine}
    ${congestionLine}
    ${amenityPreview}
  </div>`;
}

export function GymAtlasMap({
  gyms,
  activeGymId,
  selectedGymId,
  onSelectGym,
  pinPickMode = false,
  onPickCoordinates,
  compatibilityByGymId,
  travelArcs,
  congestionByGymId,
  selectedAmenity = null,
}: GymAtlasMapProps) {
  const { level } = useTheme();
  const [mapReady, setMapReady] = useState(false);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const arcsLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const markersLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const lastPannedGymIdRef = useRef<string>('');
  const onSelectRef = useRef(onSelectGym);
  const onPickRef = useRef(onPickCoordinates);
  const pinPickRef = useRef(pinPickMode);

  const resolvedSelectedId = selectedGymId ?? activeGymId ?? '';

  const visibleGyms = useMemo(
    () => gyms.filter((gym) => gymMatchesAmenity(gym, selectedAmenity)),
    [gyms, selectedAmenity],
  );

  useEffect(() => {
    onSelectRef.current = onSelectGym;
    onPickRef.current = onPickCoordinates;
    pinPickRef.current = pinPickMode;
  }, [onPickCoordinates, onSelectGym, pinPickMode]);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      const container = mapElRef.current;
      if (!container || mapInstanceRef.current) return;

      const L = await import('leaflet');
      if (cancelled || !mapElRef.current) return;

      const map = L.map(container, {
        center: [50.5, 4.0],
        zoom: 4,
        scrollWheelZoom: false,
      });

      const arcsGroup = L.layerGroup().addTo(map);
      const markersGroup = L.layerGroup().addTo(map);

      map.on('click', (event: import('leaflet').LeafletMouseEvent) => {
        if (pinPickRef.current && onPickRef.current) {
          onPickRef.current(
            Number(event.latlng.lat.toFixed(4)),
            Number(event.latlng.lng.toFixed(4)),
          );
        }
      });

      mapInstanceRef.current = map;
      arcsLayerRef.current = arcsGroup;
      markersLayerRef.current = markersGroup;
      setMapReady(true);
    }

    void initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        arcsLayerRef.current = null;
        markersLayerRef.current = null;
        setMapReady(false);
      }
    };
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    let cancelled = false;

    async function mountTiles() {
      const map = mapInstanceRef.current;
      if (!map) return;
      const L = await import('leaflet');
      if (cancelled || !mapInstanceRef.current) return;

      if (!tileLayerRef.current) {
        tileLayerRef.current = L.tileLayer(
          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19,
          },
        ).addTo(map);
      }

      const tilePane = map.getPane('tilePane');
      if (tilePane) {
        tilePane.style.filter =
          level === 'midnight'
            ? 'invert(1) hue-rotate(180deg) brightness(0.88) contrast(0.95) saturate(0.75)'
            : 'saturate(0.85) contrast(1.03)';
      }
    }

    void mountTiles();
    return () => {
      cancelled = true;
    };
  }, [level, mapReady]);

  useEffect(() => {
    if (!mapReady) return;
    let cancelled = false;

    async function syncOverlays() {
      const markersGroup = markersLayerRef.current;
      const arcsGroup = arcsLayerRef.current;
      const map = mapInstanceRef.current;
      if (!markersGroup || !arcsGroup || !map) return;

      const L = await import('leaflet');
      if (cancelled || !mapInstanceRef.current) return;

      markersGroup.clearLayers();
      arcsGroup.clearLayers();

      const visibleById = new Map(visibleGyms.map((gym) => [gym.id, gym]));

      // Draw Strength Travelogue Footprint arcs beneath markers.
      if (travelArcs && travelArcs.length > 0) {
        const arcColor = resolveCssToken('--ds-accent-secondary', '--ds-accent-primary');
        for (const arc of travelArcs) {
          const fromGym = visibleById.get(arc.fromGymId);
          const toGym = visibleById.get(arc.toGymId);
          if (!fromGym?.location || !toGym?.location) continue;
          if (fromGym.id === toGym.id) continue;

          const points = buildCurvedArcPoints(fromGym.location, toGym.location);
          const weight = Math.min(5, Math.max(2, Math.round(1.5 + Math.log2(Math.max(1, arc.workoutsCount)))));

          const polyline = L.polyline(points, {
            color: arcColor,
            weight,
            opacity: 0.85,
            dashArray: '7 6',
          });

          const arcTooltip = `<div style="font-family:var(--ds-font-mono),monospace;font-size:10px;color:var(--ds-text-primary);"><strong>${escapeHtml(
            fromGym.location.city,
          )} → ${escapeHtml(toGym.location.city)}</strong><br/>${
            arc.workoutsCount
          } tagged transition${arc.workoutsCount === 1 ? '' : 's'}</div>`;
          polyline.bindTooltip(arcTooltip, { sticky: true });
          polyline.addTo(arcsGroup);
        }
      }

      // Draw enriched gym pins with compatibility scores and live congestion tooltips.
      for (const gym of visibleGyms) {
        if (!gym.location) continue;
        const isActive = gym.id === resolvedSelectedId;
        const compatibilityScore = compatibilityByGymId?.[gym.id];
        const congestion = congestionByGymId?.[gym.id];

        const icon = L.divIcon({
          className: 'hevy-gym-atlas-pin',
          html: buildPinHtml({ gym, isActive, compatibilityScore, congestion }),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = L.marker([gym.location.lat, gym.location.lng], {
          icon,
          alt: gym.name,
          zIndexOffset: isActive ? 500 : 0,
        });

        marker.bindTooltip(buildTooltipHtml({ gym, compatibilityScore, congestion }), {
          permanent: false,
          direction: 'top',
          offset: [0, -14],
          opacity: 0.98,
        });

        marker.on('click', () => {
          marker.openTooltip();
          onSelectRef.current(gym.id);
        });
        marker.addTo(markersGroup);
      }

      if (resolvedSelectedId && lastPannedGymIdRef.current !== resolvedSelectedId) {
        const active = visibleById.get(resolvedSelectedId) ?? gyms.find((g) => g.id === resolvedSelectedId);
        if (active?.location) {
          map.panTo([active.location.lat, active.location.lng], { animate: true });
          lastPannedGymIdRef.current = resolvedSelectedId;
        }
      }
    }

    void syncOverlays();
    return () => {
      cancelled = true;
    };
  }, [
    compatibilityByGymId,
    congestionByGymId,
    gyms,
    level,
    mapReady,
    resolvedSelectedId,
    travelArcs,
    visibleGyms,
  ]);

  const hasCompatibility = Boolean(compatibilityByGymId && Object.keys(compatibilityByGymId).length > 0);
  const activeArcsCount = travelArcs?.length ?? 0;

  return (
    <div className="border-2 border-edge-strong bg-surface-base">
      <div
        ref={mapElRef}
        className="h-80 w-full"
        aria-label="Community Gym Atlas Map"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-edge-strong bg-surface-raised px-3 py-2 font-mono text-xs text-content-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-content-primary">
            {visibleGyms.length} / {gyms.length} CLUBS
          </span>
          {selectedAmenity && selectedAmenity.toLowerCase() !== 'all' && (
            <span className="border border-edge-default bg-surface-sunken px-1.5 py-0.5 text-accent-primary">
              FILTER: {selectedAmenity.toUpperCase()}
            </span>
          )}
          {activeArcsCount > 0 && (
            <span className="border border-edge-default bg-surface-sunken px-1.5 py-0.5 text-accent-secondary">
              {activeArcsCount} TRAVELOGUE ARC{activeArcsCount === 1 ? '' : 'S'}
            </span>
          )}
        </div>
        {hasCompatibility && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 border border-edge-strong bg-intent-success" />
              <span>80%+ FIT</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 border border-edge-strong bg-intent-warning" />
              <span>55–79% SWAP</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 border border-edge-strong bg-intent-danger" />
              <span>&lt;55% GAP</span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
