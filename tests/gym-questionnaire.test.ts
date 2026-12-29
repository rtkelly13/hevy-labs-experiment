import { describe, expect, it } from 'vitest';
import { MACHINE_ARCHETYPES, MACHINE_CATALOG_GROUPS } from '@/lib/gym/machineCatalog';
import {
  compileQuestionnaireToGymSpec,
  scoreQuestionnaireHevyCoverage,
  UK_REGIONAL_GYM_TEMPLATES,
} from '@/lib/gym/questionnaireBuilder';
import { getAllStations, parseGymSpecJson, serializeGymSpec } from '@/lib/gym/schema';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('copyright-clean machine catalog', () => {
  it('exposes 65+ unique brand-neutral machine archetypes across all 7 groups', () => {
    expect(MACHINE_ARCHETYPES.length).toBeGreaterThanOrEqual(65);
    const ids = new Set(MACHINE_ARCHETYPES.map((m) => m.id));
    expect(ids.size).toBe(MACHINE_ARCHETYPES.length);

    for (const group of MACHINE_CATALOG_GROUPS) {
      expect(MACHINE_ARCHETYPES.some((m) => m.group === group.id)).toBe(true);
    }
  });
});

describe('guided gym questionnaire & UK regional templates', () => {
  it('models Village Gym Liverpool with GF 23m pool/spa and L1 elevated gym overlook void', () => {
    const village = UK_REGIONAL_GYM_TEMPLATES.find((t) => t.id === 'village-gym-liverpool');
    expect(village).toBeDefined();

    const gym = compileQuestionnaireToGymSpec(village!.draft);
    expect(gym.levels.map((l) => l.code)).toEqual(['GF', 'L1']);
    expect(gym.levels[0].floors.some((f) => f.kind === 'pool_water')).toBe(true);
    expect(gym.levels[0].floors.some((f) => f.kind === 'sauna_wood')).toBe(true);
    expect(gym.levels[1].floors.some((f) => f.kind === 'void')).toBe(true);
    expect(getAllStations(gym).length).toBeGreaterThan(20);

    // Round-trips cleanly through GymSpec 0.1-beta serialization
    const parsed = parseGymSpecJson(serializeGymSpec(gym));
    expect(parsed.ok).toBe(true);
  });

  it('compiles all 5 UK regional templates deterministically with valid Hevy coverage scores', () => {
    const snapshot = buildDemoSnapshot();
    expect(UK_REGIONAL_GYM_TEMPLATES).toHaveLength(5);

    for (const tpl of UK_REGIONAL_GYM_TEMPLATES) {
      const a = compileQuestionnaireToGymSpec(tpl.draft);
      const b = compileQuestionnaireToGymSpec(tpl.draft);
      expect(serializeGymSpec(a)).toBe(serializeGymSpec(b));

      const coverage = scoreQuestionnaireHevyCoverage(a, snapshot, tpl.draft.selectedMachines);
      expect(coverage.coveragePct).toBeGreaterThanOrEqual(0);
      expect(coverage.coveragePct).toBeLessThanOrEqual(100);
    }
  });
});
