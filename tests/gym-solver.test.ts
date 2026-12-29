import { describe, expect, it } from 'vitest';
import {
  analyzeWorkoutEquipmentDemand,
  buildGymTopologyPrompt,
  parseTopologyProposal,
  solveGymLayoutFromWorkouts,
} from '@/lib/gym/layoutSolver';
import { findGridPath, findMultiFloorRoute, findStationStandTile } from '@/lib/gym/pathfinding';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { getAllStations, parseGymSpec, serializeGymSpec } from '@/lib/gym/schema';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';

describe('Gym layout solver & walkthrough topology extractor', () => {
  const snapshot = buildDemoSnapshot();

  it('analyzes workout equipment demand, co-occurrences, and unmatched exercises', () => {
    const report = analyzeWorkoutEquipmentDemand(snapshot.workouts, snapshot.exerciseTemplates);

    expect(report.totalWorkouts).toBe(snapshot.workouts.length);
    expect(report.totalSets).toBeGreaterThan(100);
    expect(report.totalTonnageKg).toBeGreaterThan(10_000);
    expect(report.demands.length).toBeGreaterThanOrEqual(8);
    expect(report.unmatchedExercises).toHaveLength(0);

    const benchDemand = report.demands.find((d) => d.kind === 'bench_press');
    expect(benchDemand).toBeDefined();
    expect(benchDemand!.visits).toBeGreaterThanOrEqual(6);
    expect(benchDemand!.workingSets).toBeGreaterThan(15);

    // Upper Strength A supersets Bench Press + Seated Cable Row
    const benchCableEdge = report.coOccurrences.find(
      (e) =>
        (e.fromKind === 'bench_press' && e.toKind === 'cable_tower') ||
        (e.fromKind === 'cable_tower' && e.toKind === 'bench_press'),
    );
    expect(benchCableEdge).toBeDefined();
    expect(benchCableEdge!.supersetPairs).toBeGreaterThan(0);
    expect(benchCableEdge!.weight).toBeGreaterThan(benchCableEdge!.transitions);

    // Unmatched exercises are reported cleanly
    const weirdWorkout = {
      ...snapshot.workouts[0],
      exercises: [
        {
          index: 0,
          title: 'Underwater Basket Weave',
          exercise_template_id: 'tpl-unknown-custom',
          sets: [],
        },
      ],
    };
    const weirdReport = analyzeWorkoutEquipmentDemand([weirdWorkout], snapshot.exerciseTemplates);
    expect(weirdReport.unmatchedExercises).toHaveLength(1);
    expect(weirdReport.unmatchedExercises[0].templateId).toBe('tpl-unknown-custom');
  });

  it('auto-picks 1 floor for minimal home workouts and 3 floors for full commercial + pool workouts', () => {
    const homeWorkouts = snapshot.workouts.filter((w) => w.title.includes('Home Anchor'));
    const homeGym = solveGymLayoutFromWorkouts({
      workouts: homeWorkouts,
      templates: snapshot.exerciseTemplates,
      options: { name: 'Home Garage Solved' },
    });

    expect(parseGymSpec(homeGym).ok).toBe(true);
    expect(homeGym.levels).toHaveLength(1);
    expect(homeGym.levels[0].code).toBe('GF');

    const fullGym = solveGymLayoutFromWorkouts({
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      options: { name: 'Full Club Solved' },
    });

    expect(parseGymSpec(fullGym).ok).toBe(true);
    expect(fullGym.levels).toHaveLength(3);
    expect(fullGym.levels.map((l) => l.code)).toEqual(['B1', 'GF', 'L1']);

    // Determinism check: calling twice yields identical GymSpec
    const fullGymRepeat = solveGymLayoutFromWorkouts({
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      options: { name: 'Full Club Solved' },
    });
    expect(fullGymRepeat).toEqual(fullGym);
  });

  it('supports explicit floors: 1 | 2 | 3 with zero overlapping stations and reachable A* walkways', () => {
    for (const floors of [1, 2, 3] as const) {
      const gym = solveGymLayoutFromWorkouts({
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
        options: { floors, name: `Solved ${floors}F Club` },
      });

      const parsed = parseGymSpec(gym);
      expect(parsed.ok).toBe(true);
      expect(gym.levels).toHaveLength(floors);

      for (const level of gym.levels) {
        // Zero coordinate overlaps between stations on the same level
        const coords = new Set<string>();
        for (const st of level.stations) {
          const key = `${st.x},${st.y}`;
          expect(coords.has(key)).toBe(false);
          coords.add(key);
        }

        // Every equipment station stand tile is reachable via grid A* from level anchor
        const anchor = level.connectors?.[0]
          ? { x: level.connectors[0].x, y: level.connectors[0].y }
          : { x: Math.floor(level.grid.width / 2), y: level.grid.height - 1 };

        for (const st of level.stations) {
          const stand = findStationStandTile(level, st);
          const path = findGridPath(level, anchor, stand);
          expect(path[0]).toEqual(anchor);
          expect(path[path.length - 1]).toEqual(stand);
          // Path must be continuous orthogonal steps (not a fallback straight jump)
          for (let i = 1; i < path.length; i++) {
            const manhattan =
              Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y);
            expect(manhattan).toBe(1);
          }
        }
      }

      // Multi-floor gyms have working reciprocal connectors and routes between lowest and highest levels
      if (floors > 1) {
        const sorted = [...gym.levels].sort((a, b) => a.elevation - b.elevation);
        const low = sorted[0];
        const high = sorted[sorted.length - 1];
        const route = findMultiFloorRoute(
          gym,
          { levelId: low.id, x: low.connectors![0].x, y: low.connectors![0].y },
          { levelId: high.id, x: high.connectors![0].x, y: high.connectors![0].y },
        );
        expect(route.transitions.length).toBeGreaterThanOrEqual(floors - 1);
        expect(route.floorsClimbed).toBe(high.elevation - low.elevation);
      }
    }
  });

  it('places strongly co-occurring strength stations adjacently on GF', () => {
    const gym = solveGymLayoutFromWorkouts({
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
      options: { floors: 3 },
    });

    const gf = gym.levels.find((l) => l.id === 'gf')!;
    const bench = gf.stations.find((s) => s.kind === 'bench_press');
    const cable = gf.stations.find((s) => s.kind === 'cable_tower');
    expect(bench).toBeDefined();
    expect(cable).toBeDefined();
    const manhattan = Math.abs(bench!.x - cable!.x) + Math.abs(bench!.y - cable!.y);
    expect(manhattan).toBeLessThanOrEqual(6);
  });

  it('builds a copy-paste VLM topology extraction prompt bundle', () => {
    const bundle = buildGymTopologyPrompt({
      gymName: 'East London Barbell',
      floorsHint: 3,
      walkthroughNotes: 'Basement pool, ground racks, top cardio deck.',
      includeExampleJson: true,
    });

    expect(bundle.systemPrompt).toContain('0.1-beta');
    expect(bundle.userPrompt).toContain('East London Barbell');
    expect(bundle.userPrompt).toContain('Basement pool');
    expect(bundle.outputSchemaSummary).toContain('power_rack');
    expect(bundle.supportedStationKinds).toContain('lap_pool');
    expect(bundle.supportedFloorKinds).toContain('sauna_wood');
  });

  it('parses raw JSON, fenced JSON, and natural-language shorthand topology proposals', () => {
    // 1. Raw JSON round-trip
    const foundryJson = serializeGymSpec(PRESET_GYMS[0]);
    const rawResult = parseTopologyProposal(foundryJson);
    expect(rawResult.ok).toBe(true);
    if (rawResult.ok) {
      expect(rawResult.source).toBe('json');
      expect(rawResult.gym.id).toBe(PRESET_GYMS[0].id);
      expect(rawResult.gym.levels).toHaveLength(3);
    }

    // 2. Fenced JSON block
    const fencedResult = parseTopologyProposal(`Here is the extracted spec:\n\`\`\`json\n${foundryJson}\n\`\`\``);
    expect(fencedResult.ok).toBe(true);
    if (fencedResult.ok) {
      expect(fencedResult.source).toBe('json');
      expect(fencedResult.gym.name).toBe(PRESET_GYMS[0].name);
    }

    // 3. Natural-language shorthand multi-floor description
    const shorthand =
      '3 floors: basement 25m pool and sauna, ground 3 power racks, deadlift platform, benches, turf, upper 4 treadmills and 2 rowers';
    const shortResult = parseTopologyProposal(shorthand);
    expect(shortResult.ok).toBe(true);
    if (shortResult.ok) {
      expect(shortResult.source).toBe('shorthand');
      expect(parseGymSpec(shortResult.gym).ok).toBe(true);
      expect(shortResult.gym.levels.map((l) => l.code)).toEqual(['B1', 'GF', 'L1']);

      const allStations = getAllStations(shortResult.gym);
      const racks = allStations.filter((e) => e.level.code === 'GF' && e.station.kind === 'power_rack');
      const treadmills = allStations.filter((e) => e.level.code === 'L1' && e.station.kind === 'treadmill');
      const rowers = allStations.filter((e) => e.level.code === 'L1' && e.station.kind === 'rowing_machine');
      const pools = allStations.filter((e) => e.level.code === 'B1' && e.station.kind === 'lap_pool');
      const saunas = allStations.filter((e) => e.level.code === 'B1' && e.station.kind === 'sauna_bench');

      expect(racks).toHaveLength(3);
      expect(treadmills).toHaveLength(4);
      expect(rowers).toHaveLength(2);
      expect(pools.length).toBeGreaterThanOrEqual(1);
      expect(saunas.length).toBeGreaterThanOrEqual(1);
    }

    // 4. Rejects empty / nonsensical / malformed JSON proposals cleanly
    expect(parseTopologyProposal('').ok).toBe(false);
    expect(parseTopologyProposal('{"schemaVersion": "0.1-beta", "id": ""}').ok).toBe(false);
    expect(parseTopologyProposal('just some unrelated weather text').ok).toBe(false);
  });
});
