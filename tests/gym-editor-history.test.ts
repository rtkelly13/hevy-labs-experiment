import { describe, expect, it } from 'vitest';
import {
  addConnectorToLevel,
  addDoorToLevel,
  addGymLevel,
  addRoomToLevel,
  addWallToLevel,
  canRedo,
  canUndo,
  createEditorHistory,
  EDITOR_HISTORY_MAX_ENTRIES,
  pinExerciseTemplateToStation,
  pushHistory,
  redoHistory,
  removeGymLevel,
  removeLastWallFromLevel,
  undoHistory,
  unpinExerciseTemplateFromStation,
} from '@/lib/gym/editorHistory';
import { GYM_SPEC_VERSION, parseGymSpec, type GymSpec } from '@/lib/gym/schema';

function makeStarterGym(): GymSpec {
  return {
    schemaVersion: GYM_SPEC_VERSION,
    id: 'test-club',
    name: 'Test Athletic Club',
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    levels: [
      {
        id: 'gf',
        code: 'GF',
        name: 'Main Floor',
        elevation: 0,
        grid: { width: 12, height: 10, defaultFloor: 'rubber' },
        floors: [],
        stations: [
          {
            id: 'rack-1',
            kind: 'power_rack',
            x: 1,
            y: 1,
            rotation: 0,
            label: 'Power Rack #1',
          },
          {
            id: 'bench-1',
            kind: 'bench_press',
            x: 3,
            y: 1,
            rotation: 0,
            label: 'Flat Bench #1',
            hevyBinding: {
              keywords: ['flat bench'],
            },
          },
        ],
      },
    ],
  };
}

describe('editorHistory undo/redo stack', () => {
  it('initializes with empty past/future and handles no-op undo/redo', () => {
    const initial = makeStarterGym();
    const state = createEditorHistory(initial);

    expect(state.present).toBe(initial);
    expect(canUndo(state)).toBe(false);
    expect(canRedo(state)).toBe(false);
    expect(undoHistory(state)).toBe(state);
    expect(redoHistory(state)).toBe(state);
  });

  it('pushes immutable edits, undoes, redoes, and clears redo branch on new edit', () => {
    const g0 = makeStarterGym();
    const g1 = { ...g0, name: 'Edit 1' };
    const g2 = { ...g0, name: 'Edit 2' };
    const g3 = { ...g0, name: 'Branch Edit' };

    let state = createEditorHistory(g0);
    state = pushHistory(state, g1);
    state = pushHistory(state, g2);

    expect(canUndo(state)).toBe(true);
    expect(canRedo(state)).toBe(false);
    expect(state.present.name).toBe('Edit 2');

    state = undoHistory(state);
    expect(state.present.name).toBe('Edit 1');
    expect(canRedo(state)).toBe(true);

    state = redoHistory(state);
    expect(state.present.name).toBe('Edit 2');
    expect(canRedo(state)).toBe(false);

    state = undoHistory(state);
    state = pushHistory(state, g3);
    expect(state.present.name).toBe('Branch Edit');
    expect(canRedo(state)).toBe(false);
    expect(state.past.map((g) => g.name)).toEqual(['Test Athletic Club', 'Edit 1']);
  });

  it('ignores pushing identical reference and caps history at 40 entries', () => {
    const base = makeStarterGym();
    let state = createEditorHistory(base);
    expect(pushHistory(state, base)).toBe(state);

    for (let i = 1; i <= 55; i++) {
      state = pushHistory(state, { ...base, name: `Rev ${i}` });
    }

    expect(EDITOR_HISTORY_MAX_ENTRIES).toBe(40);
    expect(state.past).toHaveLength(40);
    expect(state.present.name).toBe('Rev 55');
    expect(state.past[0].name).toBe('Rev 15');

    let undoCount = 0;
    while (canUndo(state)) {
      state = undoHistory(state);
      undoCount += 1;
    }
    expect(undoCount).toBe(40);
    expect(state.present.name).toBe('Rev 15');
  });
});

