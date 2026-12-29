import { describe, expect, it } from 'vitest';
import {
  extractGymTags,
  filterWorkoutsForGym,
  getStationIntensity,
  gymMatchesTag,
  projectWorkoutsOntoGym,
} from '@/lib/gym/mapper';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Hevy -> Multi-floor Gym station mapper & heatmap projection', () => {
  it('maps 100% of synthetic demo workouts across GF and L1 in Foundry Athletic Club', () => {
    const snapshot = buildDemoSnapshot();
    const foundry = PRESET_GYMS[0];

    const projection = projectWorkoutsOntoGym({
      gym: foundry,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      referenceTimeMs: Date.parse('2026-12-29T00:00:00.000Z'),
    });

    expect(projection.totalExerciseEntries).toBeGreaterThan(50);
    expect(projection.matchedExercisesCount).toBe(projection.totalExerciseEntries);
    expect(projection.unmappedExercises).toHaveLength(0);
    expect(projection.maxTonnageKg).toBeGreaterThan(0);

    // GF bench press station
    const benchWorkouts = snapshot.workouts.filter((w) =>
      w.exercises.some((ex) => ex.exercise_template_id === 'tpl-bench-barbell'),
    ).length;
    const benchStats = projection.byStationId['foundry-bench-1'];
    expect(benchStats?.levelId).toBe('gf');
    expect(benchStats?.visits).toBe(benchWorkouts);
    expect(benchStats?.tonnageKg).toBeGreaterThan(0);
    expect(getStationIntensity(benchStats, projection, 'tonnage')).toBeGreaterThan(0);
    expect(getStationIntensity(benchStats, projection, 'recency')).toBeGreaterThan(0.5);

    // B1 lap pool + L1 cable tower, bike erg, and ab mat stations all receive real workout traffic
    expect(projection.byStationId['foundry-pool-1']?.levelId).toBe('b1');
    expect(projection.byStationId['foundry-pool-1']?.visits).toBeGreaterThan(0);
    expect(projection.byStationId['foundry-cable-1']?.levelId).toBe('l1');
    expect(projection.byStationId['foundry-cable-1']?.visits).toBeGreaterThan(0);
    expect(projection.byStationId['foundry-bike-1']?.levelId).toBe('l1');
    expect(projection.byStationId['foundry-bike-1']?.visits).toBeGreaterThan(0);
    expect(projection.byStationId['foundry-mat-1']?.levelId).toBe('l1');
    expect(projection.byStationId['foundry-mat-1']?.visits).toBeGreaterThan(0);
  });

  it('honors explicit templateId overrides across levels over default keyword matching', () => {
    const snapshot = buildDemoSnapshot();
    const dublin = PRESET_GYMS.find((g) => g.id === 'preset-neon-iron-dublin')!;
    const customGym = {
      ...dublin,
      levels: dublin.levels.map((level) => ({
        ...level,
        stations: level.stations.map((s) =>
          s.id === 'leg-1'
            ? { ...s, hevyBinding: { templateIds: ['tpl-bench-barbell'] } }
            : s,
        ),
      })),
    };

    const projection = projectWorkoutsOntoGym({
      gym: customGym,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });

    expect(projection.exerciseToStationId['tpl-bench-barbell']).toBe('leg-1');
    expect(projection.byStationId['leg-1']?.visits).toBeGreaterThanOrEqual(
      snapshot.workouts.filter((w) =>
        w.exercises.some((ex) => ex.exercise_template_id === 'tpl-bench-barbell'),
      ).length,
    );
  });

  it('parses @gym:<id-or-slug> tags in workout descriptions and filters cleanly', () => {
    expect(extractGymTags('Morning session @gym:foundry-london felt crisp!')).toEqual([
      'foundry-london',
    ]);
    expect(extractGymTags('@gym:preset-koto-tokyo + @gym:Koto-Tokyo')).toEqual([
      'preset-koto-tokyo',
      'koto-tokyo',
    ]);
    expect(extractGymTags('No gym tag here')).toEqual([]);

    const foundry = PRESET_GYMS[0];
    const koto = PRESET_GYMS.find((g) => g.id === 'preset-koto-tokyo')!;

    expect(gymMatchesTag(foundry, 'foundry-london')).toBe(true);
    expect(gymMatchesTag(foundry, 'preset-foundry-london')).toBe(true);
    expect(gymMatchesTag(foundry, 'foundry-athletic')).toBe(true);
    expect(gymMatchesTag(foundry, 'koto-tokyo')).toBe(false);

    const snapshot = buildDemoSnapshot();
    const taggedWorkouts = [
      { ...snapshot.workouts[0], description: 'Heavy bench @gym:foundry-london' },
      { ...snapshot.workouts[1], description: 'Pool + squats @gym:koto-tokyo' },
      { ...snapshot.workouts[2], description: 'Untagged home workout' },
    ];

    const foundryWithUntagged = filterWorkoutsForGym(taggedWorkouts, foundry);
    expect(foundryWithUntagged).toHaveLength(2);

    const foundryStrict = filterWorkoutsForGym(taggedWorkouts, foundry, { includeUntagged: false });
    expect(foundryStrict).toHaveLength(1);
    expect(foundryStrict[0].id).toBe(snapshot.workouts[0].id);

    const kotoStrict = filterWorkoutsForGym(taggedWorkouts, koto, { includeUntagged: false });
    expect(kotoStrict).toHaveLength(1);
    expect(kotoStrict[0].id).toBe(snapshot.workouts[1].id);
  });
});
