import { describe, expect, it } from 'vitest';
import { PRESET_GYMS } from '@/lib/gym/presets';
import {
  auditEquipmentTaxonomy,
  inferMachineArchetype,
  normalizeExerciseTitle,
  serializeTaxonomyProposalJson,
  TAXONOMY_PROPOSAL_SCHEMA,
  type TaxonomyProposalPayload,
} from '@/lib/gym/taxonomyAudit';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import type { HevyExerciseTemplate, HevyWorkout } from '@/lib/hevy/types';

function makeWorkout(params: {
  id: string;
  title: string;
  description: string;
  startTime: string;
  exercises: Array<{
    templateId: string;
    title: string;
    sets: Array<{ weightKg: number | null; reps: number | null; type?: 'warmup' | 'normal' }>;
  }>;
}): HevyWorkout {
  return {
    id: params.id,
    title: params.title,
    description: params.description,
    start_time: params.startTime,
    end_time: params.startTime,
    exercises: params.exercises.map((ex, index) => ({
      index,
      title: ex.title,
      exercise_template_id: ex.templateId,
      sets: ex.sets.map((s, setIdx) => ({
        index: setIdx,
        type: s.type ?? 'normal',
        weight_kg: s.weightKg,
        reps: s.reps,
        distance_meters: null,
        duration_seconds: null,
        rpe: 8,
      })),
    })),
  };
}