describe('multi-floor GymSpec mutations', () => {
  it('adds B1 and L1 with reciprocal stairs connectors and passes parseGymSpec', () => {
    const start = makeStarterGym();
    const withB1 = addGymLevel(start, {
      code: 'B1',
      name: 'Pool & Wellness',
      elevation: -1,
      width: 12,
      height: 10,
      defaultFloor: 'pool_deck',
    });

    const parsedB1 = parseGymSpec(withB1);
    expect(parsedB1.ok).toBe(true);
    expect(withB1.levels.map((l) => l.code)).toEqual(['B1', 'GF']);

    const b1 = withB1.levels.find((l) => l.code === 'B1');
    const gf = withB1.levels.find((l) => l.code === 'GF');
    expect(b1?.connectors?.[0].kind).toBe('stairs');
    expect(b1?.connectors?.[0].connectsLevels).toContain('gf');
    expect(gf?.connectors?.[0].connectsLevels).toContain(b1?.id);

    const withL1 = addGymLevel(withB1, {
      code: 'L1',
      name: 'Cardio Mezzanine',
      elevation: 1,
      width: 12,
      height: 10,
      defaultFloor: 'rubber',
    });
    const parsedL1 = parseGymSpec(withL1);
    expect(parsedL1.ok).toBe(true);
    expect(withL1.levels.map((l) => l.code)).toEqual(['B1', 'GF', 'L1']);

    const gfAfterL1 = withL1.levels.find((l) => l.id === 'gf');
    const l1 = withL1.levels.find((l) => l.code === 'L1');
    expect(gfAfterL1?.connectors?.[0].connectsLevels).toEqual(
      expect.arrayContaining([b1?.id, l1?.id]),
    );
    expect(l1?.connectors?.[0].connectsLevels).toEqual(['gf']);
    // Original gym remains untouched
    expect(start.levels).toHaveLength(1);
  });

  it('refuses removing the only level and cleans dangling connectors when removing a floor', () => {
    const single = makeStarterGym();
    expect(removeGymLevel(single, 'gf')).toBe(single);

    const twoFloor = addGymLevel(single, {
      code: 'L1',
      name: 'Upper Floor',
      elevation: 1,
      defaultFloor: 'rubber',
    });
    const l1Id = twoFloor.levels.find((l) => l.code === 'L1')!.id;

    const backToOne = removeGymLevel(twoFloor, l1Id);
    expect(backToOne.levels).toHaveLength(1);
    expect(backToOne.levels[0].connectors).toBeUndefined();
    expect(parseGymSpec(backToOne).ok).toBe(true);
  });
});

