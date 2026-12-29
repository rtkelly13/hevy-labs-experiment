import { describe, expect, it } from 'vitest';
import { PRESET_GYMS } from '@/lib/gym/presets';
import {
  buildRoutineFromStationPath,
  optimizeRoutineOrderForGym,
} from '@/lib/gym/routineOptimizer';
import {
  auditSupersets,
  computeSeriesSpatialSummary,
  computeWorkoutSpatialMetrics,
} from '@/lib/gym/spatialMetrics';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Multi-floor spatial metrics, superset risk audit & routine optimizer', () => {
  const snapshot = buildDemoSnapshot();
  const foundry = PRESET_GYMS[0];
  const wfhStudio = PRESET_GYMS.find((g) => g.id === 'preset-wfh-studio-london')!;

  it('detects cross-floor superset risks in Foundry London and tight supersets in WFH Studio', () => {
    // Upper Strength A has superset_id: 1 (Bench Press on GF + Seated Cable Row on L1)
    const upperWorkout = snapshot.workouts.find((w) => w.title === 'Upper Strength A')!;
    const upperAudit = auditSupersets({
      gym: foundry,
      exercises: upperWorkout.exercises,
      templates: snapshot.exerciseTemplates,
    });

    expect(upperAudit.hasRisk).toBe(true);
    expect(upperAudit.crossFloorRiskCount).toBeGreaterThanOrEqual(2);
    const benchCablePair = upperAudit.pairs.find(
      (p) => p.fromExerciseTitle.includes('Bench') && p.toExerciseTitle.includes('Cable Row'),
    );
    expect(benchCablePair).toBeDefined();
    expect(benchCablePair!.crossFloor).toBe(true);
    expect(benchCablePair!.risk).toBe('cross_floor_risk');
    expect(benchCablePair!.fromLevelCode).toBe('GF');
    expect(benchCablePair!.toLevelCode).toBe('L1');

    // Home Anchor pairs Pull Up + Ab Wheel close together on GF in WFH studio
    const homeWorkout = snapshot.workouts.find((w) => w.title.includes('Home Anchor'))!;
    const homeAudit = auditSupersets({
      gym: wfhStudio,
      exercises: homeWorkout.exercises,
      templates: snapshot.exerciseTemplates,
    });
    expect(homeAudit.pairs).toHaveLength(1);
    expect(homeAudit.pairs[0].crossFloor).toBe(false);
    expect(['tight', 'moderate']).toContain(homeAudit.pairs[0].risk);
  });

  it('computes detailed multi-floor workout spatial metrics and series summary', () => {
    const lowerSwimWorkout = snapshot.workouts.find(
      (w) =>
        w.title.includes('Lower Power') &&
        w.exercises.some((ex) => ex.exercise_template_id === 'tpl-swim-freestyle'),
    )!;

    const metrics = computeWorkoutSpatialMetrics({
      gym: foundry,
      workout: lowerSwimWorkout,
      templates: snapshot.exerciseTemplates,
    });

    expect(metrics.totalMeters).toBeGreaterThan(20);
    expect(metrics.floorsClimbed).toBeGreaterThanOrEqual(1);
    expect(metrics.floorsDescended).toBeGreaterThanOrEqual(2); // L1 -> B1 swim!
    expect(metrics.crossFloorTransitions).toBeGreaterThanOrEqual(2);
    expect(metrics.longestLeg).not.toBeNull();
    expect(metrics.steps).toHaveLength(lowerSwimWorkout.exercises.length);
    expect(metrics.transitions).toHaveLength(lowerSwimWorkout.exercises.length - 1);
    expect(metrics.zoneDwell.byFloorKind.length).toBeGreaterThan(0);
    expect(metrics.zoneDwell.byCategory.length).toBeGreaterThan(0);
    expect(metrics.supersetAudit.hasRisk).toBe(true); // Leg Press (GF) + Erg (L1)

    const series = computeSeriesSpatialSummary({
      gym: foundry,
      workouts: snapshot.workouts.slice(0, 6),
      templates: snapshot.exerciseTemplates,
    });

    expect(series.sessionCount).toBe(6);
    expect(series.totalMeters).toBeGreaterThan(0);
    expect(series.averageMetersPerSession).toBeGreaterThan(0);
    expect(series.totalFloorsClimbed).toBeGreaterThan(0);
    expect(series.topTransitions.length).toBeGreaterThan(0);
    expect(series.zoneDwell.byCategory.length).toBeGreaterThan(0);
    expect(series.supersetRiskSessions).toBeGreaterThan(0);
  });

  it('reorders multi-floor routines to eliminate backtracking and save walking meters', () => {
    // Upper Strength A bounces GF -> L1 -> GF -> L1 -> GF -> GF
    const upperRoutine = snapshot.routines.find((r) => r.id === 'demo-rtn-upper-a')!;

    const optimized = optimizeRoutineOrderForGym({
      routine: upperRoutine,
      gym: foundry,
      templates: snapshot.exerciseTemplates,
      keepCompoundsFirst: false,
    });

    expect(optimized.savedMeters).toBeGreaterThan(0);
    expect(optimized.optimizedMeters).toBeLessThan(optimized.originalMeters);
    expect(optimized.optimizedFloorTransitions).toBeLessThan(optimized.originalFloorTransitions);
    expect(optimized.optimizedExercises).toHaveLength(upperRoutine.exercises.length);
    expect(optimized.createInput.exercises).toHaveLength(upperRoutine.exercises.length);
    expect(optimized.createInput.title).toBe(upperRoutine.title);

    // With keepCompoundsFirst: heavy barbell compounds (Bench, OHP) come before isolations/cables
    const compoundsFirst = optimizeRoutineOrderForGym({
      routine: upperRoutine,
      gym: foundry,
      templates: snapshot.exerciseTemplates,
      keepCompoundsFirst: true,
    });
    expect(compoundsFirst.optimizedMeters).toBeLessThanOrEqual(compoundsFirst.originalMeters);
    const firstTwo = compoundsFirst.optimizedOrder.slice(0, 2);
    expect(firstTwo).toContain('tpl-bench-barbell');
    expect(firstTwo).toContain('tpl-ohp-barbell');
  });

  it('builds a valid CreateRoutineInput from clicked floorplan station IDs with auto-supersets and decor skipping', () => {
    const result = buildRoutineFromStationPath({
      title: 'Foundry Circuit',
      stationIds: [
        'foundry-desk-1', // decor -> skipped
        'foundry-rack-1', // GF (1,1)
        'foundry-dl-1', // GF (5,1) -> near rack
        'foundry-bench-1', // GF (1,4)
        'foundry-incline-1', // GF (3,4) -> right next to bench! auto-superset!
        'foundry-sauna-1', // wet non-equipment -> skipped
        'foundry-row-1', // L1 -> cross-floor!
        'foundry-pool-1', // B1 -> cross-floor!
      ],
      gym: foundry,
      templates: snapshot.exerciseTemplates,
      autoSupersetMaxMeters: 6,
    });

    expect(result.skippedStationIds).toEqual(['foundry-desk-1', 'foundry-sauna-1']);
    expect(result.steps).toHaveLength(6);
    expect(result.createInput.title).toBe('Foundry Circuit');
    expect(result.createInput.exercises).toHaveLength(6);
    expect(result.totalMeters).toBeGreaterThan(20);
    expect(result.floorTransitions).toBeGreaterThanOrEqual(3); // GF->L1->GF->B1

    // Notes embed "<LEVEL_CODE> · <Station Label>"
    expect(result.createInput.exercises[0].notes).toBe('GF · Oak Platform Rack #1');
    expect(result.createInput.exercises[4].notes).toBe('L1 · Concept2 RowErg #1');
    expect(result.createInput.exercises[5].notes).toBe('B1 · 25m 4-Lane Lap Pool');

    // Adjacent GF bench + incline bench auto-supersetted, while cross-floor steps are NOT
    expect(result.supersetCount).toBeGreaterThanOrEqual(1);
    const rowStep = result.steps.find((s) => s.stationId === 'foundry-row-1')!;
    const poolStep = result.steps.find((s) => s.stationId === 'foundry-pool-1')!;
    expect(rowStep.supersetId).toBeNull();
    expect(poolStep.supersetId).toBeNull();
  });
});
