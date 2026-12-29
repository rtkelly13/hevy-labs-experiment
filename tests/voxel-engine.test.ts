import { describe, expect, it } from 'vitest';
import {
  createGymCamera,
  screenToWorldGround,
  snapCameraYaw90,
  worldToScreen,
} from '@/components/gym/voxel/camera';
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
