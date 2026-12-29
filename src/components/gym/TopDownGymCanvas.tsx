'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Badge, Button } from '@rtkelly-labs/design-system';
import { Contrast, Layers, Maximize2, Minus, Plus } from 'lucide-react';
import type { GymHevyProjection, HeatmapMetric } from '@/lib/gym/mapper';
import type { WorkoutReplay } from '@/lib/gym/replay';
import { getLevelById, type GymSpec } from '@/lib/gym/schema';
import {
  computeAllFloorsLayout,
  computeSingleLevelTransform,
  hitTestAllFloorsPanel,
  renderTopDownGym,
  screenToAllFloorsTile,
  screenToGridTile,
  type DesirePathFlowRibbon,
  type MuscleTerritoryOverlay,
  type StationCongestionOverlay,
  type SupersetArc,
  type TopDownTheme,
  type TracingUnderlayConfig,
} from './topdown/renderer';

export interface TopDownGymCanvasProps {
  gym: GymSpec;
  levelId?: string;
  theme?: TopDownTheme;
  onThemeChange?: (theme: TopDownTheme) => void;
  allFloors?: boolean;
  onAllFloorsChange?: (allFloors: boolean) => void;
  greyscale?: boolean;
  onGreyscaleChange?: (greyscale: boolean) => void;
  projection?: GymHevyProjection | null;
  heatmapMetric?: HeatmapMetric;
  showHeatmap?: boolean;
  replay?: WorkoutReplay | null;
  replayProgress?: number;
  selectedStationId?: string | null;
  onSelectStation?: (stationId: string | null, levelId?: string) => void;
  onSelectLevel?: (levelId: string) => void;
  onHoverTile?: (tile: { x: number; y: number; levelId: string } | null) => void;
  onTileClick?: (tile: { x: number; y: number; levelId: string }) => void;
  routinePathStationIds?: readonly string[];
  supersetArcs?: readonly SupersetArc[];
  congestion?: StationCongestionOverlay | null;
  flowRibbons?: readonly DesirePathFlowRibbon[];
  muscleTerritories?: MuscleTerritoryOverlay | null;
  showMuscleTerritories?: boolean;
  underlay?: TracingUnderlayConfig | null;
  reducedMotion?: boolean;
  showToolbar?: boolean;
  className?: string;
}

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 3.5;

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

