'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button } from '@rtkelly-labs/design-system';
import {
  Camera,
  Layers,
  Orbit,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GymHevyProjection, HeatmapMetric } from '@/lib/gym/mapper';
import type { LifterAppearance, SimsStatusReport } from '@/lib/gym/motives';
import { createAmbientNpcs, stepAmbientNpcs, type AmbientNpc } from '@/lib/gym/npcSim';
import type { AvatarFrameState } from '@/lib/gym/replay';
import type {
  FloorKind,
  GymSpec,
  GymStation,
  StationKind,
  StationRotation,
  StationVariant,
} from '@/lib/gym/schema';
import {
  createGymCamera,
  getEffectiveYaw,
  panVoxelCamera,
  screenToWorldGround,
  snapCameraYaw90,
  stepVoxelCamera,
  TILE_VOXELS,
  type VoxelCameraState,
} from './voxel/camera';
import { GymVoxelRenderer } from './voxel/renderer';

export type BuilderTool =
  | { kind: 'select' }
  | { kind: 'station'; stationKind: StationKind; rotation: StationRotation; variant: StationVariant }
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
  playerAppearance: LifterAppearance;
  plumbobMood: SimsStatusReport['plumbobMood'];
  ambientNpcsEnabled?: boolean;
  highlightPath?: ReadonlyArray<{ x: number; y: number }>;
  livePulseEnabled?: boolean;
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
  playerAppearance,
  plumbobMood,
  ambientNpcsEnabled = true,
  highlightPath = [],
  livePulseEnabled = false,
}: IsometricGymCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<GymVoxelRenderer | null>(null);
  const cameraRef = useRef<VoxelCameraState>(
    createGymCamera(gym.grid.width, gym.grid.height),
  );
  const npcsRef = useRef<AmbientNpc[]>(createAmbientNpcs(gym));
  const npcTickRef = useRef<number>(0);
  const lastGymIdRef = useRef<string>(gym.id);

  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [explodedSlices, setExplodedSlices] = useState<boolean>(false);
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 820,
    height: 520,
  });

  const dragRef = useRef<{
    active: boolean;
    mode: 'pan' | 'orbit';
    moved: boolean;
    lastX: number;
    lastY: number;
  }>({ active: false, mode: 'pan', moved: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    if (lastGymIdRef.current !== gym.id) {
      lastGymIdRef.current = gym.id;
      cameraRef.current = createGymCamera(gym.grid.width, gym.grid.height);
      npcsRef.current = createAmbientNpcs(gym);
    }
  }, [gym]);

  useEffect(() => {
    cameraRef.current.sliceSpread = explodedSlices ? 1.85 : 1.0;
  }, [explodedSlices]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setCanvasSize({
        width: Math.max(320, Math.floor(rect.width)),
        height: Math.max(460, Math.min(620, Math.floor(rect.width * 0.64))),
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key.toLowerCase() === 'q') {
        snapCameraYaw90(cameraRef.current, -1);
      } else if (event.key.toLowerCase() === 'e') {
        snapCameraYaw90(cameraRef.current, 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const renderOnce = useCallback(
    (timeMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (!rendererRef.current) {
        rendererRef.current = new GymVoxelRenderer();
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(canvasSize.width * dpr);
      const targetH = Math.floor(canvasSize.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ghostStation: GymStation | null =
        builderMode && hoveredTile && builderTool.kind === 'station'
          ? {
              id: '__ghost__',
              kind: builderTool.stationKind,
              x: hoveredTile.x,
              y: hoveredTile.y,
              rotation: builderTool.rotation,
              variant: builderTool.variant,
            }
          : null;

      ctx.save();
      ctx.scale(dpr, dpr);
      rendererRef.current.render({
        ctx,
        viewW: canvasSize.width,
        viewH: canvasSize.height,
        gym,
        projection,
        heatmapMetric,
        cam: cameraRef.current,
        yawMode: 'smooth',
        selectedStationId,
        hoveredTile,
        ghostStation,
        avatarState,
        playerAppearance,
        plumbobMood,
        ambientNpcs: ambientNpcsEnabled && !builderMode ? npcsRef.current : [],
        highlightPath,
        livePulseEnabled,
        timeMs,
      });
      ctx.restore();
    },
    [
      ambientNpcsEnabled,
      avatarState,
      builderMode,
      builderTool,
      canvasSize.height,
      canvasSize.width,
      gym,
      heatmapMetric,
      highlightPath,
      hoveredTile,
      livePulseEnabled,
      playerAppearance,
      plumbobMood,
      projection,
      selectedStationId,
    ],
  );

  useEffect(() => {
    let frameId = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      stepVoxelCamera(
        cameraRef.current,
        dt,
        gym.grid.width,
        gym.grid.height,
        autoRotate,
      );
      if (ambientNpcsEnabled && !builderMode) {
        npcTickRef.current += 1;
        stepAmbientNpcs(npcsRef.current, gym, dt, npcTickRef.current);
      }
      renderOnce(now);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [ambientNpcsEnabled, autoRotate, builderMode, gym, renderOnce]);

  const tileFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    const yaw = getEffectiveYaw(cam, 'smooth');
    const { wx, wy } = screenToWorldGround(sx, sy, cam, canvasSize.width, canvasSize.height, yaw);
    const gx = Math.floor(wx / TILE_VOXELS);
    const gy = Math.floor(wy / TILE_VOXELS);
    if (gx < 0 || gy < 0 || gx >= gym.grid.width || gy >= gym.grid.height) {
      return null;
    }
    return { x: gx, y: gy };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const isOrbit = event.button === 2 || event.shiftKey;
    dragRef.current = {
      active: true,
      mode: isOrbit ? 'orbit' : 'pan',
      moved: false,
      lastX: event.clientX,
      lastY: event.clientY,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.active && (drag.mode === 'orbit' || !builderMode || builderTool.kind === 'select')) {
      const dx = event.clientX - drag.lastX;
      const dy = event.clientY - drag.lastY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        drag.moved = true;
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        const cam = cameraRef.current;
        if (drag.mode === 'orbit') {
          setAutoRotate(false);
          cam.targetYaw += dx * 0.01;
          cam.targetSquash = Math.max(0.44, Math.min(0.8, cam.targetSquash + dy * 0.0025));
        } else {
          panVoxelCamera(cam, dx, dy, getEffectiveYaw(cam, 'smooth'));
        }
      }
    }
    setHoveredTile(tileFromPointer(event.clientX, event.clientY));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    const wasOrbit = dragRef.current.mode === 'orbit';
    dragRef.current.active = false;
    if (wasMoved || wasOrbit) return;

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
    link.download = `${gym.id}-voxel.png`;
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
          <Badge accent="primary">VOXEL STACK · 360°</Badge>
          <span className="text-content-muted">
            {gym.grid.width}×{gym.grid.height} · Q/E turn · Shift+drag orbit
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
            onClick={() => snapCameraYaw90(cameraRef.current, -1)}
            aria-label="Rotate gym 90 degrees left"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => snapCameraYaw90(cameraRef.current, 1)}
            aria-label="Rotate gym 90 degrees right"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={autoRotate ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setAutoRotate((v) => !v)}
            aria-label="Toggle auto orbit"
          >
            <Orbit className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={explodedSlices ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setExplodedSlices((v) => !v)}
            aria-label="Toggle exploded voxel slices"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              cameraRef.current.targetZoom = Math.max(1.15, cameraRef.current.targetZoom - 0.35);
            }}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              cameraRef.current.targetZoom = Math.min(4.2, cameraRef.current.targetZoom + 0.35);
            }}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button type="button" variant="inverse" size="sm" onClick={handleExportPng}>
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
          aria-label={`3D voxel-stack isometric gym diorama for ${gym.name}`}
          onContextMenu={(e) => e.preventDefault()}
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
