import { describe, expect, it } from 'vitest';
import { computeSimsStatus } from '@/lib/gym/motives';
import { createAmbientNpcs, stepAmbientNpcs } from '@/lib/gym/npcSim';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { getDefaultLevel, GYM_SPEC_VERSION, parseGymSpec } from '@/lib/gym/schema';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Sims motives, customization, and ambient NPCs', () => {
  it('computes honest Sims motives and moodlets from real/demo Hevy snapshots', () => {
    const snapshot = buildDemoSnapshot();
    const status = computeSimsStatus(snapshot);

    expect(status.motives).toHaveLength(5);
    for (const m of status.motives) {
      expect(m.value).toBeGreaterThanOrEqual(8);
      expect(m.value).toBeLessThanOrEqual(100);
    }
    expect(status.moodlets.length).toBeGreaterThanOrEqual(1);
    expect(['energized', 'focused', 'strained']).toContain(status.plumbobMood);
  });

  it('validates GymSpec themes and station variants', () => {
    const valid = parseGymSpec({
      schemaVersion: GYM_SPEC_VERSION,
      id: 'styled-gym',
      name: 'Styled Gym',
      theme: { wallStyle: 'brick', lighting: 'golden', accent: 'amber' },
      levels: [
        {
          id: 'gf',
          code: 'GF',
          name: 'Main',
          elevation: 0,
          grid: { width: 8, height: 8, defaultFloor: 'wood' },
          floors: [],
          stations: [
            { id: 's1', kind: 'smoothie_bar', x: 2, y: 2, rotation: 0, variant: 'boutique_teal' },
            { id: 's2', kind: 'rowing_machine', x: 4, y: 4, rotation: 1, variant: 'retro_gold' },
          ],
        },
      ],
    });
    expect(valid.ok).toBe(true);

    const invalid = parseGymSpec({
      schemaVersion: GYM_SPEC_VERSION,
      id: 'bad-theme',
      name: 'Bad Theme',
      theme: { wallStyle: 'marble', lighting: 'noon', accent: 'neon' },
      levels: [
        {
          id: 'gf',
          code: 'GF',
          name: 'Main',
          elevation: 0,
          grid: { width: 8, height: 8, defaultFloor: 'wood' },
          floors: [],
          stations: [
            { id: 's1', kind: 'power_rack', x: 1, y: 1, rotation: 0, variant: 'invalid_swatch' },
          ],
        },
      ],
    });
    expect(invalid.ok).toBe(false);
  });

  it('spawns and steps ambient gym-goers smoothly along A* paths', () => {
    const gym = PRESET_GYMS[0];
    const defaultLevel = getDefaultLevel(gym);
    const npcs = createAmbientNpcs(defaultLevel);
    expect(npcs).toHaveLength(3);

    for (let i = 0; i < 120; i++) {
      stepAmbientNpcs(npcs, defaultLevel, 0.08, i);
    }

    for (const npc of npcs) {
      expect(npc.x).toBeGreaterThanOrEqual(0);
      expect(npc.y).toBeGreaterThanOrEqual(0);
      expect(npc.x).toBeLessThan(defaultLevel.grid.width);
      expect(npc.y).toBeLessThan(defaultLevel.grid.height);
    }
  });
});