describe('architectural level mutations (walls, doors, rooms, connectors)', () => {
  it('adds and removes walls while rejecting zero-length or out-of-bounds segments', () => {
    const gym = makeStarterGym();
    const zeroLen = addWallToLevel(gym, 'gf', { x1: 2, y1: 2, x2: 2, y2: 2, kind: 'solid' });
    expect(zeroLen).toBe(gym);

    const outOfBounds = addWallToLevel(gym, 'gf', { x1: 0, y1: 0, x2: 20, y2: 0, kind: 'glass' });
    expect(outOfBounds).toBe(gym);

    const withOne = addWallToLevel(gym, 'gf', { x1: 0, y1: 6, x2: 8, y2: 6, kind: 'glass' });
    const withTwo = addWallToLevel(withOne, 'gf', { x1: 8, y1: 0, x2: 8, y2: 6, kind: 'wet' });
    expect(withTwo.levels[0].walls).toHaveLength(2);
    expect(parseGymSpec(withTwo).ok).toBe(true);

    const afterUndoWall = removeLastWallFromLevel(withTwo, 'gf');
    expect(afterUndoWall.levels[0].walls).toHaveLength(1);
    expect(afterUndoWall.levels[0].walls?.[0].kind).toBe('glass');
    expect(parseGymSpec(afterUndoWall).ok).toBe(true);
  });

  it('adds doors and rooms with strict grid validation', () => {
    const gym = makeStarterGym();
    const badDoor = addDoorToLevel(gym, 'gf', {
      x: 12,
      y: 5,
      orientation: 'h',
      kind: 'swing',
    });
    expect(badDoor).toBe(gym);

    const withDoor = addDoorToLevel(gym, 'gf', {
      x: 5,
      y: 6,
      orientation: 'h',
      kind: 'turnstile',
    });
    expect(withDoor.levels[0].doors).toHaveLength(1);
    expect(parseGymSpec(withDoor).ok).toBe(true);

    const badRoom = addRoomToLevel(withDoor, 'gf', {
      name: 'Oversized Room',
      kind: 'strength',
      x: 10,
      y: 0,
      width: 4,
      height: 4,
    });
    expect(badRoom).toBe(withDoor);

    const withRoom = addRoomToLevel(withDoor, 'gf', {
      name: 'Strength Hall',
      kind: 'strength',
      x: 0,
      y: 0,
      width: 8,
      height: 6,
    });
    expect(withRoom.levels[0].rooms).toHaveLength(1);
    expect(parseGymSpec(withRoom).ok).toBe(true);
  });

  it('adds connectors only when valid target levels exist', () => {
    const single = makeStarterGym();
    const invalidConn = addConnectorToLevel(single, 'gf', {
      kind: 'elevator',
      x: 10,
      y: 8,
      connectsLevels: ['nonexistent', 'gf'],
    });
    expect(invalidConn).toBe(single);

    const multi = addGymLevel(single, {
      code: 'L1',
      name: 'Mezzanine',
      elevation: 1,
    });
    const l1Id = multi.levels.find((l) => l.code === 'L1')!.id;

    const withLift = addConnectorToLevel(multi, 'gf', {
      kind: 'elevator',
      x: 11,
      y: 8,
      connectsLevels: [l1Id, 'missing', 'gf'],
      label: 'Club Lift',
    });
    const gf = withLift.levels.find((l) => l.id === 'gf')!;
    const lift = gf.connectors?.find((c) => c.kind === 'elevator');
    expect(lift).toBeDefined();
    expect(lift?.connectsLevels).toEqual([l1Id]);
    expect(parseGymSpec(withLift).ok).toBe(true);
  });
});

describe('station exercise template pinning and unpinning', () => {
  it('pins, transfers, deduplicates, and unpins templates cleanly', () => {
    const gym = makeStarterGym();

    const pinned = pinExerciseTemplateToStation(gym, 'rack-1', 'tpl-squat');
    expect(pinned.levels[0].stations[0].hevyBinding?.templateIds).toEqual(['tpl-squat']);
    expect(parseGymSpec(pinned).ok).toBe(true);

    // Deduplicates repeated pin on same station
    expect(pinExerciseTemplateToStation(pinned, 'rack-1', 'tpl-squat')).toBe(pinned);

    // Transfers pin when pinned to another station, preserving existing keywords
    const transferred = pinExerciseTemplateToStation(pinned, 'bench-1', 'tpl-squat');
    expect(transferred.levels[0].stations[0].hevyBinding).toBeUndefined();
    expect(transferred.levels[0].stations[1].hevyBinding).toEqual({
      keywords: ['flat bench'],
      templateIds: ['tpl-squat'],
    });
    expect(parseGymSpec(transferred).ok).toBe(true);

    // Unpinning removes templateIds while keeping keywords intact
    const unpinned = unpinExerciseTemplateFromStation(transferred, 'bench-1', 'tpl-squat');
    expect(unpinned.levels[0].stations[1].hevyBinding).toEqual({
      keywords: ['flat bench'],
    });
    expect(parseGymSpec(unpinned).ok).toBe(true);

    // Unpinning non-existent template is a no-op
    expect(unpinExerciseTemplateFromStation(unpinned, 'bench-1', 'tpl-unknown')).toBe(unpinned);
  });
});
