import { describe, expect, it } from 'vitest';
import {
  findGridPath,
  findMultiFloorRoute,
  METERS_PER_FLOOR_CLIMB,
  METERS_PER_TILE,
} from '@/lib/gym/pathfinding';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildWorkoutReplay, sampleReplayAt } from '@/lib/gym/replay';
import { getDefaultLevel } from '@/lib/gym/schema';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('A* gym pathfinding, multi-floor routing, and session replay', () => {
  it('routes around placed equipment obstacles on a single level', () => {
    const dublin = PRESET_GYMS.find((g) => g.id === 'preset-neon-iron-dublin')!;
    const gf = getDefaultLevel(dublin);
    const blocked = gf.stations.find((s) => s.id === 'rack-1')!;
    const path = findGridPath(gf, { x: 0, y: 1 }, { x: 2, y: 1 });

    expect(path.length).toBeGreaterThan(3);
    expect(path[0]).toEqual({ x: 0, y: 1 });
    expect(path[path.length - 1]).toEqual({ x: 2, y: 1 });
    expect(path.some((p) => p.x === blocked.x && p.y === blocked.y)).toBe(false);
  });

  it('routes across multiple floors via stairs/elevator connectors from B1 to L1 in Foundry London', () => {
    const foundry = PRESET_GYMS[0];
    const route = findMultiFloorRoute(
      foundry,
      { levelId: 'b1', x: 4, y: 5 }, // poolside deck on B1
      { levelId: 'l1', x: 6, y: 2 }, // in front of treadmill on L1
    );

    expect(route.transitions).toHaveLength(2);
    expect(route.transitions[0].fromLevelId).toBe('b1');
    expect(route.transitions[0].toLevelId).toBe('gf');
    expect(route.transitions[1].fromLevelId).toBe('gf');
    expect(route.transitions[1].toLevelId).toBe('l1');
    expect(['stairs', 'elevator']).toContain(route.transitions[0].connector.kind);

    expect(route.floorsClimbed).toBe(2);
    expect(route.totalHorizontalTiles).toBeGreaterThan(4);
    expect(route.estimatedMeters).toBe(
      Math.round(route.totalHorizontalTiles * METERS_PER_TILE + 2 * METERS_PER_FLOOR_CLIMB),
    );
    expect(route.legs[0].levelId).toBe('b1');
    expect(route.legs[route.legs.length - 1].levelId).toBe('l1');
  });

  it('avoids pool_water and void tiles when routing', () => {
    const foundry = PRESET_GYMS[0];
    const b1 = foundry.levels.find((l) => l.id === 'b1')!;
    const path = findGridPath(b1, { x: 0, y: 2 }, { x: 8, y: 2 });
    const waterCoords = new Set(
      b1.floors.filter((f) => f.kind === 'pool_water').map((f) => `${f.x},${f.y}`),
    );
    expect(path.length).toBeGreaterThan(8);
    expect(path.some((pt) => waterCoords.has(`${pt.x},${pt.y}`))).toBe(false);
  });

  it('builds a continuous multi-floor workout replay with transfer segments and levelId tracking', () => {
    const snapshot = buildDemoSnapshot();
    const foundry = PRESET_GYMS[0];
    // Upper Strength A hits Bench Press (GF), Seated Cable Row (L1), Overhead Press (GF), Lateral Raise (GF)
    const upperWorkout = snapshot.workouts.find((w) => w.title === 'Upper Strength A')!;

    const replay = buildWorkoutReplay({
      gym: foundry,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });

    expect(replay.steps.length).toBe(upperWorkout.exercises.length);
    expect(replay.floorsClimbed).toBeGreaterThanOrEqual(2);
    expect(replay.floorTransitions.length).toBeGreaterThanOrEqual(2);
    expect(replay.segments.some((seg) => seg.kind === 'transfer')).toBe(true);
    expect(replay.totalTilesWalked).toBeGreaterThan(0);
    expect(replay.estimatedMetersWalked).toBeGreaterThan(replay.floorsClimbed * METERS_PER_FLOOR_CLIMB);

    const startFrame = sampleReplayAt(replay, 0.02);
    const endFrame = sampleReplayAt(replay, 0.99);
    expect(startFrame?.levelId).toBeTruthy();
    expect(endFrame?.levelId).toBe(replay.steps[replay.steps.length - 1].levelId);
    expect(endFrame?.mode).toBe('train');
    expect(endFrame?.speechBubble).toBeTruthy();

    // Sampling mid-transfer segment returns mode 'transfer' and switches levels at midpoint.
    const transferSeg = replay.segments.find((s) => s.kind === 'transfer')!;
    const beforeMid = sampleReplayAt(replay, transferSeg.startT + (transferSeg.endT - transferSeg.startT) * 0.2);
    const afterMid = sampleReplayAt(replay, transferSeg.startT + (transferSeg.endT - transferSeg.startT) * 0.8);
    expect(beforeMid?.mode).toBe('transfer');
    expect(beforeMid?.levelId).toBe(transferSeg.levelId);
    expect(afterMid?.mode).toBe('transfer');
    expect(afterMid?.levelId).toBe(transferSeg.toLevelId);
  });

  it('connects all floors cleanly via stairs/elevator connectors across every multi-floor preset', () => {
    const multiFloorPresets = PRESET_GYMS.filter((g) => g.levels.length > 1);
    expect(multiFloorPresets).toHaveLength(5);

    for (const gym of multiFloorPresets) {
      const sorted = [...gym.levels].sort((a, b) => a.elevation - b.elevation);
      const lowest = sorted[0];
      const highest = sorted[sorted.length - 1];
      const startConn = lowest.connectors?.[0];
      const endConn = highest.connectors?.[0];
      expect(startConn).toBeDefined();
      expect(endConn).toBeDefined();

      const route = findMultiFloorRoute(
        gym,
        { levelId: lowest.id, x: startConn!.x, y: startConn!.y },
        { levelId: highest.id, x: endConn!.x, y: endConn!.y },
      );
      expect(route.transitions.length).toBeGreaterThanOrEqual(sorted.length - 1);
      expect(route.floorsClimbed).toBe(highest.elevation - lowest.elevation);
    }
  });
});
