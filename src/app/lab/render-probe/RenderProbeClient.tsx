'use client';

import { useEffect, useRef, useState } from 'react';
import { renderTopDownGym } from '@/components/gym/topdown/renderer';
import { createGymCamera, fitGymZoom, TILE_VOXELS } from '@/components/gym/voxel/camera';
import { GymVoxelRenderer } from '@/components/gym/voxel/renderer';
import {
  buildDeterministicProbeState,
  parseRenderProbeConfig,
  type RenderProbeConfig,
} from '@/lib/gym/renderProbe';
import { toGymScene } from '@/lib/gym/schema';

export interface PixelPeepHandle {
  ready: boolean;
  stateHash: string;
  config: RenderProbeConfig;
  width: number;
  height: number;
  dpr: number;
  renderQuery: (queryString: string) => { stateHash: string; width: number; height: number; dpr: number };
  toPngDataUrl: () => string;
}

declare global {
  interface Window {
    __PIXEL_PEEP__?: PixelPeepHandle;
  }
}

function paintProbeCanvas(
  canvas: HTMLCanvasElement,
  voxelRendererRef: { current: GymVoxelRenderer | null },
  params: URLSearchParams,
): { stateHash: string; width: number; height: number; dpr: number } {
  const config = parseRenderProbeConfig(params);
  const probe = buildDeterministicProbeState(config);
  const { width, height, dpr } = config;

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { stateHash: probe.stateHash, width, height, dpr };

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  if (config.view === 'plan') {
    const overlaySet = new Set(config.overlays);
    renderTopDownGym(ctx, width, height, {
      gym: probe.gym,
      levelId: probe.level.id,
      allFloors: config.allFloors,
      theme: config.planTheme,
      greyscale: overlaySet.has('greyscale'),
      projection: probe.projection,
      heatmapMetric: config.heatmapMetric,
      showHeatmap: config.heatmapMetric !== 'off',
      replay: probe.replay,
      replayProgress: config.replayProgress,
      selectedStationId: config.selectedStationId,
      hoveredTile: null,
      routinePathStationIds: [],
      supersetArcs: probe.supersetArcs,
      congestion: probe.congestionOverlay,
      flowRibbons: probe.desirePathRibbons,
      muscleTerritories: probe.muscleTerritories,
      showMuscleTerritories: overlaySet.has('muscle'),
      underlay: null,
      zoom: config.zoom,
      panX: probe.resolvedPan.panX,
      panY: probe.resolvedPan.panY,
      timeSec: config.timeSec,
      reducedMotion: true,
    });
  } else {
    if (!voxelRendererRef.current) {
      voxelRendererRef.current = new GymVoxelRenderer();
    }
    const scene = toGymScene(probe.gym, probe.level.id);
    const cam = createGymCamera(scene.grid.width, scene.grid.height);
    const baseZoom = fitGymZoom(scene.grid.width, scene.grid.height, width, height);
    cam.zoom = baseZoom * config.zoom;
    cam.targetZoom = cam.zoom;
    cam.yaw = (config.yawDeg * Math.PI) / 180;
    cam.targetYaw = cam.yaw;
    if (probe.focusTile) {
      cam.x = probe.focusTile.x * TILE_VOXELS;
      cam.y = probe.focusTile.y * TILE_VOXELS;
      cam.targetX = cam.x;
      cam.targetY = cam.y;
    }

    voxelRendererRef.current.render({
      ctx,
      direction: config.cutawayDirection,
      effects: probe.lightingMix,
      viewW: width,
      viewH: height,
      gym: scene,
      projection: probe.projection,
      heatmapMetric: config.heatmapMetric,
      cam,
      yawMode: 'smooth',
      selectedStationId: config.selectedStationId,
      hoveredTile: null,
      ghostStation: null,
      avatarState: null,
      playerAppearance: probe.playerAppearance,
      plumbobMood: probe.simsStatus.plumbobMood,
      ambientNpcs: probe.ambientNpcs,
      highlightPath: [],
      livePulseEnabled: false,
      timeMs: Math.round(config.timeSec * 1000),
    });
  }

  ctx.restore();

  window.__PIXEL_PEEP__ = {
    ready: true,
    stateHash: probe.stateHash,
    config,
    width,
    height,
    dpr,
    renderQuery: (qs: string) => paintProbeCanvas(canvas, voxelRendererRef, new URLSearchParams(qs)),
    toPngDataUrl: () => canvas.toDataURL('image/png'),
  };

  return { stateHash: probe.stateHash, width, height, dpr };
}

export function RenderProbeClient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const voxelRendererRef = useRef<GymVoxelRenderer | null>(null);
  const [stateHash, setStateHash] = useState<string>('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const res = paintProbeCanvas(canvas, voxelRendererRef, new URLSearchParams(window.location.search));
    setStateHash(res.stateHash);
  }, []);

  return (
    <main
      className="min-h-screen w-full overflow-hidden bg-surface-base text-content-primary"
      data-probe-ready={stateHash ? 'true' : 'false'}
      data-state-hash={stateHash}
    >
      <canvas ref={canvasRef} id="pixel-peep-canvas" className="block" />
    </main>
  );
}