describe('Hevy Equipment Taxonomy & Data Hygiene Engine', () => {
  const snapshot = buildDemoSnapshot();
  const foundry = PRESET_GYMS[0];
  const wfhStudio = PRESET_GYMS.find((g) => g.id === 'preset-wfh-studio-london')!;
  const koto = PRESET_GYMS.find((g) => g.id === 'preset-koto-tokyo')!;

  it('refines coarse Hevy equipment categories and custom exercises into canonical machine archetypes with biomechanics notes', () => {
    const customTemplates: HevyExerciseTemplate[] = [
      ...snapshot.exerciseTemplates,
      {
        id: 'tpl-custom-smith-squat',
        title: 'Smith Machine Squat',
        type: 'weight_reps',
        primary_muscle_group: 'quadriceps',
        secondary_muscle_groups: ['glutes'],
        equipment: 'machine',
        is_custom: false,
      },
      {
        id: 'tpl-custom-preacher-cam',
        title: 'Technogym Preacher Curl (Cam)',
        type: 'weight_reps',
        primary_muscle_group: 'biceps',
        secondary_muscle_groups: [],
        equipment: 'machine',
        is_custom: true,
      },
    ];

    const audit = auditEquipmentTaxonomy({
      workouts: snapshot.workouts,
      templates: customTemplates,
      gym: foundry,
      allGyms: PRESET_GYMS,
    });

    const byId = new Map(audit.refinements.map((r) => [r.templateId, r]));

    // Cable & machine buckets refined to fine-grained canonical archetypes
    expect(byId.get('tpl-cable-crossover')?.proposedArchetypeId).toBe('dual_pulley_cable_stack');
    expect(byId.get('tpl-cable-crossover')?.biomechanicsNote).toContain('1:1 vs 2:1');
    expect(byId.get('tpl-row-cable')?.proposedArchetypeId).toBe('dual_pulley_cable_stack');
    expect(byId.get('tpl-leg-press')?.proposedArchetypeId).toBe('plate_loaded_45_leg_press');
    expect(byId.get('tpl-lat-pulldown')?.proposedArchetypeId).toBe('lat_pulldown_selectorized');
    expect(byId.get('tpl-concept2-row')?.proposedArchetypeId).toBe('concept2_flywheel_erg');
    expect(byId.get('tpl-swim-freestyle')?.proposedArchetypeId).toBe('aquatic_lap_lane');
    expect(byId.get('tpl-custom-smith-squat')?.proposedArchetypeId).toBe(
      'smith_counterbalanced_rail',
    );
    expect(byId.get('tpl-custom-preacher-cam')?.proposedArchetypeId).toBe('preacher_cam_curl');
    expect(byId.get('tpl-custom-preacher-cam')?.reason).toBe('coarse_and_custom');

    // Clean built-in barbell/dumbbell templates should NOT be flagged as coarse refinements
    expect(byId.has('tpl-bench-barbell')).toBe(false);
    expect(byId.has('tpl-squat-barbell')).toBe(false);
    expect(byId.has('tpl-incline-db')).toBe(false);

    // Pinning coarse templates to stations raises the Data Hygiene Score
    const pinnedFoundry = {
      ...foundry,
      levels: foundry.levels.map((level) => ({
        ...level,
        stations: level.stations.map((s) =>
          s.id === 'foundry-xover-1'
            ? { ...s, hevyBinding: { templateIds: ['tpl-cable-crossover'] } }
            : s.id === 'foundry-leg-1'
              ? { ...s, hevyBinding: { templateIds: ['tpl-leg-press'] } }
              : s.id === 'foundry-lat-1'
                ? { ...s, hevyBinding: { templateIds: ['tpl-lat-pulldown'] } }
                : s,
        ),
      })),
    };

    const pinnedAudit = auditEquipmentTaxonomy({
      workouts: snapshot.workouts,
      templates: customTemplates,
      gym: pinnedFoundry,
      allGyms: PRESET_GYMS,
    });

    expect(pinnedAudit.summary.pinnedRefinementsCount).toBe(3);
    expect(pinnedAudit.hygieneScore).toBeGreaterThan(audit.hygieneScore);
  });

  it('normalizes titles by stripping OEM brands, parentheticals, and punctuation to detect custom duplicate merge candidates without false positives', () => {
    const normBrand = normalizeExerciseTitle('Hammer Strength Leg Press (45 deg)');
    expect(normBrand.normalizedTitle).toBe('leg press');
    expect(normBrand.strippedBrandOrNoise).toBe(true);

    const normAbbr = normalizeExerciseTitle('DB Incline Press');
    expect(normAbbr.coreTokens).toContain('dumbbell');
    expect(normAbbr.coreTokens).toContain('incline');
    expect(normAbbr.coreTokens).toContain('press');

    // Baseline demo templates should have zero false-positive duplicate candidates
    const cleanAudit = auditEquipmentTaxonomy({
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      gym: foundry,
      allGyms: PRESET_GYMS,
    });
    expect(cleanAudit.duplicateCandidates).toHaveLength(0);

    // Adding custom brand-aliased & reworded templates should trigger exact merge candidates
    const noisyTemplates: HevyExerciseTemplate[] = [
      ...snapshot.exerciseTemplates,
      {
        id: 'tpl-custom-technogym-lat',
        title: 'Technogym Lat Pulldown (2:1)',
        type: 'weight_reps',
        primary_muscle_group: 'lats',
        secondary_muscle_groups: ['biceps'],
        equipment: 'machine',
        is_custom: true,
      },
      {
        id: 'tpl-custom-hs-leg-press',
        title: 'Hammer Strength Leg Press (45 deg)',
        type: 'weight_reps',
        primary_muscle_group: 'quadriceps',
        secondary_muscle_groups: ['glutes'],
        equipment: 'machine',
        is_custom: true,
      },
      {
        id: 'tpl-custom-db-incline',
        title: 'DB Incline Press (Club)',
        type: 'weight_reps',
        primary_muscle_group: 'chest',
        secondary_muscle_groups: ['shoulders'],
        equipment: 'dumbbell',
        is_custom: true,
      },
      // Distinct built-in equipment variant must NOT be merged with Barbell Bench Press
      {
        id: 'tpl-builtin-db-bench',
        title: 'Bench Press (Dumbbell)',
        type: 'weight_reps',
        primary_muscle_group: 'chest',
        secondary_muscle_groups: ['triceps'],
        equipment: 'dumbbell',
        is_custom: false,
      },
    ];

    const noisyAudit = auditEquipmentTaxonomy({
      workouts: snapshot.workouts,
      templates: noisyTemplates,
      gym: foundry,
      allGyms: PRESET_GYMS,
    });

    const dupPairs = noisyAudit.duplicateCandidates.map((c) => [
      c.duplicateTemplateId,
      c.canonicalTemplateId,
    ]);

    expect(dupPairs).toContainEqual(['tpl-custom-technogym-lat', 'tpl-lat-pulldown']);
    expect(dupPairs).toContainEqual(['tpl-custom-hs-leg-press', 'tpl-leg-press']);
    expect(dupPairs).toContainEqual(['tpl-custom-db-incline', 'tpl-incline-db']);

    // Built-in Barbell Bench Press vs Dumbbell Bench Press must not merge
    expect(
      noisyAudit.duplicateCandidates.some(
        (c) =>
          (c.duplicateTemplateId === 'tpl-builtin-db-bench' &&
            c.canonicalTemplateId === 'tpl-bench-barbell') ||
          (c.canonicalTemplateId === 'tpl-builtin-db-bench' &&
            c.duplicateTemplateId === 'tpl-bench-barbell'),
      ),
    ).toBe(false);
    expect(noisyAudit.scoreBreakdown.dedupScore).toBeLessThan(100);
  });

  it('discovers catalog gap signals ranked by set volume for unmatched and equipment-fallback exercises', () => {
    const gapTemplates: HevyExerciseTemplate[] = [
      ...snapshot.exerciseTemplates,
      {
        id: 'tpl-pendulum-squat',
        title: 'Pendulum Squat',
        type: 'weight_reps',
        primary_muscle_group: 'quadriceps',
        secondary_muscle_groups: ['glutes'],
        equipment: null,
        is_custom: true,
      },
      {
        id: 'tpl-pec-deck-machine',
        title: 'Pec Deck Fly',
        type: 'weight_reps',
        primary_muscle_group: 'chest',
        secondary_muscle_groups: ['shoulders'],
        equipment: 'machine',
        is_custom: false,
      },
      {
        id: 'tpl-sled-push',
        title: 'Weighted Sled Push',
        type: 'distance_duration',
        primary_muscle_group: 'quadriceps',
        secondary_muscle_groups: ['glutes'],
        equipment: null,
        is_custom: true,
      },
    ];

    const gapWorkouts: HevyWorkout[] = [
      makeWorkout({
        id: 'wk-gap-1',
        title: 'Specialty Lower & Chest',
        description: 'Testing specialty machines. @gym:preset-foundry-london',
        startTime: '2026-12-27T10:00:00.000Z',
        exercises: [
          {
            templateId: 'tpl-pendulum-squat',
            title: 'Pendulum Squat',
            sets: [
              { weightKg: 60, reps: 10 },
              { weightKg: 60, reps: 10 },
              { weightKg: 60, reps: 9 },
              { weightKg: 60, reps: 8 },
              { weightKg: 60, reps: 8 },
            ],
          },
          {
            templateId: 'tpl-pec-deck-machine',
            title: 'Pec Deck Fly',
            sets: [
              { weightKg: 55, reps: 12 },
              { weightKg: 55, reps: 12 },
              { weightKg: 55, reps: 12 },
            ],
          },
          {
            templateId: 'tpl-sled-push',
            title: 'Weighted Sled Push',
            sets: [{ weightKg: 80, reps: 1 }],
          },
        ],
      }),
    ];

    const audit = auditEquipmentTaxonomy({
      workouts: gapWorkouts,
      templates: gapTemplates,
      gym: foundry,
      allGyms: PRESET_GYMS,
    });

    expect(audit.catalogGaps).toHaveLength(3);
    // Ranked strictly descending by set volume (5 -> 3 -> 1)
    expect(audit.catalogGaps.map((g) => g.templateId)).toEqual([
      'tpl-pendulum-squat',
      'tpl-pec-deck-machine',
      'tpl-sled-push',
    ]);
    expect(audit.catalogGaps[0].totalSets).toBe(5);
    expect(audit.catalogGaps[0].gapKind).toBe('unmatched_everywhere');
    expect(audit.catalogGaps[0].suggestedArchetypeId).toBe('hack_pendulum_squat');

    // Pec Deck has equipment: 'machine' so it falls back to a generic machine station
    expect(audit.catalogGaps[1].gapKind).toBe('equipment_fallback_only');
    expect(audit.catalogGaps[1].fallbackStationLabel).toBeTruthy();

    // Switching to WFH Studio surfaces commercial lifts as unmatched_in_active_gym
    const wfhAudit = auditEquipmentTaxonomy({
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      gym: wfhStudio,
      allGyms: PRESET_GYMS,
    });
    expect(wfhAudit.catalogGaps.some((g) => g.gapKind === 'unmatched_in_active_gym')).toBe(true);
  });

  it('flags cross-gym PR normalization alerts when an exercise is trained across 2+ @gym tags', () => {
    const crossGymWorkouts: HevyWorkout[] = [
      makeWorkout({
        id: 'wk-foundry-1',
        title: 'London Push Pull',
        description: 'Training at home club. @gym:preset-foundry-london',
        startTime: '2026-12-20T10:00:00.000Z',
        exercises: [
          {
            templateId: 'tpl-row-cable',
            title: 'Seated Cable Row',
            sets: [
              { weightKg: 70, reps: 10 },
              { weightKg: 70, reps: 10 },
            ],
          },
          {
            templateId: 'tpl-bench-barbell',
            title: 'Bench Press (Barbell)',
            sets: [
              { weightKg: 95, reps: 5 },
              { weightKg: 95, reps: 5 },
            ],
          },
          {
            templateId: 'tpl-squat-barbell',
            title: 'Squat (Barbell)',
            sets: [{ weightKg: 120, reps: 5 }],
          },
        ],
      }),
      makeWorkout({
        id: 'wk-koto-1',
        title: 'Tokyo Travel Session',
        description: 'Travel session on 2:1 cable stack. @gym:preset-koto-tokyo',
        startTime: '2026-12-26T10:00:00.000Z',
        exercises: [
          {
            templateId: 'tpl-row-cable',
            title: 'Seated Cable Row',
            sets: [
              { weightKg: 110, reps: 10 },
              { weightKg: 110, reps: 10 },
            ],
          },
          {
            templateId: 'tpl-bench-barbell',
            title: 'Bench Press (Barbell)',
            sets: [
              { weightKg: 90, reps: 5 },
              { weightKg: 90, reps: 5 },
            ],
          },
        ],
      }),
    ];

    const audit = auditEquipmentTaxonomy({
      workouts: crossGymWorkouts,
      templates: snapshot.exerciseTemplates,
      gym: foundry,
      allGyms: [foundry, koto, wfhStudio],
    });

    // Squat was only performed at 1 gym -> must not be flagged
    expect(audit.crossGymPrAlerts.map((a) => a.templateId)).toEqual([
      'tpl-row-cable',
      'tpl-bench-barbell',
    ]);

    const cableAlert = audit.crossGymPrAlerts[0];
    expect(cableAlert.varianceRisk).toBe('high');
    expect(cableAlert.recommendedScope).toBe('station_id');
    expect(cableAlert.gymCount).toBe(2);
    expect(cableAlert.weightSpreadKg).toBe(40);
    expect(cableAlert.weightSpreadPct).toBe(57);
    expect(cableAlert.varianceReason).toContain('1:1 vs 2:1');
    expect(cableAlert.gyms.map((g) => g.gymId).sort()).toEqual([
      'preset-foundry-london',
      'preset-koto-tokyo',
    ]);

    const benchAlert = audit.crossGymPrAlerts[1];
    expect(benchAlert.varianceRisk).toBe('medium');
    expect(benchAlert.recommendedScope).toBe('gym_id');
    expect(benchAlert.weightSpreadKg).toBe(5);
  });

  it('serializes a deterministic, structured hevy-taxonomy-proposal/0.1-beta JSON payload', () => {
    const audit = auditEquipmentTaxonomy({
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      gym: foundry,
      allGyms: PRESET_GYMS,
    });

    const jsonA = serializeTaxonomyProposalJson(audit);
    const jsonB = serializeTaxonomyProposalJson(audit);
    expect(jsonA).toBe(jsonB);

    const parsed = JSON.parse(jsonA) as TaxonomyProposalPayload;
    expect(parsed.schema).toBe(TAXONOMY_PROPOSAL_SCHEMA);
    expect(parsed.schema).toBe('hevy-taxonomy-proposal/0.1-beta');
    expect(parsed.gym.id).toBe(foundry.id);
    expect(parsed.summary.hygieneScore).toBe(audit.hygieneScore);
    expect(parsed.equipmentRefinements.length).toBe(audit.refinements.length);
    expect(Array.isArray(parsed.mergeCandidates)).toBe(true);
    expect(Array.isArray(parsed.catalogGapSignals)).toBe(true);
    expect(Array.isArray(parsed.gymScopedPrNormalization)).toBe(true);

    // Direct archetype inference helper sanity check
    const smithInferred = inferMachineArchetype({
      title: 'Incline Smith Press',
      equipment: 'machine',
    });
    expect(smithInferred.archetype.id).toBe('smith_counterbalanced_rail');
    expect(smithInferred.confidence).toBeGreaterThanOrEqual(0.8);
  });
});
