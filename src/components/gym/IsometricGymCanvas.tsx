'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@rtkelly-labs/design-system';
import { Camera, Layers, Orbit, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import type { GymHevyProjection, HeatmapMetric } from '@/lib/gym/mapper';
import type { LifterAppearance, SimsStatusReport } from '@/lib/gym/motives';
import { createAmbientNpcs, stepAmbientNpcs, type AmbientNpc } from '@/lib/gym/npcSim';
import type { AvatarFrameState } from '@/lib/gym/replay';
import {
  DEFAULT_GYM_THEME,
  toGymScene,
  type FloorKind,
  type GymSpec,
  type GymStation,
  type StationKind,
  type StationRotation,
  type StationVariant,
} from '@/lib/gym/schema';
import {
  createGymCamera,
  fitGymZoom,
  getEffectiveYaw,
  panVoxelCamera,
  screenToWorldGround,
  snapCameraYaw90,
  stepVoxelCamera,
  TILE_VOXELS,
  type VoxelCameraState,
} from './voxel/camera';
import { ART_DIRECTIONS, type ArtDirection } from './voxel/materials';
import { LightingLab, type LightingState } from './LightingLab';
import { BASE_LIGHT, RECIPES, matchingRecipe, type LightingMix } from './voxel/lighting';
import { GymVoxelRenderer, type GymVoxelRenderParams } from './voxel/renderer';

export type BuilderTool =
  | { kind: 'select' }
  | { kind: 'station'; stationKind: StationKind; rotation: StationRotation; variant: StationVariant }
  | { kind: 'floor'; floorKind: FloorKind }
  | { kind: 'erase' };

export interface IsometricGymCanvasProps {
  gym: GymSpec;
  activeLevelId?: string;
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

function quietCanvasBtnClass(active: boolean, iconOnly = false): string {
  return [
    'inline-flex cursor-pointer items-center justify-center gap-1 border font-mono text-xs uppercase tracking-wider transition-colors',
    iconOnly ? 'px-2 py-1' : 'px-2.5 py-1',
    active
      ? 'border-edge-strong bg-accent-primary font-semibold text-content-inverse'
      : 'border-edge-default bg-surface-base text-content-secondary hover:border-edge-strong hover:text-content-primary',
  ].join(' ');
}

export function IsometricGymCanvas({
  gym,
  activeLevelId,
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
  const scene = useMemo(() => toGymScene(gym, activeLevelId), [gym, activeLevelId]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const compareRef = useRef<HTMLDialogElement>(null);
  const [comparison, setComparison] = useState<'art' | { apply: (mix: LightingMix) => void } | null>(
    null,
  );
  const compareLight = comparison !== null && comparison !== 'art';
  const lastFrame = useRef<GymVoxelRenderParams | null>(null);
  const rendererRef = useRef<GymVoxelRenderer | null>(null);
  const cameraRef = useRef<VoxelCameraState>(createGymCamera(scene.grid.width, scene.grid.height));
  const npcsRef = useRef<AmbientNpc[]>(createAmbientNpcs(scene));
  const npcTickRef = useRef<number>(0);
  const lastSceneIdRef = useRef<string>(scene.id);

  const [direction, setDirection] = useState<ArtDirection>('club');
  const [lighting, setLighting] = useState<LightingState>({
    mix: BASE_LIGHT,
    bypass: false,
    split: false,
  });
  const [divider, setDivider] = useState(50);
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
    if (lastSceneIdRef.current !== scene.id) {
      lastSceneIdRef.current = scene.id;
      cameraRef.current = createGymCamera(scene.grid.width, scene.grid.height);
      npcsRef.current = createAmbientNpcs(scene);
    }
  }, [scene]);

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
        height: Math.max(300, Math.min(620, Math.floor(rect.width * 0.65))),
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (compareRef.current?.open) return;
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

  useEffect(() => {
    const camera = cameraRef.current;
    camera.zoom = camera.targetZoom = fitGymZoom(
      scene.grid.width,
      scene.grid.height,
      canvasSize.width,
      canvasSize.height,
    );
  }, [scene.id, scene.grid.width, scene.grid.height, canvasSize]);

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

      const visibleAvatarState =
        avatarState && avatarState.levelId === scene.levelId ? avatarState : null;

      ctx.save();
      ctx.scale(dpr, dpr);
      const frame: GymVoxelRenderParams = {
        ctx,
        direction,
        effects: lighting.bypass ? BASE_LIGHT : lighting.mix,
        viewW: canvasSize.width,
        viewH: canvasSize.height,
        gym: scene,
        projection,
        heatmapMetric,
        cam: cameraRef.current,
        yawMode: 'smooth',
        selectedStationId,
        hoveredTile,
        ghostStation,
        avatarState: visibleAvatarState,
        playerAppearance,
        plumbobMood,
        ambientNpcs: ambientNpcsEnabled && !builderMode ? npcsRef.current : [],
        highlightPath,
        livePulseEnabled,
        timeMs,
      };
      lastFrame.current = frame;
      if (lighting.split) {
        rendererRef.current.render({ ...frame, effects: BASE_LIGHT });
        ctx.beginPath();
        ctx.rect((frame.viewW * divider) / 100, 0, frame.viewW, frame.viewH);
        ctx.clip();
      }
      rendererRef.current.render(frame);
      ctx.restore();
    },
    [
      ambientNpcsEnabled,
      avatarState,
      builderMode,
      builderTool,
      direction,
      lighting,
      divider,
      canvasSize.height,
      canvasSize.width,
      scene,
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
      stepVoxelCamera(cameraRef.current, dt, scene.grid.width, scene.grid.height, autoRotate);
      if (ambientNpcsEnabled && !builderMode) {
        npcTickRef.current += 1;
        stepAmbientNpcs(npcsRef.current, scene, dt, npcTickRef.current);
      }
      renderOnce(now);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [ambientNpcsEnabled, autoRotate, builderMode, scene, renderOnce]);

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
    if (gx < 0 || gy < 0 || gx >= scene.grid.width || gy >= scene.grid.height) {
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

    const hit = scene.stations.find((s) => s.x === tile.x && s.y === tile.y);
    onSelectStation(hit?.id ?? null);
  };

  // Render the same simulation tick in each style on demand. This avoids
  // running additional animation loops or persisting any workout data.
  useEffect(() => {
    if (!comparison) return;
    const dialog = compareRef.current,
      frame = lastFrame.current;
    if (!dialog || !frame) return;
    const renderer = new GymVoxelRenderer();
    dialog.querySelectorAll('canvas').forEach((canvas, index) => {
      canvas.width = frame.ctx.canvas.width;
      canvas.height = frame.ctx.canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(canvas.width / frame.viewW, canvas.height / frame.viewH);
      renderer.render({
        ...frame,
        ctx,
        direction: comparison === 'art' ? ART_DIRECTIONS[index].id : frame.direction,
        effects: comparison === 'art' ? frame.effects : RECIPES[index].mix,
        hoveredTile: null,
        ghostStation: null,
      });
    });
    dialog.showModal();
  }, [comparison]);

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${gym.id}-voxel.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const hoveredStation = hoveredTile
    ? scene.stations.find((s) => s.x === hoveredTile.x && s.y === hoveredTile.y)
    : null;
  const hoveredStats = hoveredStation ? projection.byStationId[hoveredStation.id] : undefined;

  return (
    <div className="flex flex-col border-2 border-edge-strong bg-surface-base">
      <div className="flex flex-col gap-1.5 border-b-2 border-edge-strong bg-surface-raised px-2.5 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <Badge accent="primary">
              {direction === 'club' && !explodedSlices ? 'ARCHITECTURAL' : 'VOXEL STACK'} · {scene.levelCode}
            </Badge>
            <span className="text-content-muted">
              {scene.grid.width}×{scene.grid.height} · Q/E turn · Shift+drag orbit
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

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              className={quietCanvasBtnClass(false, true)}
              onClick={() => snapCameraYaw90(cameraRef.current, -1)}
              aria-label="Rotate gym 90 degrees left"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={quietCanvasBtnClass(false, true)}
              onClick={() => snapCameraYaw90(cameraRef.current, 1)}
              aria-label="Rotate gym 90 degrees right"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={autoRotate}
              className={quietCanvasBtnClass(autoRotate, true)}
              onClick={() => setAutoRotate((v) => !v)}
              aria-label="Toggle auto orbit"
            >
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={explodedSlices}
              className={quietCanvasBtnClass(explodedSlices, true)}
              onClick={() => setExplodedSlices((v) => !v)}
              aria-label="Toggle exploded voxel slices"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={quietCanvasBtnClass(false, true)}
              onClick={() => {
                cameraRef.current.targetZoom = Math.max(0.5, cameraRef.current.targetZoom - 0.35);
              }}
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={quietCanvasBtnClass(false, true)}
              onClick={() => {
                cameraRef.current.targetZoom = Math.min(4.2, cameraRef.current.targetZoom + 0.35);
              }}
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={quietCanvasBtnClass(false)}
              onClick={handleExportPng}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PNG</span>
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Art direction"
          className="flex flex-wrap items-center gap-1 border-t border-edge-subtle pt-1.5"
        >
          <span className="mr-1 font-mono text-xs font-bold uppercase text-content-muted">
            Style
          </span>
          {ART_DIRECTIONS.map(({ id, name, description }) => (
            <button
              key={id}
              type="button"
              title={description}
              aria-pressed={direction === id}
              className={quietCanvasBtnClass(direction === id)}
              onClick={() => setDirection(id)}
            >
              {name}
            </button>
          ))}
          <button
            type="button"
            className={quietCanvasBtnClass(false)}
            onClick={() => setComparison('art')}
          >
            Compare
          </button>
        </div>
      </div>
      <dialog
        ref={compareRef}
        aria-label={compareLight ? 'Compare lighting recipes' : 'Compare art directions'}
        className="m-auto max-h-[94dvh] w-[min(94vw,140vh)] overflow-y-auto border-2 border-edge-strong bg-surface-base p-3 text-content-primary backdrop:bg-surface-base/80"
        onClose={(event) => {
          setComparison(null);
          event.currentTarget.querySelectorAll('canvas').forEach((canvas) => {
            canvas.width = 0;
            canvas.height = 0;
          });
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold uppercase">
            {compareLight ? 'Choose a lighting recipe' : 'Choose an art direction'}
          </span>
          <button
            type="button"
            className={quietCanvasBtnClass(false)}
            onClick={() => compareRef.current?.close()}
          >
            Close
          </button>
        </div>
        <div
          className={
            compareLight
              ? 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3'
              : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-4'
          }
        >
          {(compareLight ? RECIPES : ART_DIRECTIONS).map((option) => (
            <button
              key={option.name}
              type="button"
              aria-pressed={
                'id' in option ? direction === option.id : matchingRecipe(lighting.mix) === option
              }
              className={`flex flex-col border border-edge-subtle bg-surface-raised text-left hover:border-edge-strong aria-pressed:border-accent-primary ${compareLight ? '' : 'first:sm:col-span-2 first:lg:row-span-2'}`}
              onClick={() => {
                if ('id' in option) setDirection(option.id);
                else if (compareLight) comparison.apply(option.mix);
                compareRef.current?.close();
              }}
            >
              <canvas className="block w-full" aria-hidden="true" />
              <span className="block px-2 py-1.5 text-xs">
                <strong>{option.name}</strong>{' '}
                <span className="text-content-muted">
                  {'why' in option ? option.why : option.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </dialog>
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
        {lighting.split && (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 border-l-2 border-edge-strong"
              style={{ left: divider + '%' }}
            />
            <span className="pointer-events-none absolute left-2 top-2 bg-surface-base px-2 py-1 font-mono text-xs text-content-primary">
              Original
            </span>
            <span className="pointer-events-none absolute right-2 top-2 bg-surface-base px-2 py-1 font-mono text-xs text-content-primary">
              Mix
            </span>
            <input
              aria-label="Lighting split position"
              type="range"
              min={0}
              max={100}
              value={divider}
              onChange={(e) => setDivider(e.currentTarget.valueAsNumber)}
              className="absolute inset-x-0 bottom-2 w-full cursor-ew-resize accent-accent-primary"
            />
          </>
        )}
      </div>
      <LightingLab
        compare={(apply) => setComparison({ apply })}
        value={lighting}
        onChange={setLighting}
        mood={(gym.theme ?? DEFAULT_GYM_THEME).lighting}
        direction={direction}
      />
    </div>
  );
}
