import { describe, expect, it } from 'vitest';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { GYM_SPEC_VERSION, parseGymSpec, parseGymSpecJson, serializeGymSpec } from '@/lib/gym/schema';

describe('GymSpec v1 interchange format', () => {
  it('validates and round-trips every bundled preset gym', () => {
    expect(PRESET_GYMS.length).toBeGreaterThanOrEqual(5);
    for (const preset of PRESET_GYMS) {
      const json = serializeGymSpec(preset);
      const parsed = parseGymSpecJson(json);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.gym).toEqual(preset);
      }
    }
  });

  it('rejects invalid schema versions, out-of-bounds stations, and duplicate station IDs', () => {
    const invalid = parseGymSpec({
      schemaVersion: 'wrong/v0',
      id: '',
      name: '',
      grid: { width: 2, height: 30, defaultFloor: 'lava' },
      stations: [
        { id: 's1', kind: 'power_rack', x: 99, y: 0, rotation: 0 },
        { id: 's1', kind: 'not_real', x: 0, y: 0, rotation: 9 },
      ],
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.errors.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('rejects malformed JSON cleanly', () => {
    const result = parseGymSpecJson('{ bad json');
    expect(result.ok).toBe(false);
  });

  it('preserves optional hevyBinding metadata', () => {
    const parsed = parseGymSpec({
      schemaVersion: GYM_SPEC_VERSION,
      id: 'binding-test',
      name: 'Binding Test',
      createdAt: '2026-12-29T00:00:00.000Z',
      updatedAt: '2026-12-29T00:00:00.000Z',
      grid: { width: 6, height: 6, defaultFloor: 'rubber' },
      floors: [{ x: 1, y: 1, kind: 'turf' }],
      stations: [
        {
          id: 'rack-a',
          kind: 'power_rack',
          x: 2,
          y: 2,
          rotation: 1,
          hevyBinding: { templateIds: ['tpl-squat-barbell'], keywords: ['zercher'] },
        },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.gym.stations[0]?.hevyBinding?.templateIds).toEqual(['tpl-squat-barbell']);
    }
  });
});
