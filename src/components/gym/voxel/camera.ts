export type YawMode = 'smooth' | 'snap90';

export interface VoxelCameraState {
  /** World focus in voxel units (1 tile = 16 voxels). */
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  /** Camera yaw in radians (PI/4 = classic isometric). */
  yaw: number;
  targetYaw: number;
  /** Vertical ground squash sin(elevation), 0.45..0.82 (0.52 = crisp isometric). */
  squash: number;
  targetSquash: number;
  /** Display zoom multiplier. */
  zoom: number;
  targetZoom: number;
  /** Vertical slice spacing multiplier (1.0 normal, >1 exploded voxel view). */
  sliceSpread: number;
}

export const TILE_VOXELS = 16;
const ISO_OFFSET = Math.PI * 0.25;
const QUARTER_TURN = Math.PI * 0.5;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export const PLOT_MARGIN_TILES = 4;

export function fitGymZoom(width: number, height: number, viewW: number, viewH: number) {
  const diagonal =
    TILE_VOXELS * Math.hypot(width + PLOT_MARGIN_TILES * 2, height + PLOT_MARGIN_TILES * 2);
  return Math.min(3, (viewW * 0.95) / diagonal, (viewH * 0.95) / (diagonal * 0.54 + 36));
}

export function createGymCamera(gridWidth: number, gridHeight: number): VoxelCameraState {
  const cx = (gridWidth * TILE_VOXELS) / 2;
  const cy = (gridHeight * TILE_VOXELS) / 2;
  return {
    x: cx,
    y: cy,
    targetX: cx,
    targetY: cy,
    yaw: ISO_OFFSET,
    targetYaw: ISO_OFFSET,
    squash: 0.54,
    targetSquash: 0.54,
    zoom: 1.75,
    targetZoom: 1.75,
    sliceSpread: 1.0,
  };
}

export function getEffectiveYaw(cam: VoxelCameraState, yawMode: YawMode): number {
  if (yawMode === 'snap90') {
    return Math.round((cam.yaw - ISO_OFFSET) / QUARTER_TURN) * QUARTER_TURN + ISO_OFFSET;
  }
  return cam.yaw;
}

export function snapCameraYaw90(cam: VoxelCameraState, direction: 1 | -1): void {
  const index = (cam.targetYaw - ISO_OFFSET) / QUARTER_TURN;
  const nextIndex = direction > 0 ? Math.floor(index + 0.05) + 1 : Math.ceil(index - 0.05) - 1;
  cam.targetYaw = nextIndex * QUARTER_TURN + ISO_OFFSET;
}

export function stepVoxelCamera(
  cam: VoxelCameraState,
  dt: number,
  gridWidth: number,
  gridHeight: number,
  autoRotate: boolean,
): boolean {
  const safeDt = clamp(dt, 0, 0.1);
  if (autoRotate) {
    cam.targetYaw += safeDt * 0.26;
  }

  const maxW = gridWidth * TILE_VOXELS;
  const maxH = gridHeight * TILE_VOXELS;
  cam.targetX = clamp(cam.targetX, 0, maxW);
  cam.targetY = clamp(cam.targetY, 0, maxH);
  cam.targetSquash = clamp(cam.targetSquash, 0.44, 0.8);
  cam.targetZoom = clamp(cam.targetZoom, 0.5, 4.2);

  const alpha = 1 - Math.exp(-safeDt * 12);
  cam.x += (cam.targetX - cam.x) * alpha;
  cam.y += (cam.targetY - cam.y) * alpha;
  cam.yaw += (cam.targetYaw - cam.yaw) * alpha;
  cam.squash += (cam.targetSquash - cam.squash) * alpha;
  cam.zoom += (cam.targetZoom - cam.zoom) * alpha;

  const moving =
    autoRotate ||
    Math.abs(cam.targetX - cam.x) > 0.02 ||
    Math.abs(cam.targetY - cam.y) > 0.02 ||
    Math.abs(cam.targetYaw - cam.yaw) > 0.0005 ||
    Math.abs(cam.targetSquash - cam.squash) > 0.0005 ||
    Math.abs(cam.targetZoom - cam.zoom) > 0.002;

  if (!moving) {
    cam.x = cam.targetX;
    cam.y = cam.targetY;
    cam.yaw = cam.targetYaw;
    cam.squash = cam.targetSquash;
    cam.zoom = cam.targetZoom;
  }
  return moving;
}

export function worldToScreen(
  wx: number,
  wy: number,
  wz: number,
  cam: VoxelCameraState,
  viewW: number,
  viewH: number,
  yawOverride?: number,
): { sx: number; sy: number; depth: number } {
  const yaw = yawOverride ?? cam.yaw;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const sinPhi = cam.squash;
  const cosPhi = Math.sqrt(Math.max(0.04, 1 - sinPhi * sinPhi));

  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const u = dx * cos - dy * sin;
  const d = dx * sin + dy * cos; // +d is closer to the camera
  const zLift = wz * cam.sliceSpread;

  const sx = viewW * 0.5 + u * cam.zoom;
  const sy = viewH * 0.51 + (d * sinPhi - zLift * cosPhi) * cam.zoom;
  return { sx, sy, depth: d };
}

export function screenToWorldGround(
  sx: number,
  sy: number,
  cam: VoxelCameraState,
  viewW: number,
  viewH: number,
  yawOverride?: number,
): { wx: number; wy: number } {
  const yaw = yawOverride ?? cam.yaw;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const u = (sx - viewW * 0.5) / cam.zoom;
  const d = (sy - viewH * 0.51) / (cam.zoom * cam.squash);
  return {
    wx: cam.x + u * cos + d * sin,
    wy: cam.y - u * sin + d * cos,
  };
}

export function panVoxelCamera(
  cam: VoxelCameraState,
  dxScreen: number,
  dyScreen: number,
  yawOverride?: number,
): void {
  const yaw = yawOverride ?? cam.yaw;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const du = -dxScreen / cam.zoom;
  const dd = -dyScreen / (cam.zoom * cam.squash);
  cam.targetX += du * cos + dd * sin;
  cam.targetY += -du * sin + dd * cos;
}
