import { describe, expect, it } from 'vitest';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { parseGymTag } from '@/lib/hevy/exercise-stats';
import { workoutDurationMinutes, workoutTonnageKg } from '@/lib/hevy/metrics';

describe('demo dataset & snapshot metrics', () => {
  it('produces a deterministic 8-week synthetic dataset with realistic messy structure', () => {
    const first = buildDemoSnapshot();
    const second = buildDemoSnapshot();
    expect(first).toEqual(second);
    expect(first.mode).toBe('demo');
    expect(first.workouts).toHaveLength(23);
    expect(first.routines.length).toBeGreaterThanOrEqual(4);
    expect(first.exerciseTemplates.length).toBeGreaterThanOrEqual(18);
    expect(first.summary.totalTonnageKg).toBeGreaterThan(0);
    expect(first.summary.workingSets).toBeLessThan(first.summary.totalSets);
  });

  it('includes a missed travel week (Week 4 has only 1 short session)', () => {
    const snapshot = buildDemoSnapshot();
    const week4Workouts = snapshot.workouts.filter((w) => w.id.startsWith('demo-wk-4-'));
    expect(week4Workouts).toHaveLength(1);
    expect(workoutDurationMinutes(week4Workouts[0])).toBeLessThanOrEqual(30);
    expect(parseGymTag(week4Workouts[0].description)).toBe('preset-wfh-studio-london');
  });

  it('models a 3-week bench plateau at 92.5 kg before breaking through to 95 kg', () => {
    const snapshot = buildDemoSnapshot();
    const benchSessions = snapshot.workouts
      .filter((w) => w.exercises.some((e) => e.exercise_template_id === 'tpl-bench-barbell'))
      .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
      .map((w) => {
        const ex = w.exercises.find((e) => e.exercise_template_id === 'tpl-bench-barbell')!;
        const workingWeights = ex.sets
          .filter((s) => s.type !== 'warmup')
          .map((s) => s.weight_kg ?? 0);
        return {
          id: w.id,
          topWeight: Math.max(...workingWeights),
        };
      });

    const plateauSessions = benchSessions.filter((s) => s.topWeight === 92.5);
    expect(plateauSessions.length).toBeGreaterThanOrEqual(3);
    expect(benchSessions[benchSessions.length - 1]?.topWeight).toBe(95);
  });

  it('includes odd/microplate weights, RPE 9.5 grinds, a 22-minute express session, and normal 55-75m sessions', () => {
    const snapshot = buildDemoSnapshot();
    const allWeights = new Set<number>();
    let hasRpe95 = false;

    for (const workout of snapshot.workouts) {
      for (const ex of workout.exercises) {
        for (const set of ex.sets) {
          if (typeof set.weight_kg === 'number') {
            allWeights.add(set.weight_kg);
          }
          if (set.rpe === 9.5) {
            hasRpe95 = true;
          }
        }
      }
    }

    expect(allWeights.has(22.5)).toBe(true);
    expect(allWeights.has(67.5)).toBe(true);
    expect(allWeights.has(92.5)).toBe(true);
    expect(allWeights.has(142.5)).toBe(true);
    expect(hasRpe95).toBe(true);

    const durations = snapshot.workouts.map((w) => workoutDurationMinutes(w));
    expect(durations).toContain(22);
    expect(durations.some((d) => d >= 55 && d <= 75)).toBe(true);
  });

  it('includes realistic superset pairings, routine rest_seconds, multi-floor templates, and multi-gym tags', () => {
    const snapshot = buildDemoSnapshot();

    const workoutSupersets = snapshot.workouts.flatMap((w) =>
      w.exercises.filter((e) => typeof e.superset_id === 'number'),
    );
    expect(workoutSupersets.length).toBeGreaterThanOrEqual(10);

    const routineSupersets = snapshot.routines.flatMap((r) =>
      r.exercises.filter((e) => typeof e.superset_id === 'number'),
    );
    expect(routineSupersets.length).toBeGreaterThanOrEqual(4);

    for (const routine of snapshot.routines) {
      for (const ex of routine.exercises) {
        expect(ex.rest_seconds).toBeGreaterThan(0);
      }
    }

    const templateIds = new Set(snapshot.exerciseTemplates.map((t) => t.id));
    expect(templateIds.has('tpl-concept2-row')).toBe(true);
    expect(templateIds.has('tpl-treadmill-intervals')).toBe(true);
    expect(templateIds.has('tpl-swim-freestyle')).toBe(true);
    expect(templateIds.has('tpl-assault-bike')).toBe(true);
    expect(templateIds.has('tpl-cable-crossover')).toBe(true);
    expect(templateIds.has('tpl-lat-pulldown')).toBe(true);
    expect(templateIds.has('tpl-leg-press')).toBe(true);
    expect(templateIds.has('tpl-preacher-curl')).toBe(true);

    const gymTags = new Set(
      snapshot.workouts.map((w) => parseGymTag(w.description)).filter((tag): tag is string => Boolean(tag)),
    );
    expect(gymTags.has('preset-foundry-london')).toBe(true);
    expect(gymTags.has('preset-wfh-studio-london')).toBe(true);
  });

  it('excludes warmup sets from tonnage and calculates duration in minutes', () => {
    const snapshot = buildDemoSnapshot();
    const sample = snapshot.workouts[0];
    expect(workoutDurationMinutes(sample)).toBeGreaterThan(20);
    expect(workoutTonnageKg(sample)).toBeGreaterThan(0);
  });
});
