import { describe, expect, it } from 'vitest';
import { FLOOR_CATALOG, STATION_CATALOG } from '@/lib/gym/catalog';
import { PRESET_GYMS } from '@/lib/gym/presets';
import {
  getAllStations,
  getDefaultLevel,
  GYM_SPEC_VERSION,
  parseGymSpec,
  parseGymSpecJson,
  serializeGymSpec,
  toGymScene,
} from '@/lib/gym/schema';

describe('GymSpec 0.1-beta interchange format & international presets', () => {
  it('ships 8 valid international presets with Foundry Athletic Club (3F) as default', () => {
    expect(PRESET_GYMS).toHaveLength(8);
    expect(PRESET_GYMS[0].id).toBe('preset-foundry-london');
    expect(PRESET_GYMS[0].levels).toHaveLength(3);
    expect(PRESET_GYMS[0].levels.map((l) => l.code)).toEqual(['B1', 'GF', 'L1']);

    expect(FLOOR_CATALOG).toHaveLength(11);
    expect(STATION_CATALOG).toHaveLength(31);

    for (const preset of PRESET_GYMS) {
      expect(preset.schemaVersion).toBe(GYM_SPEC_VERSION);
      const json = serializeGymSpec(preset);
      const parsed = parseGymSpecJson(json);
      expect(parsed.ok, `Preset ${preset.id} failed validation: ${!parsed.ok ? parsed.errors.join('; ') : ''}`).toBe(true);
      if (parsed.ok) {
        expect(parsed.gym).toEqual(preset);
      }

      const defaultLevel = getDefaultLevel(preset);
      expect(defaultLevel.elevation).toBe(0);
      const scene = toGymScene(preset);
      expect(scene.levelId).toBe(defaultLevel.id);
      expect(scene.stations).toEqual(defaultLevel.stations);

      // No two stations share coordinates on the same level.
      for (const level of preset.levels) {
        const coords = new Set<string>();
        for (const station of level.stations) {
          const key = `${station.x},${station.y}`;
          expect(coords.has(key), `Duplicate coords ${key} in ${preset.id}:${level.id}`).toBe(false);
          coords.add(key);
        }
      }
    }
  });

  it('rejects legacy v1 schemas, missing levels, invalid rooms/walls/doors/connectors, and cross-level duplicate station IDs', () => {
    const legacyV1 = parseGymSpec({
      schemaVersion: 'hevy-gym/v1',
      id: 'old-gym',
      name: 'Old Gym',
      grid: { width: 8, height: 8, defaultFloor: 'rubber' },
      floors: [],
      stations: [],
    });
    expect(legacyV1.ok).toBe(false);

    const invalid = parseGymSpec({
      schemaVersion: GYM_SPEC_VERSION,
      id: 'bad-multi',
      name: 'Bad Multi',
      levels: [
        {
          id: 'gf',
          code: 'GF',
          name: 'Ground',
          elevation: 0,
          grid: { width: 8, height: 8, defaultFloor: 'rubber' },
          floors: [{ x: 99, y: 0, kind: 'lava' }],
          rooms: [{ id: 'r1', name: 'Bad', kind: 'strength', x: 6, y: 0, width: 5, height: 2 }],
          walls: [{ x1: 2, y1: 2, x2: 2, y2: 2, kind: 'solid' }],
          doors: [{ x: 8, y: 2, orientation: 'h', kind: 'swing' }],
          connectors: [{ id: 'c1', kind: 'stairs', x: 1, y: 1, connectsLevels: ['missing-floor'] }],
          stations: [{ id: 'dup-station', kind: 'power_rack', x: 1, y: 1, rotation: 0 }],
        },
        {
          id: 'l1',
          code: 'L1',
          name: 'Upper',
          elevation: 1,
          grid: { width: 8, height: 8, defaultFloor: 'rubber' },
          floors: [],
          stations: [{ id: 'dup-station', kind: 'bench_press', x: 2, y: 2, rotation: 0 }],
        },
      ],
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.errors.some((e) => e.includes('Duplicate station id "dup-station"'))).toBe(true);
      expect(invalid.errors.some((e) => e.includes('unknown level "missing-floor"'))).toBe(true);
      expect(invalid.errors.length).toBeGreaterThanOrEqual(6);
    }
  });

  it('rejects malformed JSON cleanly', () => {
    const result = parseGymSpecJson('{ bad json');
    expect(result.ok).toBe(false);
  });

  it('preserves optional rooms, walls, doors, connectors, amenities, and hevyBinding metadata', () => {
    const parsed = parseGymSpec({
      schemaVersion: GYM_SPEC_VERSION,
      id: 'binding-test',
      name: 'Binding Test',
      createdAt: '2026-12-29T00:00:00.000Z',
      updatedAt: '2026-12-29T00:00:00.000Z',
      amenities: ['Lap Pool', 'Sauna'],
      levels: [
        {
          id: 'gf',
          code: 'GF',
          name: 'Main Floor',
          elevation: 0,
          grid: { width: 8, height: 8, defaultFloor: 'rubber' },
          floors: [{ x: 1, y: 1, kind: 'pool_deck' }],
          rooms: [{ id: 'rm-1', name: 'Strength', kind: 'strength', x: 0, y: 0, width: 8, height: 8 }],
          walls: [{ id: 'w-1', x1: 4, y1: 0, x2: 4, y2: 8, kind: 'glass' }],
          doors: [{ id: 'd-1', x: 4, y: 4, orientation: 'v', kind: 'swing', swingDir: 1 }],
          connectors: [{ id: 'st-1', kind: 'stairs', x: 7, y: 7, connectsLevels: ['l1'], label: 'Stair' }],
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
        },
        {
          id: 'l1',
          code: 'L1',
          name: 'Mezzanine',
          elevation: 1,
          grid: { width: 8, height: 8, defaultFloor: 'rubber' },
          floors: [],
          connectors: [{ id: 'st-2', kind: 'stairs', x: 7, y: 7, connectsLevels: ['gf'], label: 'Stair' }],
          stations: [{ id: 'bike-a', kind: 'bike_erg', x: 2, y: 2, rotation: 0 }],
        },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(getAllStations(parsed.gym)).toHaveLength(2);
      expect(parsed.gym.levels[0]?.stations[0]?.hevyBinding?.templateIds).toEqual([
        'tpl-squat-barbell',
      ]);
      expect(parsed.gym.amenities).toEqual(['Lap Pool', 'Sauna']);
    }
  });
});