export const TopDownGymCanvas = forwardRef<HTMLCanvasElement, TopDownGymCanvasProps>(
  function TopDownGymCanvas(
    {
      gym,
      levelId,
      theme: controlledTheme,
      onThemeChange,
      allFloors: controlledAllFloors,
      onAllFloorsChange,
      greyscale: controlledGreyscale,
      onGreyscaleChange,
      projection = null,
      heatmapMetric = 'tonnage',
      showHeatmap = true,
      replay = null,
      replayProgress,
      selectedStationId = null,
      onSelectStation,
      onSelectLevel,
      onHoverTile,
      onTileClick,
      routinePathStationIds,
      supersetArcs,
      congestion = null,
      flowRibbons,
      muscleTerritories = null,
      showMuscleTerritories = false,
      underlay = null,
      reducedMotion: reducedMotionProp,
      showToolbar = true,
      className,
    },
    forwardedRef,
  ) {
    const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    useImperativeHandle(forwardedRef, () => internalCanvasRef.current as HTMLCanvasElement, []);

    const [internalTheme, setInternalTheme] = useState<TopDownTheme>('print');
    const [internalAllFloors, setInternalAllFloors] = useState<boolean>(false);
    const [internalGreyscale, setInternalGreyscale] = useState<boolean>(false);
    const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);
    const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
      width: 900,
      height: 560,
    });
    const [viewState, setViewState] = useState<{ zoom: number; panX: number; panY: number }>({
      zoom: 1,
      panX: 0,
      panY: 0,
    });
    const [hoveredTile, setHoveredTile] = useState<{
      x: number;
      y: number;
      levelId: string;
    } | null>(null);

    const dragRef = useRef<{
      active: boolean;
      moved: boolean;
      lastX: number;
      lastY: number;
    }>({ active: false, moved: false, lastX: 0, lastY: 0 });

    const activeLevel = useMemo(() => getLevelById(gym, levelId), [gym, levelId]);
    const activeTheme = controlledTheme ?? internalTheme;
    const isAllFloors = gym.levels.length > 1 ? (controlledAllFloors ?? internalAllFloors) : false;
    const isGreyscale = controlledGreyscale ?? internalGreyscale;
    const effectiveReducedMotion = reducedMotionProp ?? prefersReducedMotion;

    const handleSetTheme = (next: TopDownTheme) => {
      if (controlledTheme === undefined) setInternalTheme(next);
      onThemeChange?.(next);
    };

    const handleToggleAllFloors = () => {
      const next = !isAllFloors;
      if (controlledAllFloors === undefined) setInternalAllFloors(next);
      onAllFloorsChange?.(next);
    };

    const handleToggleGreyscale = () => {
      const next = !isGreyscale;
      if (controlledGreyscale === undefined) setInternalGreyscale(next);
      onGreyscaleChange?.(next);
    };

    const handleResetView = useCallback(() => {
      setViewState({ zoom: 1, panX: 0, panY: 0 });
    }, []);

    const handleStepZoom = useCallback((delta: number) => {
      setViewState((prev) => ({
        ...prev,
        zoom: clampZoom(prev.zoom + delta),
      }));
    }, []);

    useEffect(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = () => setPrefersReducedMotion(mq.matches);
      onChange();
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
      const el = containerRef.current;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect) return;
        const w = Math.max(320, Math.floor(rect.width));
        const h = Math.max(320, Math.min(680, Math.floor(w * 0.62)));
        setCanvasSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      });
      observer.observe(el);
      return () => observer.disconnect();
    }, []);

    // Native non-passive wheel listener so zoom does not scroll the outer page
    useEffect(() => {
      const canvas = internalCanvasRef.current;
      if (!canvas) return;
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.12 : 0.89;
        setViewState((prev) => ({
          ...prev,
          zoom: clampZoom(prev.zoom * factor),
        }));
      };
      canvas.addEventListener('wheel', onWheel, { passive: false });
      return () => canvas.removeEventListener('wheel', onWheel);
    }, []);

    // Determine whether continuous animation frames are actually needed
    const needsAnimation = useMemo(() => {
      if (effectiveReducedMotion) return false;
      const hasPool = isAllFloors
        ? gym.levels.some((lvl) => lvl.floors.some((f) => f.kind === 'pool_water'))
        : activeLevel.floors.some((f) => f.kind === 'pool_water');
      const hasReplay = Boolean(replay && replay.segments.length > 0);
      const hasPeakCongestion = Boolean(
        congestion && Object.values(congestion).some((c) => c.band === 'peak'),
      );
      return hasPool || hasReplay || hasPeakCongestion;
    }, [activeLevel.floors, congestion, effectiveReducedMotion, gym.levels, isAllFloors, replay]);

    const renderFrame = useCallback(
      (timeSec: number) => {
        const canvas = internalCanvasRef.current;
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

        ctx.save();
        ctx.scale(dpr, dpr);
        renderTopDownGym(ctx, canvasSize.width, canvasSize.height, {
          gym,
          levelId: activeLevel.id,
          allFloors: isAllFloors,
          theme: activeTheme,
          greyscale: isGreyscale,
          projection,
          heatmapMetric,
          showHeatmap,
          replay,
          replayProgress,
          selectedStationId,
          hoveredTile,
          routinePathStationIds,
          supersetArcs,
          congestion,
          flowRibbons,
          muscleTerritories,
          showMuscleTerritories,
          underlay,
          zoom: viewState.zoom,
          panX: viewState.panX,
          panY: viewState.panY,
          timeSec,
          reducedMotion: effectiveReducedMotion,
        });
        ctx.restore();
      },
      [
        activeLevel.id,
        activeTheme,
        canvasSize.height,
        canvasSize.width,
        congestion,
        effectiveReducedMotion,
        flowRibbons,
        gym,
        heatmapMetric,
        hoveredTile,
        isAllFloors,
        isGreyscale,
        muscleTerritories,
        projection,
        replay,
        replayProgress,
        routinePathStationIds,
        selectedStationId,
        showHeatmap,
        showMuscleTerritories,
        supersetArcs,
        underlay,
        viewState.panX,
        viewState.panY,
        viewState.zoom,
      ],
    );

    useEffect(() => {
      if (!needsAnimation) {
        renderFrame(0);
        return;
      }
      let frameId = 0;
      const tick = (now: number) => {
        renderFrame(now * 0.001);
        frameId = window.requestAnimationFrame(tick);
      };
      frameId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(frameId);
    }, [needsAnimation, renderFrame]);

    const resolvePointerHit = useCallback(
      (clientX: number, clientY: number) => {
        const canvas = internalCanvasRef.current;
        if (!canvas) return { tile: null, panelLevelId: null as string | null };
        const rect = canvas.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;

        if (isAllFloors) {
          const layout = computeAllFloorsLayout({
            width: canvasSize.width,
            height: canvasSize.height,
            levels: gym.levels,
            zoom: viewState.zoom,
            panX: viewState.panX,
            panY: viewState.panY,
          });
          const tile = screenToAllFloorsTile(sx, sy, layout);
          const panel = hitTestAllFloorsPanel(sx, sy, layout);
          return { tile, panelLevelId: panel?.levelId ?? null };
        }

        const hasSiteApron =
          activeLevel.elevation === 0 && (gym.theme?.surroundings ?? 'retail_carpark') !== 'minimal';
        const transform = computeSingleLevelTransform({
          width: canvasSize.width,
          height: canvasSize.height,
          gridWidth: activeLevel.grid.width,
          gridHeight: activeLevel.grid.height,
          levelId: activeLevel.id,
          hasSiteApron,
          zoom: viewState.zoom,
          panX: viewState.panX,
          panY: viewState.panY,
        });
        const tile = screenToGridTile(sx, sy, transform);
        return { tile, panelLevelId: activeLevel.id };
      },
      [
        activeLevel.elevation,
        activeLevel.grid.height,
        activeLevel.grid.width,
        activeLevel.id,
        canvasSize.height,
        canvasSize.width,
        gym.levels,
        gym.theme?.surroundings,
        isAllFloors,
        viewState.panX,
        viewState.panY,
        viewState.zoom,
      ],
    );

    const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
      dragRef.current = {
        active: true,
        moved: false,
        lastX: event.clientX,
        lastY: event.clientY,
      };
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      if (drag.active) {
        const dx = event.clientX - drag.lastX;
        const dy = event.clientY - drag.lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
          drag.moved = true;
          drag.lastX = event.clientX;
          drag.lastY = event.clientY;
          setViewState((prev) => ({
            ...prev,
            panX: prev.panX + dx,
            panY: prev.panY + dy,
          }));
          return;
        }
      }

      const { tile } = resolvePointerHit(event.clientX, event.clientY);
      setHoveredTile((prev) => {
        if (prev?.x === tile?.x && prev?.y === tile?.y && prev?.levelId === tile?.levelId) {
          return prev;
        }
        return tile;
      });
      onHoverTile?.(tile);
    };

    const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
      const wasMoved = dragRef.current.moved;
      dragRef.current.active = false;
      if (wasMoved) return;

      const { tile, panelLevelId } = resolvePointerHit(event.clientX, event.clientY);

      if (isAllFloors && panelLevelId) {
        onSelectLevel?.(panelLevelId);
      }

      if (!tile) {
        if (!isAllFloors) {
          onSelectStation?.(null, activeLevel.id);
        }
        return;
      }

      onTileClick?.(tile);
      const targetLevel = getLevelById(gym, tile.levelId);
      const hitStation = targetLevel.stations.find((s) => s.x === tile.x && s.y === tile.y);
      onSelectStation?.(hitStation?.id ?? null, targetLevel.id);
    };

    const hoveredStation = useMemo(() => {
      if (!hoveredTile) return null;
      const lvl = getLevelById(gym, hoveredTile.levelId);
      return lvl.stations.find((s) => s.x === hoveredTile.x && s.y === hoveredTile.y) ?? null;
    }, [gym, hoveredTile]);

    const hoveredStats =
      hoveredStation && projection ? projection.byStationId[hoveredStation.id] : undefined;

    return (
      <div className={`flex flex-col border-2 border-edge-strong bg-surface-base ${className ?? ''}`}>
        {showToolbar && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-edge-strong bg-surface-raised px-3 py-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <Badge accent="primary">
                {isAllFloors
                  ? `ALL FLOORS · ${gym.levels.length} LEVELS`
                  : `${activeLevel.code} · ${activeLevel.name}`}
              </Badge>
              <span className="text-content-muted">
                {activeLevel.grid.width}×{activeLevel.grid.height} · Scroll zoom · Drag pan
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
              <div role="group" aria-label="Architectural plan theme" className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={activeTheme === 'print' ? 'primary' : 'secondary'}
                  aria-pressed={activeTheme === 'print'}
                  onClick={() => handleSetTheme('print')}
                >
                  Print
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activeTheme === 'blueprint' ? 'primary' : 'secondary'}
                  aria-pressed={activeTheme === 'blueprint'}
                  onClick={() => handleSetTheme('blueprint')}
                >
                  Blueprint
                </Button>
              </div>

              <Button
                type="button"
                size="sm"
                variant={isGreyscale ? 'primary' : 'secondary'}
                aria-pressed={isGreyscale}
                onClick={handleToggleGreyscale}
              >
                <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Greyscale</span>
              </Button>

              {gym.levels.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant={isAllFloors ? 'primary' : 'secondary'}
                  aria-pressed={isAllFloors}
                  onClick={handleToggleAllFloors}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>All Floors</span>
                </Button>
              )}

              <div role="group" aria-label="Zoom controls" className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label="Zoom out"
                  onClick={() => handleStepZoom(-0.22)}
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label="Fit floor plan to viewport"
                  onClick={handleResetView}
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Fit</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label="Zoom in"
                  onClick={() => handleStepZoom(0.22)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>
        )}

        <div ref={containerRef} className="relative w-full overflow-hidden">
          <canvas
            ref={internalCanvasRef}
            style={{ width: canvasSize.width, height: canvasSize.height }}
            className="block cursor-crosshair touch-none select-none"
            aria-label={`Top-down architectural gym floor plan for ${gym.name} (${isAllFloors ? 'all levels' : activeLevel.code})`}
            onDoubleClick={handleResetView}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              dragRef.current.active = false;
              setHoveredTile(null);
              onHoverTile?.(null);
            }}
          />
        </div>
      </div>
    );
  },
);
