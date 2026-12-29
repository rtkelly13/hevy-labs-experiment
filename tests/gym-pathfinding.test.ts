import { describe, expect, it } from 'vitest';
import { findGridPath } from '@/lib/gym/pathfinding';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildWorkoutReplay, sampleReplayAt } from '@/lib/gym/replay';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('A* gym pathfinding and session replay', () => {
  it('routes around placed equipment obstacles', () => {
    const gym = PRESET_GYMS[0];
    const blocked = gym.stations.find((s) => s.id === 'rack-1')!;
    const path = findGridPath(gym, { x: 0, y: 1 }, { x: 2, y: 1 });

    expect(path.length).toBeGreaterThan(3);
    expect(path[0]).toEqual({ x: 0, y: 1 });
    expect(path[path.length - 1]).toEqual({ x: 2, y: 1 });
    expect(path.some((p) => p.x === blocked.x && p.y === blocked.y)).toBe(false);
  });

  it('builds a continuous multi-station workout replay with walking and training frames', () => {
    const snapshot = buildDemoSnapshot();
    const gym = PRESET_GYMS[0];
    const workout = snapshot.workouts[0];

    const replay = buildWorkoutReplay({
      gym,
      workout,
      templates: snapshot.exerciseTemplates,
    });

    expect(replay.steps.length).toBeGreaterThanOrEqual(3);
    expect(replay.totalTilesWalked).toBeGreaterThan(0);
    expect(replay.estimatedMetersWalked).toBeGreaterThan(0);

    const startFrame = sampleReplayAt(replay, 0.02);
    const endFrame = sampleReplayAt(replay, 0.99);
    expect(startFrame).not.toBeNull();
    expect(endFrame?.mode).toBe('train');
    expect(endFrame?.speechBubble).toBeTruthy();
  });
});
