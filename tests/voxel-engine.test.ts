import { describe, expect, it } from 'vitest';
import {
  createGymCamera,
  fitGymZoom,
  PLOT_MARGIN_TILES,
  TILE_VOXELS,
  screenToWorldGround,
  snapCameraYaw90,
  worldToScreen,
} from '@/components/gym/voxel/camera';
import { buildExteriorProps } from '@/components/gym/voxel/exteriorModels';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { SURROUNDING_STYLE_CATALOG } from '@/lib/gym/catalog';
import { VoxelGrid } from '@/components/gym/voxel/voxelGrid';

describe('voxel-stack camera and grid primitives', () => {
  it('round-trips worldToScreen and screenToWorldGround across arbitrary 360° yaw angles', () => {
    const cam = createGymCamera(12, 10);
    const angles = [0, Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.35, Math.PI * 1.9];

    for (const yaw of angles) {
      cam.yaw = yaw;
      const wx = 84;
      const wy = 112;
      const projected = worldToScreen(wx, wy, 0, cam, 800, 520, yaw);
      const back = screenToWorldGround(projected.sx, projected.sy, cam, 800, 520, yaw);
      expect(back.wx).toBeCloseTo(wx, 4);
      expect(back.wy).toBeCloseTo(wy, 4);
    }
  });

  it('snaps camera yaw in clean 90-degree increments', () => {
    const cam = createGymCamera(10, 10);
    const start = cam.targetYaw;
    snapCameraYaw90(cam, 1);
    expect(cam.targetYaw - start).toBeCloseTo(Math.PI * 0.5, 5);
    snapCameraYaw90(cam, -1);
    expect(cam.targetYaw).toBeCloseTo(start, 5);
  });

  it('carves boxes, cylinders, and Olympic plate discs safely within grid bounds', () => {
    const grid = new VoxelGrid(16, 16, 20);
    grid.box(2, 2, 0, 5, 5, 3, 9);
    grid.plateDiscX(1, 8, 10, 2.5, 13);
    grid.cylinder(10, 10, 2.2, 0, 6, 21);

    expect(grid.get(3, 3, 2)).toBe(9);
    expect(grid.get(1, 8, 10)).toBe(13);
    expect(grid.get(10, 10, 4)).toBe(21);
    // Out-of-bounds queries return air (0) safely
    expect(grid.get(-1, 0, 0)).toBe(0);
    expect(grid.get(99, 99, 99)).toBe(0);
  });
});

describe('gym diorama composition', () => {
  it('keeps every plot corner inside the initial frame throughout an orbit', () => {
    for (const gym of PRESET_GYMS) {
      for (const level of gym.levels) {
        const { width, height } = level.grid;
        for (const viewW of [320, 720, 1080]) {
          const viewH = 460;
          const cam = createGymCamera(width, height);
          cam.zoom = fitGymZoom(width, height, viewW, viewH);
          for (let step = 0; step < 16; step++) {
            for (const x of [-PLOT_MARGIN_TILES, width + PLOT_MARGIN_TILES]) {
              for (const y of [-PLOT_MARGIN_TILES, height + PLOT_MARGIN_TILES]) {
                const { sx, sy } = worldToScreen(
                  x * TILE_VOXELS,
                  y * TILE_VOXELS,
                  -16,
                  cam,
                  viewW,
                  viewH,
                  (step * Math.PI) / 8,
                );
                expect(sx).toBeGreaterThanOrEqual(0);
                expect(sx).toBeLessThanOrEqual(viewW);
                expect(sy).toBeGreaterThanOrEqual(0);
                expect(sy).toBeLessThanOrEqual(viewH);
              }
            }
          }
        }
      }
    }
  });

  it('keeps exterior props on the margin without occupying editable floor tiles', () => {
    for (const gym of PRESET_GYMS) {
      for (const level of gym.levels) {
        const { width, height } = level.grid;
        for (const { id } of SURROUNDING_STYLE_CATALOG) {
          const props = buildExteriorProps(level, id);
          if (id === 'minimal') {
            expect(props).toEqual([]);
            continue;
          }
          expect(props.filter((p) => p.kind === 'entrance')).toHaveLength(1);
          expect(props.some((p) => p.castsLightPool)).toBe(true);
          for (const { tx, ty } of props) {
            const x = tx + 0.5,
              y = ty + 0.5;
            expect(x < 0 || y < 0 || x >= width || y >= height).toBe(true);
            expect(Math.max(-x, -y, x - width, y - height)).toBeLessThan(PLOT_MARGIN_TILES);
          }
        }
      }
    }
  });
});
