import { describe, expect, it } from 'vitest';
import { getStationIntensity, projectWorkoutsOntoGym } from '@/lib/gym/mapper';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Hevy -> Gym station mapper & heatmap projection', () => {
  it('maps 100% of synthetic demo workouts onto the Neon Iron Commercial gym', () => {
    const snapshot = buildDemoSnapshot();
    const commercial = PRESET_GYMS[0];

    const projection = projectWorkoutsOntoGym({
      gym: commercial,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      referenceTimeMs: Date.parse('2026-12-29T00:00:00.000Z'),
    });

    expect(projection.totalExerciseEntries).toBeGreaterThan(50);
    expect(projection.matchedExercisesCount).toBe(projection.totalExerciseEntries);
    expect(projection.unmappedExercises).toHaveLength(0);
    expect(projection.maxTonnageKg).toBeGreaterThan(0);

    const benchStats = projection.byStationId['bench-1'];
    expect(benchStats?.visits).toBe(8);
    expect(benchStats?.tonnageKg).toBeGreaterThan(0);
    expect(getStationIntensity(benchStats, projection, 'tonnage')).toBeGreaterThan(0);
    expect(getStationIntensity(benchStats, projection, 'recency')).toBeGreaterThan(0.5);
  });

  it('honors explicit templateId overrides over default keyword matching', () => {
    const snapshot = buildDemoSnapshot();
    const customGym = {
      ...PRESET_GYMS[0],
      stations: PRESET_GYMS[0].stations.map((s) =>
        s.id === 'leg-1'
          ? { ...s, hevyBinding: { templateIds: ['tpl-bench-barbell'] } }
          : s,
      ),
    };

    const projection = projectWorkoutsOntoGym({
      gym: customGym,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });

    expect(projection.exerciseToStationId['tpl-bench-barbell']).toBe('leg-1');
    expect(projection.byStationId['leg-1']?.visits).toBe(8);
  });
});
