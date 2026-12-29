'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button, useTheme } from '@rtkelly-labs/design-system';
import { Camera, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { getStationIntensity, type GymHevyProjection, type HeatmapMetric } from '@/lib/gym/mapper';
import { getFloorKindAt } from '@/lib/gym/pathfinding';
import type { AvatarFrameState } from '@/lib/gym/replay';
import type { FloorKind, GymSpec, GymStation, StationKind, StationRotation } from '@/lib/gym/schema';
import { readCanvasThemePalette, type CanvasThemePalette } from './palette';
import {
  drawFloorTile,
  drawPixelAvatar,
  drawRoomWalls,
  drawStationSprite,
  screenToIso,
  TILE_H,
  TILE_W,
  WALL_HEIGHT,
} from './sprites';

export type BuilderTool =
  | { kind: 'select' }
  | { kind: 'station'; stationKind: StationKind; rotation: StationRotation }
  | { kind: 'floor'; floorKind: FloorKind }
  | { kind: 'erase' };

export interface IsometricGymCanvasProps {
  gym: GymSpec;
  projection: GymHevyProjection;
  heatmapMetric: HeatmapMetric;
  selectedStationId: string | null;
  onSelectStation: (stationId: string | null) => void;
  builderMode: boolean;
  builderTool: BuilderTool;
  onTileAction?: (x: number, y: number) => void;
  avatarState?: AvatarFrameState | null;
  highlightPath?: ReadonlyArray<{ x: number; y: number }>;
  livePulseEnabled?: boolean;
}

function heatColorForIntensity(intensity: number, p: CanvasThemePalette, metric: HeatmapMetric): string {
  if (metric === 'recency') {
    return intensity > 0.6 ? p.intentSuccess : intensity > 0.3 ? p.intentInfo : p.accentSecondary;
  }
  if (intensity > 0.72) return p.intentDanger;
  if (intensity > 0.4) return p.intentWarning;
  return p.accentPrimary;
}

export function IsometricGymCanvas({
  gym,
  projection,
  heatmapMetric,
  selectedStationId,
  onSelectStation,
  builderMode,
  builderTool,
  onTileAction,
  avatarState = null,
  highlightPath = [],
  livePulseEnabled = false,
}: IsometricGymCanvasProps) {
  const { level } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(1.15);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 820,
    height: 520,
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, originPanX: 0, originPanY: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setCanvasSize({
        width: Math.max(320, Math.floor(rect.width)),
        height: Math.max(440, Math.min(600, Math.floor(rect.width * 0.62))),
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const getOrigin = useCallback(() => {
    const isoHeight = (gym.grid.width + gym.grid.height) * (TILE_H / 2);
    const originX =
      canvasSize.width / (2 * zoom) +
      ((gym.grid.height - gym.grid.width) * (TILE_W / 4)) +
      pan.x / zoom;
    const originY =
      Math.max(WALL_HEIGHT + 24, (canvasSize.height / zoom - isoHeight) / 2 + 26) + pan.y / zoom;
    return { originX, originY };
  }, [canvasSize.height, canvasSize.width, gym.grid.height, gym.grid.width, pan.x, pan.y, zoom]);

  const shouldAnimate =
    Boolean(avatarState) || livePulseEnabled || heatmapMetric === 'recency';

  const drawScene = useCallback(
    (timeMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(canvasSize.width * dpr);
      const targetH = Math.floor(canvasSize.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const palette = readCanvasThemePalette();
      const { originX, originY } = getOrigin();

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // Background fill
      ctx.fillStyle = palette.surfaceSunken;
      ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

      // Subtle architectural dot grid in background
      ctx.fillStyle = palette.borderSubtle;
      ctx.globalAlpha = 0.35;
      for (let y = 16; y < canvasSize.height; y += 24) {
        for (let x = 16; x < canvasSize.width; x += 24) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.globalAlpha = 1;

      ctx.scale(zoom, zoom);

      // 1. Cut-away Habbo room back walls
      drawRoomWalls(ctx, gym.grid.width, gym.grid.height, originX, originY, palette);

      // Map stations by tile for quick lookup
      const stationByTile = new Map<string, GymStation>();
      for (const st of gym.stations) {
        stationByTile.set(`${st.x},${st.y}`, st);
      }
      const pathTiles = new Set(highlightPath.map((pt) => `${pt.x},${pt.y}`));
      const pulsePhase = (timeMs / 450) % (Math.PI * 2);

      // 2. Floor pass in strict back-to-front painter's order (gx + gy)
      for (let gy = 0; gy < gym.grid.height; gy++) {
        for (let gx = 0; gx < gym.grid.width; gx++) {
          const floorKind = getFloorKindAt(gym, gx, gy);
          const station = stationByTile.get(`${gx},${gy}`);
          const stats = station ? projection.byStationId[station.id] : undefined;
          const intensity = getStationIntensity(stats, projection, heatmapMetric);
          const onReplayPath = pathTiles.has(`${gx},${gy}`);
          const effectiveIntensity = onReplayPath ? Math.max(intensity, 0.35) : intensity;
          const heatColor = onReplayPath
            ? palette.intentInfo
            : heatColorForIntensity(intensity, palette, heatmapMetric);

          const isHovered = hoveredTile?.x === gx && hoveredTile?.y === gy;
          const isSelected = Boolean(station && station.id === selectedStationId);

          drawFloorTile(ctx, gx, gy, floorKind, originX, originY, palette, {
            showLeftSlab: gy === gym.grid.height - 1 || getFloorKindAt(gym, gx, gy + 1) === 'void',
            showRightSlab: gx === gym.grid.width - 1 || getFloorKindAt(gym, gx + 1, gy) === 'void',
            heatIntensity: effectiveIntensity,
            heatColor,
            isHovered,
            isSelected,
            pulsePhase: livePulseEnabled || heatmapMetric === 'recency' ? pulsePhase : 0,
          });
        }
      }

      // 3. Collect renderable entities (stations + ghost preview + avatar) and depth-sort by (x + y)
      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      for (const station of gym.stations) {
        const stats = projection.byStationId[station.id];
        const intensity = getStationIntensity(stats, projection, heatmapMetric);
        const heatColor = heatColorForIntensity(intensity, palette, heatmapMetric);
        drawables.push({
          depth: station.x + station.y + 0.1,
          draw: () =>
            drawStationSprite(ctx, station, originX, originY, palette, {
              selected: station.id === selectedStationId,
              heatIntensity: intensity,
              heatColor,
              pulsePhase,
              isLivePulse: livePulseEnabled || heatmapMetric === 'recency',
            }),
        });
      }

      if (builderMode && hoveredTile && builderTool.kind === 'station') {
        const ghostStation: GymStation = {
          id: '__ghost__',
          kind: builderTool.stationKind,
          x: hoveredTile.x,
          y: hoveredTile.y,
          rotation: builderTool.rotation,
        };
        drawables.push({
          depth: hoveredTile.x + hoveredTile.y + 0.15,
          draw: () =>
            drawStationSprite(ctx, ghostStation, originX, originY, palette, {
              ghost: true,
              heatIntensity: 0,
              heatColor: palette.accentPrimary,
              pulsePhase: 0,
              isLivePulse: false,
            }),
        });
      }

      if (avatarState) {
        drawables.push({
          depth: avatarState.x + avatarState.y + 0.35,
          draw: () => drawPixelAvatar(ctx, avatarState, originX, originY, palette, timeMs),
        });
      }

      drawables.sort((a, b) => a.depth - b.depth);
      for (const item of drawables) {
        item.draw();
      }

      ctx.restore();
    },
    [
      avatarState,
      builderMode,
      builderTool,
      canvasSize.height,
      canvasSize.width,
      getOrigin,
      gym,
      heatmapMetric,
      highlightPath,
      hoveredTile,
      livePulseEnabled,
      projection,
      selectedStationId,
      zoom,
    ],
  );

  useEffect(() => {
    // Re-render whenever theme level or scene dependencies change.
    let frameId = 0;
    if (!shouldAnimate) {
      drawScene(performance.now());
      return;
    }

    const tick = (now: number) => {
      drawScene(now);
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [drawScene, level, shouldAnimate]);

  const tileFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) / zoom;
    const sy = (clientY - rect.top) / zoom;
    const { originX, originY } = getOrigin();
    const { gx, gy } = screenToIso(sx, sy, originX, originY);
    if (gx < 0 || gy < 0 || gx >= gym.grid.width || gy >= gym.grid.height) {
      return null;
    }
    return { x: gx, y: gy };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active && (!builderMode || builderTool.kind === 'select')) {
      const dx = event.clientX - dragRef.current.startX;
      const dy = event.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        dragRef.current.moved = true;
        setPan({
          x: dragRef.current.originPanX + dx,
          y: dragRef.current.originPanY + dy,
        });
      }
    }
    setHoveredTile(tileFromPointer(event.clientX, event.clientY));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const tile = tileFromPointer(event.clientX, event.clientY);
    if (!tile) {
      if (!builderMode) onSelectStation(null);
      return;
    }

    if (builderMode && builderTool.kind !== 'select') {
      onTileAction?.(tile.x, tile.y);
      return;
    }

    const hit = gym.stations.find((s) => s.x === tile.x && s.y === tile.y);
    onSelectStation(hit?.id ?? null);
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${gym.id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const hoveredStation = hoveredTile
    ? gym.stations.find((s) => s.x === hoveredTile.x && s.y === hoveredTile.y)
    : null;
  const hoveredStats = hoveredStation ? projection.byStationId[hoveredStation.id] : undefined;

  return (
    <div className="flex flex-col border-2 border-edge-strong bg-surface-base">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-edge-strong bg-surface-raised px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <Badge accent="primary">CANVAS 2D · ISO PIXEL</Badge>
          <span className="text-content-muted">
            {gym.grid.width}×{gym.grid.height} tiles · {gym.stations.length} stations
          </span>
          {hoveredTile && (
            <span className="text-content-primary">
              [{hoveredTile.x}, {hoveredTile.y}]
              {hoveredStation ? ` · ${hoveredStation.label ?? hoveredStation.kind}` : ''}
              {hoveredStats && hoveredStats.visits > 0
                ? ` · ${hoveredStats.visits} visits · ${hoveredStats.tonnageKg.toLocaleString('en-US')} kg`
                : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setZoom(1.15);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset camera"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="inverse"
            size="sm"
            onClick={handleExportPng}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>PNG</span>
          </Button>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          style={{ width: canvasSize.width, height: canvasSize.height }}
          className="block cursor-crosshair touch-none select-none"
          aria-label={`Isometric pixel-art gym floorplan for ${gym.name}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragRef.current.active = false;
            setHoveredTile(null);
          }}
        />
      </div>
    </div>
  );
}
