import { describe, expect, it } from 'vitest';
import {
  buildAdaptedTravelRoutine,
  COMPATIBILITY_WEIGHTS,
  estimateGymCongestion,
  findBestTrainingWindows,
  rankGymsForWorkouts,
  scoreRoutineCompatibility,
  scoreWorkoutCompatibility,
  suggestStationSwaps,
} from '@/lib/gym/compatibility';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Gym compatibility matcher, travel routine adapter & congestion curves', () => {
  const snapshot = buildDemoSnapshot();
  const foundry = PRESET_GYMS[0];
  const wfhStudio = PRESET_GYMS.find((g) => g.id === 'preset-wfh-studio-london')!;
  const koto = PRESET_GYMS.find((g) => g.id === 'preset-koto-tokyo')!;

  it('scores full commercial club near 100% and gives swap credit on minimalist home studio', () => {
    const upperWorkout = snapshot.workouts.find((w) => w.title === 'Upper Strength A')!;

    const foundryReport = scoreWorkoutCompatibility({
      gym: foundry,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });

    expect(foundryReport.score).toBeGreaterThanOrEqual(90);
    expect(foundryReport.directCoverage).toBe(1);
    expect(foundryReport.effectiveCoverage).toBe(1);
    expect(foundryReport.missingCount).toBe(0);

    // WFH studio lacks cable crossover, cable row, leg press, etc. -> swaps suggested
    const wfhReport = scoreWorkoutCompatibility({
      gym: wfhStudio,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });

    expect(wfhReport.score).toBeLessThan(foundryReport.score);
    expect(wfhReport.effectiveCoverage).toBeGreaterThan(wfhReport.directCoverage);
    expect(wfhReport.swapCount).toBeGreaterThan(0);

    const swappedEntry = wfhReport.entries.find((e) => e.matchKind === 'swap_available');
    expect(swappedEntry).toBeDefined();
    expect(swappedEntry!.weight).toBe(COMPATIBILITY_WEIGHTS.swap_available);
    expect(swappedEntry!.swaps.length).toBeGreaterThan(0);
    // Swapped template must be a real template from snapshot.exerciseTemplates
    const validIds = new Set(snapshot.exerciseTemplates.map((t) => t.id));
    expect(validIds.has(swappedEntry!.swaps[0].template.id)).toBe(true);
  });

  it('awards exact_binding weight (1.0) when a station explicitly binds a templateId', () => {
    const upperRoutine = snapshot.routines.find((r) => r.id === 'demo-rtn-upper-a')!;
    const boundFoundry = {
      ...foundry,
      levels: foundry.levels.map((level) => ({
        ...level,
        stations: level.stations.map((s) =>
          s.id === 'foundry-bench-1'
            ? { ...s, hevyBinding: { templateIds: ['tpl-bench-barbell'] } }
            : s,
        ),
      })),
    };

    const report = scoreRoutineCompatibility({
      gym: boundFoundry,
      routine: upperRoutine,
      templates: snapshot.exerciseTemplates,
    });

    const benchEntry = report.entries.find((e) => e.exerciseTemplateId === 'tpl-bench-barbell');
    expect(benchEntry?.matchKind).toBe('exact_binding');
    expect(benchEntry?.weight).toBe(1.0);
  });

  it('suggests muscle-matched swaps deterministically for missing stations', () => {
    const swaps = suggestStationSwaps({
      exercise: { exercise_template_id: 'tpl-leg-press', title: 'Leg Press' },
      gym: wfhStudio,
      templates: snapshot.exerciseTemplates,
    });

    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps[0].template.primary_muscle_group).toBe('quadriceps');
    expect(swaps[0].levelCode).toBe('GF');
  });

  it('ranks all Community Atlas gyms for the user workouts with Foundry on top', () => {
    const ranked = rankGymsForWorkouts({
      gyms: PRESET_GYMS,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });

    expect(ranked).toHaveLength(PRESET_GYMS.length);
    // Foundry has every station (including pool, bike, ergs, cables, barbell) -> #1
    expect(ranked[0].gym.id).toBe('preset-foundry-london');
    expect(ranked[0].directCoverage).toBe(1);

    // Strictly sorted descending by score
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i - 1].score).toBeGreaterThanOrEqual(ranked[i].score);
    }
  });

  it('builds a ready-to-push adapted travel CreateRoutineInput with swaps, floor notes, and minimal walking', () => {
    const upperRoutine = snapshot.routines.find((r) => r.id === 'demo-rtn-upper-a')!;
    const adapted = buildAdaptedTravelRoutine({
      routine: upperRoutine,
      gym: wfhStudio,
      templates: snapshot.exerciseTemplates,
    });

    expect(adapted.createInput.title).toContain(upperRoutine.title);
    expect(adapted.createInput.exercises).toHaveLength(upperRoutine.exercises.length);
    expect(adapted.swaps.length).toBeGreaterThan(0);
    expect(adapted.adaptedMeters).toBeLessThanOrEqual(adapted.originalMeters);

    const validTemplateIds = new Set(snapshot.exerciseTemplates.map((t) => t.id));
    for (const ex of adapted.createInput.exercises) {
      expect(validTemplateIds.has(ex.exercise_template_id)).toBe(true);
      expect(ex.notes).toBeTruthy();
    }

    // Multi-floor destination check (Koto Swim & Barbell): verifies floor code annotations like "L1 · ..."
    const kotoAdapted = buildAdaptedTravelRoutine({
      routine: upperRoutine,
      gym: koto,
      templates: snapshot.exerciseTemplates,
    });
    expect(kotoAdapted.createInput.exercises.some((ex) => (ex.notes ?? '').includes('L1 · '))).toBe(
      true,
    );
    expect(kotoAdapted.adaptedMeters).toBeLessThanOrEqual(kotoAdapted.originalMeters);
  });

  it('models realistic peak-hour congestion curves and recommends calm training windows', () => {
    const upperWorkout = snapshot.workouts.find((w) => w.title === 'Upper Strength A')!;

    const weekdayPeak = estimateGymCongestion({
      gym: foundry,
      dayKind: 'weekday',
      hour: 18,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });
    const weekdayEarly = estimateGymCongestion({
      gym: foundry,
      dayKind: 'weekday',
      hour: 6,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });
    const weekdayAfternoon = estimateGymCongestion({
      gym: foundry,
      dayKind: 'weekday',
      hour: 14,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });
    const weekendMorning = estimateGymCongestion({
      gym: foundry,
      dayKind: 'weekend',
      hour: 10,
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
    });

    expect(weekdayPeak.congestionLevel).toBe('peak');
    expect(weekdayPeak.overallLoad).toBeGreaterThan(0.85);
    expect(weekdayPeak.estimatedWaitMinutes).toBeGreaterThan(0);
    expect(weekdayPeak.byStationId['foundry-bench-1'].occupancy).toBeGreaterThanOrEqual(0.9);

    expect(weekdayEarly.overallLoad).toBeLessThan(weekdayPeak.overallLoad);
    expect(weekdayAfternoon.overallLoad).toBeLessThan(weekdayPeak.overallLoad);
    expect(weekendMorning.overallLoad).toBeGreaterThan(0.65);

    const bestWeekday = findBestTrainingWindows({
      gym: foundry,
      dayKind: 'weekday',
      workout: upperWorkout,
      templates: snapshot.exerciseTemplates,
      topN: 3,
    });
    expect(bestWeekday).toHaveLength(3);
    expect(bestWeekday[0].overallLoad).toBeLessThan(0.45);
    // 18:00 must never be in the top 3 calmest weekday windows
    expect(bestWeekday.some((w) => w.hour === 18)).toBe(false);
    expect(bestWeekday[0].windowLabel).toMatch(/^\d{2}:00–\d{2}:00$/);
  });
});
