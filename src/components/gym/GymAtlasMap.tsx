'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useTheme } from '@rtkelly-labs/design-system';
import type { GymSpec } from '@/lib/gym/schema';

export interface GymAtlasMapProps {
  gyms: readonly GymSpec[];
  activeGymId: string;
  onSelectGym: (gymId: string) => void;
  pinPickMode?: boolean;
  onPickCoordinates?: (lat: number, lng: number) => void;
}

export function GymAtlasMap({
  gyms,
  activeGymId,
  onSelectGym,
  pinPickMode = false,
  onPickCoordinates,
}: GymAtlasMapProps) {
  const { level } = useTheme();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const markersLayerRef = useRef<import('leaflet').LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectGym);
  const onPickRef = useRef(onPickCoordinates);
  const pinPickRef = useRef(pinPickMode);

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

      const layerGroup = L.layerGroup().addTo(map);

      map.on('click', (event: import('leaflet').LeafletMouseEvent) => {
        if (pinPickRef.current && onPickRef.current) {
          onPickRef.current(
            Number(event.latlng.lat.toFixed(4)),
            Number(event.latlng.lng.toFixed(4)),
          );
        }
      });

      mapInstanceRef.current = map;
      markersLayerRef.current = layerGroup;

      const tileUrl =
        level === 'midnight'
          ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
          : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

      tileLayerRef.current = L.tileLayer(tileUrl, {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 18,
      }).addTo(map);

      renderMarkers(L, layerGroup, gyms, activeGymId);
    }

    function renderMarkers(
      L: typeof import('leaflet'),
      group: import('leaflet').LayerGroup,
      list: readonly GymSpec[],
      selectedId: string,
    ) {
      group.clearLayers();
      for (const gym of list) {
        if (!gym.location) continue;
        const isActive = gym.id === selectedId;
        const icon = L.divIcon({
          className: 'hevy-gym-atlas-pin',
          html: `<div style="padding:2px 6px;border:2px solid var(--ds-border-strong);background:${isActive ? 'var(--ds-accent-primary)' : 'var(--ds-surface-base)'};color:${isActive ? 'var(--ds-text-inverse)' : 'var(--ds-text-primary)'};font-family:monospace;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:3px 3px 0 var(--ds-border-strong);">${gym.name}</div>`,
          iconSize: [0, 0],
          iconAnchor: [16, 12],
        });

        const marker = L.marker([gym.location.lat, gym.location.lng], { icon });
        marker.on('click', () => onSelectRef.current(gym.id));
        marker.addTo(group);
      }
    }

    void initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      }
    };
    // Initial mount creates the Leaflet instance; theme and marker updates run in dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    async function swapTiles() {
      const map = mapInstanceRef.current;
      if (!map) return;
      const L = await import('leaflet');
      if (tileLayerRef.current) {
        tileLayerRef.current.remove();
      }
      const tileUrl =
        level === 'midnight'
          ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
          : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
      tileLayerRef.current = L.tileLayer(tileUrl, {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 18,
      }).addTo(map);
    }
    void swapTiles();
  }, [level]);

  useEffect(() => {
    async function syncMarkers() {
      const group = markersLayerRef.current;
      const map = mapInstanceRef.current;
      if (!group || !map) return;
      const L = await import('leaflet');
      group.clearLayers();
      for (const gym of gyms) {
        if (!gym.location) continue;
        const isActive = gym.id === activeGymId;
        const icon = L.divIcon({
          className: 'hevy-gym-atlas-pin',
          html: `<div style="padding:2px 6px;border:2px solid var(--ds-border-strong);background:${isActive ? 'var(--ds-accent-primary)' : 'var(--ds-surface-base)'};color:${isActive ? 'var(--ds-text-inverse)' : 'var(--ds-text-primary)'};font-family:monospace;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:3px 3px 0 var(--ds-border-strong);">${gym.name}</div>`,
          iconSize: [0, 0],
          iconAnchor: [16, 12],
        });
        const marker = L.marker([gym.location.lat, gym.location.lng], { icon });
        marker.on('click', () => onSelectRef.current(gym.id));
        marker.addTo(group);
      }

      const active = gyms.find((g) => g.id === activeGymId);
      if (active?.location) {
        map.panTo([active.location.lat, active.location.lng], { animate: true });
      }
    }
    void syncMarkers();
  }, [activeGymId, gyms]);

  return (
    <div className="border-2 border-edge-strong bg-surface-base">
      <div
        ref={mapElRef}
        className="h-80 w-full"
        aria-label="Community Gym Atlas Map"
      />
    </div>
  );
}
