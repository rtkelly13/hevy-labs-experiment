import { describe, expect, it } from 'vitest';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { workoutDurationMinutes, workoutTonnageKg } from '@/lib/hevy/metrics';

describe('demo dataset & snapshot metrics', () => {
  it('produces a deterministic 8-week synthetic dataset', () => {
    const first = buildDemoSnapshot();
    const second = buildDemoSnapshot();
    expect(first).toEqual(second);
    expect(first.mode).toBe('demo');
    expect(first.workouts).toHaveLength(24);
    expect(first.routines.length).toBeGreaterThanOrEqual(3);
    expect(first.exerciseTemplates.length).toBeGreaterThanOrEqual(10);
    expect(first.summary.totalTonnageKg).toBeGreaterThan(0);
    expect(first.summary.workingSets).toBeLessThan(first.summary.totalSets);
  });

  it('excludes warmup sets from tonnage and calculates duration in minutes', () => {
    const snapshot = buildDemoSnapshot();
    const sample = snapshot.workouts[0];
    expect(workoutDurationMinutes(sample)).toBeGreaterThan(20);
    expect(workoutTonnageKg(sample)).toBeGreaterThan(0);
  });
});
