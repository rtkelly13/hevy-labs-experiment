import { MACHINE_ARCHETYPE_BY_ID, MACHINE_ARCHETYPES } from './machineCatalog';
import { projectWorkoutsOntoGym } from './mapper';
import {
  GYM_SPEC_VERSION,
  type FloorKind,
  type GymDoor,
  type GymFloorTile,
  type GymLevel,
  type GymLevelConnector,
  type GymRoom,
  type GymSpec,
  type GymStation,
  type GymWallSegment,
  type SurroundingStyle,
  type WallStyle,
} from './schema';
import type { LabSnapshot } from '@/lib/hevy/types';

export type QuestionnaireLayoutShape = 'wide_club' | 'narrow_city' | 'warehouse_box' | 'compact_room';
export type QuestionnaireFloorPlan = 'single' | 'two_floor_pool_atrium' | 'two_floor_basement_strength' | 'three_floor_stacked';
export type QuestionnaireEntranceSide = 'south' | 'west' | 'east';

export interface GymQuestionnaireDraft {
  id: string;
  name: string;
  city: string;
  country: string;
  brand: string;
  lat: number;
  lng: number;
  layoutShape: QuestionnaireLayoutShape;
  floorPlan: QuestionnaireFloorPlan;
  surroundings: SurroundingStyle;
  wallStyle: WallStyle;
  entranceSide: QuestionnaireEntranceSide;
  hasPool: boolean;
  hasWhirlpool: boolean;
  hasSauna: boolean;
  hasSteamRoom: boolean;
  hasColdPlunge: boolean;
  hasSpinStudio: boolean;
  hasGroupStudio: boolean;
  hasTurfZone: boolean;
  hasCafeReception: boolean;
  rackCount: number;
  benchCount: number;
  cableCount: number;
  cardioCount: number;
  selectedMachines: string[];
}

export interface UkRegionalGymTemplate {
  id: string;
  name: string;
  regionLabel: string;
  archetypeTag: string;
  summary: string;
  draft: GymQuestionnaireDraft;
}

export const UK_REGIONAL_GYM_TEMPLATES: readonly UkRegionalGymTemplate[] = [
  {
    id: 'village-gym-liverpool',
    name: 'Village Gym Liverpool',
    regionLabel: 'Whiston, Merseyside · Suburban Hotel Club',
    archetypeTag: '2F Pool Atrium Overlook',
    summary:
      'GF 23m heated pool, whirlpool spa, sauna, steam room, wristband lockers, spin & fitness studios; L1 bright open-plan strength, fixed resistance, functional turf & cardio floor overlooking the pool below.',
    draft: {
      id: 'custom-village-gym-liverpool',
      name: 'Village Gym Liverpool',
      city: 'Liverpool (Whiston)',
      country: 'United Kingdom',
      brand: 'Village Gym',
      lat: 53.4176,
      lng: -2.7972,
      layoutShape: 'wide_club',
      floorPlan: 'two_floor_pool_atrium',
      surroundings: 'retail_carpark',
      wallStyle: 'plaster',
      entranceSide: 'south',
      hasPool: true,
      hasWhirlpool: true,
      hasSauna: true,
      hasSteamRoom: true,
      hasColdPlunge: false,
      hasSpinStudio: true,
      hasGroupStudio: true,
      hasTurfZone: true,
      hasCafeReception: true,
      rackCount: 3,
      benchCount: 3,
      cableCount: 2,
      cardioCount: 6,
      selectedMachines: [
        'power_rack',
        'smith_machine',
        'flat_bench_press',
        'adjustable_db_bench',
        'dumbbell_rack_light',
        'dumbbell_rack_heavy',
        'horizontal_leg_press',
        'leg_extension_machine',
        'seated_leg_curl',
        'hip_abductor_adductor',
        'pin_chest_press',
        'pec_deck_rear_delt',
        'pin_shoulder_press',
        'assisted_dip_pullup',
        'lat_pulldown_stack',
        'pin_seated_row',
        'seated_cable_row',
        'dual_cable_crossover',
        'functional_trainer',
        'kettlebell_sled_bay',
        'mobility_mat_zone',
        'commercial_treadmill',
        'curved_sprint_treadmill',
        'concept2_row_erg',
        'elliptical_cross_trainer',
        'stair_climber',
        'spin_studio_bike',
      ],
    },
  },
  {
    id: 'manchester-nq-vault',
    name: 'Northern Quarter Vault Barbell',
    regionLabel: 'Manchester City Centre · Heritage Vault',
    archetypeTag: '2F Subterranean Iron',
    summary:
      'Deep narrow Victorian brick unit: GF reception, turf conditioning & lockers above a B1 vaulted heavy barbell, pendulum/hack squat, and plate-loaded strength basement.',
    draft: {
      id: 'custom-manchester-nq-vault',
      name: 'Northern Quarter Vault Barbell',
      city: 'Manchester',
      country: 'United Kingdom',
      brand: 'Independent Vault',
      lat: 53.4839,
      lng: -2.2364,
      layoutShape: 'narrow_city',
      floorPlan: 'two_floor_basement_strength',
      surroundings: 'city_street',
      wallStyle: 'brick',
      entranceSide: 'south',
      hasPool: false,
      hasWhirlpool: false,
      hasSauna: false,
      hasSteamRoom: false,
      hasColdPlunge: false,
      hasSpinStudio: false,
      hasGroupStudio: false,
      hasTurfZone: true,
      hasCafeReception: true,
      rackCount: 5,
      benchCount: 4,
      cableCount: 2,
      cardioCount: 3,
      selectedMachines: [
        'power_rack',
        'half_rack_platform',
        'deadlift_platform',
        'flat_bench_press',
        'incline_bench_press',
        'dumbbell_rack_light',
        'dumbbell_rack_heavy',
        'ez_bar_preacher_bench',
        'leg_press_45',
        'pendulum_squat',
        'hack_squat_machine',
        'belt_squat_machine',
        'lying_leg_curl',
        'hip_thrust_machine',
        'seated_calf_raise',
        'plate_chest_press',
        'plate_incline_press',
        'plate_shoulder_press',
        'chest_supported_tbar',
        'iso_lateral_row',
        'iso_lat_pulldown',
        'dual_cable_crossover',
        'calisthenics_rig',
        'kettlebell_sled_bay',
        'air_bike_erg',
        'concept2_row_erg',
        'ski_erg_station',
      ],
    },
  },
  {
    id: 'bristol-harbourside-247',
    name: 'Harbourside Big-Box 24/7',
    regionLabel: 'Bristol Retail Park · Open Warehouse',
    archetypeTag: '1F High-Density Warehouse',
    summary:
      'Expansive single-level retail-park span with a 6-rack free-weight wall, dense pin- and plate-loaded machine islands, central sprint turf, and long front cardio rows.',
    draft: {
      id: 'custom-bristol-harbourside-247',
      name: 'Harbourside Big-Box 24/7',
      city: 'Bristol',
      country: 'United Kingdom',
      brand: '24/7 Big-Box',
      lat: 51.4486,
      lng: -2.6012,
      layoutShape: 'warehouse_box',
      floorPlan: 'single',
      surroundings: 'retail_carpark',
      wallStyle: 'concrete',
      entranceSide: 'south',
      hasPool: false,
      hasWhirlpool: false,
      hasSauna: false,
      hasSteamRoom: false,
      hasColdPlunge: false,
      hasSpinStudio: true,
      hasGroupStudio: false,
      hasTurfZone: true,
      hasCafeReception: false,
      rackCount: 4,
      benchCount: 4,
      cableCount: 3,
      cardioCount: 6,
      selectedMachines: [
        'power_rack',
        'deadlift_platform',
        'smith_machine',
        'flat_bench_press',
        'adjustable_db_bench',
        'dumbbell_rack_light',
        'dumbbell_rack_heavy',
        'leg_press_45',
        'hack_squat_machine',
        'leg_extension_machine',
        'seated_leg_curl',
        'hip_thrust_machine',
        'standing_calf_raise',
        'pin_chest_press',
        'pec_deck_rear_delt',
        'lateral_raise_machine',
        'assisted_dip_pullup',
        'lat_pulldown_stack',
        'seated_cable_row',
        'machine_bicep_curl',
        'multi_jungle_4stack',
        'functional_trainer',
        'ab_crunch_machine',
        'commercial_treadmill',
        'stair_climber',
        'concept2_row_erg',
        'bike_erg_upright',
        'spin_studio_bike',
      ],
    },
  },
  {
    id: 'edinburgh-stockbridge-thermal',
    name: 'Stockbridge Thermal & Strength',
    regionLabel: 'Edinburgh · Stone Courtyard Club',
    archetypeTag: '3F Boutique & Contrast',
    summary:
      'Stacked neighbourhood architectural club: B1 lap pool, cedar sauna & cold plunge contrast suite, GF barbell & dumbbell hall with espresso desk, L1 erg & mobility mezzanine.',
    draft: {
      id: 'custom-edinburgh-stockbridge-thermal',
      name: 'Stockbridge Thermal & Strength',
      city: 'Edinburgh',
      country: 'United Kingdom',
      brand: 'Independent Boutique',
      lat: 55.9583,
      lng: -3.2089,
      layoutShape: 'wide_club',
      floorPlan: 'three_floor_stacked',
      surroundings: 'suburban_garden',
      wallStyle: 'wood_panel',
      entranceSide: 'south',
      hasPool: true,
      hasWhirlpool: false,
      hasSauna: true,
      hasSteamRoom: false,
      hasColdPlunge: true,
      hasSpinStudio: false,
      hasGroupStudio: true,
      hasTurfZone: true,
      hasCafeReception: true,
      rackCount: 3,
      benchCount: 2,
      cableCount: 2,
      cardioCount: 5,
      selectedMachines: [
        'half_rack_platform',
        'deadlift_platform',
        'flat_bench_press',
        'adjustable_db_bench',
        'dumbbell_rack_light',
        'dumbbell_rack_heavy',
        'leg_press_45',
        'glute_ham_developer',
        'reverse_hyper',
        'pec_deck_rear_delt',
        'lat_pulldown_stack',
        'chest_supported_tbar',
        'dual_cable_crossover',
        'calisthenics_rig',
        'kettlebell_sled_bay',
        'mobility_mat_zone',
        'curved_sprint_treadmill',
        'concept2_row_erg',
        'ski_erg_station',
        'bike_erg_upright',
      ],
    },
  },
  {
    id: 'birmingham-colmore-express',
    name: 'Colmore Row City Express',
    regionLabel: 'Birmingham City Centre · Compact Hotel Room',
    archetypeTag: '1F Travel Porting Stress-Test',
    summary:
      'Tight 9×7 city-centre hotel gym (dumbbells, 1 functional trainer, 1 adjustable bench, 2 treadmills, 1 RowErg) — ideal for testing Cross-Gym Routine Porting swaps.',
    draft: {
      id: 'custom-birmingham-colmore-express',
      name: 'Colmore Row City Express',
      city: 'Birmingham',
      country: 'United Kingdom',
      brand: 'City Hotel Express',
      lat: 52.4814,
      lng: -1.8998,
      layoutShape: 'compact_room',
      floorPlan: 'single',
      surroundings: 'city_street',
      wallStyle: 'slate',
      entranceSide: 'south',
      hasPool: false,
      hasWhirlpool: false,
      hasSauna: false,
      hasSteamRoom: false,
      hasColdPlunge: false,
      hasSpinStudio: false,
      hasGroupStudio: false,
      hasTurfZone: false,
      hasCafeReception: false,
      rackCount: 0,
      benchCount: 1,
      cableCount: 1,
      cardioCount: 3,
      selectedMachines: [
        'adjustable_db_bench',
        'dumbbell_rack_light',
        'functional_trainer',
        'kettlebell_sled_bay',
        'mobility_mat_zone',
        'commercial_treadmill',
        'concept2_row_erg',
      ],
    },
  },
];

function fillRect(x0: number, y0: number, x1: number, y1: number, kind: FloorKind): GymFloorTile[] {
  const out: GymFloorTile[] = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      out.push({ x, y, kind });
    }
  }
  return out;
}

function dimensionsForShape(shape: QuestionnaireLayoutShape): { width: number; height: number } {
  switch (shape) {
    case 'warehouse_box':
      return { width: 16, height: 11 };
    case 'narrow_city':
      return { width: 11, height: 13 };
    case 'compact_room':
      return { width: 9, height: 7 };
    case 'wide_club':
    default:
      return { width: 14, height: 10 };
  }
}

interface PlacementCursor {
  prefix: string;
  occupied: Set<string>;
  stations: GymStation[];
  seq: number;
}

function makeCursor(prefix: string): PlacementCursor {
  return { prefix, occupied: new Set(), stations: [], seq: 1 };
}

function placeInRect(
  cursor: PlacementCursor,
  rect: { x0: number; y0: number; x1: number; y1: number },
  spec: {
    kind: GymStation['kind'];
    label: string;
    machineArchetype?: string;
    variant?: GymStation['variant'];
    rotation?: GymStation['rotation'];
    keywords?: readonly string[];
  },
  stepX = 2,
  stepY = 2,
): boolean {
  for (let y = rect.y0; y <= rect.y1; y += stepY) {
    for (let x = rect.x0; x <= rect.x1; x += stepX) {
      const key = `${x},${y}`;
      if (cursor.occupied.has(key)) continue;
      cursor.occupied.add(key);
      cursor.stations.push({
        id: `${cursor.prefix}-st-${cursor.seq++}`,
        kind: spec.kind,
        x,
        y,
        rotation: spec.rotation ?? 0,
        label: spec.label,
        variant: spec.variant ?? 'pro_steel',
        machineArchetype: spec.machineArchetype,
        hevyBinding: spec.keywords ? { keywords: [...spec.keywords] } : undefined,
      });
      return true;
    }
  }
  // Fallback dense 1x1 scan if spaced grid is full
  for (let y = rect.y0; y <= rect.y1; y += 1) {
    for (let x = rect.x0; x <= rect.x1; x += 1) {
      const key = `${x},${y}`;
      if (cursor.occupied.has(key)) continue;
      cursor.occupied.add(key);
      cursor.stations.push({
        id: `${cursor.prefix}-st-${cursor.seq++}`,
        kind: spec.kind,
        x,
        y,
        rotation: spec.rotation ?? 0,
        label: spec.label,
        variant: spec.variant ?? 'pro_steel',
        machineArchetype: spec.machineArchetype,
        hevyBinding: spec.keywords ? { keywords: [...spec.keywords] } : undefined,
      });
      return true;
    }
  }
  return false;
}

function buildSelectedMachineSpecs(draft: GymQuestionnaireDraft) {
  const chosen = draft.selectedMachines
    .map((id) => MACHINE_ARCHETYPE_BY_ID[id])
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  const strengthMachines = chosen.filter(
    (m) =>
      m.group === 'lower_machines' ||
      m.group === 'upper_push' ||
      m.group === 'upper_pull' ||
      m.group === 'barbell_racks',
  );
  const functionalMachines = chosen.filter((m) => m.group === 'cables_functional');
  const cardioMachines = chosen.filter((m) => m.group === 'cardio_studios');
  return { strengthMachines, functionalMachines, cardioMachines };
}

function populateTrainingLevel(
  draft: GymQuestionnaireDraft,
  gridW: number,
  gridH: number,
  options: {
    id: string;
    code: string;
    name: string;
    elevation: number;
    voidRect?: { x0: number; y0: number; x1: number; y1: number };
    includeReception: boolean;
    includeCardio: boolean;
    includeStrength: boolean;
    connectors: GymLevelConnector[];
  },
): GymLevel {
  const cursor = makeCursor(options.id);
  for (const conn of options.connectors) {
    cursor.occupied.add(`${conn.x},${conn.y}`);
  }

  const floors: GymFloorTile[] = [];
  const rooms: GymRoom[] = [];
  const walls: GymWallSegment[] = [];
  const doors: GymDoor[] = [];

  if (options.voidRect) {
    const v = options.voidRect;
    floors.push(...fillRect(v.x0, v.y0, v.x1, v.y1, 'void'));
    for (let y = v.y0; y <= v.y1; y += 1) {
      for (let x = v.x0; x <= v.x1; x += 1) {
        cursor.occupied.add(`${x},${y}`);
      }
    }
    walls.push({ id: `${options.id}-void-e`, x1: v.x1 + 1, y1: v.y0, x2: v.x1 + 1, y2: v.y1 + 1, kind: 'glass' });
    walls.push({ id: `${options.id}-void-s`, x1: v.x0, y1: v.y1 + 1, x2: v.x1 + 1, y2: v.y1 + 1, kind: 'glass' });
  }

  const receptionBandY = options.includeReception ? Math.max(gridH - 3, 5) : gridH;
  if (options.includeReception) {
    floors.push(...fillRect(0, receptionBandY, gridW - 1, gridH - 1, 'tile'));
    rooms.push({
      id: `${options.id}-reception`,
      name: draft.hasCafeReception ? 'Reception & Club Café' : 'Entry & Lockers',
      kind: 'reception',
      x: 0,
      y: receptionBandY,
      width: Math.max(4, gridW - 4),
      height: gridH - receptionBandY,
    });
    walls.push({ id: `${options.id}-rec-n`, x1: 0, y1: receptionBandY, x2: gridW - 4, y2: receptionBandY, kind: 'glass' });
    doors.push({ id: `${options.id}-gate`, x: Math.min(4, gridW - 5), y: receptionBandY, orientation: 'h', kind: 'turnstile' });
    placeInRect(
      cursor,
      { x0: 1, y0: receptionBandY + 1, x1: 3, y1: gridH - 1 },
      { kind: 'front_desk', label: `${draft.name} Reception`, variant: 'wood_craft', rotation: 2 },
      1,
      1,
    );
    if (draft.hasCafeReception) {
      placeInRect(
        cursor,
        { x0: Math.min(5, gridW - 5), y0: receptionBandY + 1, x1: gridW - 4, y1: gridH - 1 },
        { kind: 'espresso_bar', label: 'Club Café Counter', variant: 'wood_craft', rotation: 2 },
        1,
        1,
      );
    } else {
      placeInRect(
        cursor,
        { x0: Math.min(5, gridW - 5), y0: receptionBandY + 1, x1: gridW - 4, y1: gridH - 1 },
        { kind: 'locker_bank', label: 'Day Lockers', variant: 'pro_steel', rotation: 2 },
        1,
        1,
      );
    }
  }

  const { strengthMachines, functionalMachines, cardioMachines } = buildSelectedMachineSpecs(draft);

  const usableMaxY = Math.max(3, receptionBandY - 1);
  const startX = options.voidRect ? Math.min(gridW - 4, options.voidRect.x1 + 2) : 0;

  // Oak platform strip for racks & deadlifts
  if (options.includeStrength && draft.rackCount > 0) {
    const rackSpanEnd = Math.min(gridW - 1, startX + Math.max(3, draft.rackCount * 2 - 1));
    floors.push(...fillRect(startX, 0, rackSpanEnd, Math.min(2, usableMaxY), 'wood'));
    for (let i = 0; i < draft.rackCount; i += 1) {
      placeInRect(
        cursor,
        { x0: startX, y0: 0, x1: rackSpanEnd, y1: Math.min(2, usableMaxY) },
        {
          kind: i === draft.rackCount - 1 && draft.selectedMachines.includes('deadlift_platform')
            ? 'deadlift_platform'
            : 'power_rack',
          label:
            i === draft.rackCount - 1 && draft.selectedMachines.includes('deadlift_platform')
              ? 'Olympic Deadlift Stage'
              : `Power Rack #${i + 1}`,
          machineArchetype:
            i === draft.rackCount - 1 && draft.selectedMachines.includes('deadlift_platform')
              ? 'deadlift_platform'
              : 'power_rack',
          variant: 'standard',
          keywords: ['squat', 'barbell', 'overhead press', 'deadlift'],
        },
        2,
        2,
      );
    }
  }

  // Turf functional wing on the east edge when enabled
  const turfStartX = draft.hasTurfZone && gridW >= 11 ? gridW - 4 : gridW;
  if (draft.hasTurfZone && turfStartX < gridW) {
    floors.push(...fillRect(turfStartX, 0, gridW - 1, usableMaxY, 'turf'));
    rooms.push({
      id: `${options.id}-turf`,
      name: 'Functional & Sprint Turf',
      kind: 'turf',
      x: turfStartX,
      y: 0,
      width: gridW - turfStartX,
      height: usableMaxY + 1,
    });
    for (const fm of functionalMachines.slice(0, 3)) {
      placeInRect(
        cursor,
        { x0: turfStartX + 1, y0: 1, x1: gridW - 1, y1: usableMaxY },
        {
          kind: fm.baseKind,
          label: fm.name,
          machineArchetype: fm.id,
          variant: 'stealth_black',
          keywords: fm.keywords,
        },
        2,
        2,
      );
    }
  }

  // Main Strength / Resistance room
  if (options.includeStrength) {
    const strengthMaxX = Math.max(startX + 2, turfStartX - 1);
    rooms.push({
      id: `${options.id}-strength`,
      name: options.voidRect ? 'Elevated Gym Floor (Pool Overlook)' : 'Main Strength & Resistance Hall',
      kind: 'strength',
      x: startX,
      y: 0,
      width: Math.max(3, strengthMaxX - startX + 1),
      height: usableMaxY + 1,
    });

    // Place benches
    for (let i = 0; i < draft.benchCount; i += 1) {
      placeInRect(
        cursor,
        { x0: 0, y0: Math.min(3, usableMaxY), x1: strengthMaxX, y1: usableMaxY },
        {
          kind: i === 0 ? 'bench_press' : 'incline_bench',
          label: i === 0 ? 'Competition Flat Bench' : `Adjustable Bench #${i}`,
          machineArchetype: i === 0 ? 'flat_bench_press' : 'adjustable_db_bench',
          variant: 'standard',
          keywords: ['bench press', 'dumbbell press', 'incline'],
        },
        2,
        2,
      );
    }

    // Place cables
    for (let i = 0; i < draft.cableCount; i += 1) {
      placeInRect(
        cursor,
        { x0: 0, y0: Math.min(2, usableMaxY), x1: strengthMaxX, y1: usableMaxY },
        {
          kind: i === 0 ? 'cable_crossover' : 'cable_tower',
          label: i === 0 ? 'Dual Cable Crossover' : 'Functional Cable Trainer',
          machineArchetype: i === 0 ? 'dual_cable_crossover' : 'functional_trainer',
          variant: 'pro_steel',
          keywords: ['cable', 'crossover', 'tricep pushdown', 'face pull', 'seated cable row'],
        },
        2,
        2,
      );
    }

    // Place selected catalog strength & lower-body machines (deduping basic racks/benches already placed)
    const remainingStrength = strengthMachines.filter(
      (m) =>
        m.id !== 'power_rack' &&
        m.id !== 'deadlift_platform' &&
        m.id !== 'flat_bench_press' &&
        m.id !== 'adjustable_db_bench',
    );
    for (const m of remainingStrength.slice(0, 12)) {
      placeInRect(
        cursor,
        { x0: 0, y0: Math.min(1, usableMaxY), x1: strengthMaxX, y1: usableMaxY },
        {
          kind: m.baseKind,
          label: m.name,
          machineArchetype: m.id,
          variant: m.loadMechanism === 'plate_loaded' ? 'standard' : 'pro_steel',
          keywords: m.keywords,
        },
        2,
        2,
      );
    }
  }

  // Cardio bank (either on this floor or dedicated L1 mezzanine)
  if (options.includeCardio && draft.cardioCount > 0) {
    const cardioRect = options.includeStrength
      ? { x0: 0, y0: Math.max(0, usableMaxY - 2), x1: Math.max(3, turfStartX - 1), y1: usableMaxY }
      : { x0: startX, y0: 0, x1: gridW - 1, y1: usableMaxY };

    if (!options.includeStrength) {
      rooms.push({
        id: `${options.id}-cardio`,
        name: 'Cardio & Erg Deck',
        kind: 'cardio',
        x: startX,
        y: 0,
        width: gridW - startX,
        height: usableMaxY + 1,
      });
    }

    const pool = cardioMachines.length > 0
      ? cardioMachines
      : [MACHINE_ARCHETYPE_BY_ID.commercial_treadmill, MACHINE_ARCHETYPE_BY_ID.concept2_row_erg];
    for (let i = 0; i < draft.cardioCount; i += 1) {
      const pick = pool[i % pool.length];
      placeInRect(
        cursor,
        cardioRect,
        {
          kind: pick.baseKind,
          label: `${pick.name} #${i + 1}`,
          machineArchetype: pick.id,
          variant: 'stealth_black',
          keywords: pick.keywords,
        },
        2,
        2,
      );
    }
  }

  // Always include hydration
  placeInRect(
    cursor,
    { x0: 0, y0: 0, x1: gridW - 1, y1: gridH - 1 },
    { kind: 'water_cooler', label: 'Chilled Hydration', variant: 'boutique_teal' },
    1,
    1,
  );

  return {
    id: options.id,
    code: options.code,
    name: options.name,
    elevation: options.elevation,
    grid: { width: gridW, height: gridH, defaultFloor: 'rubber' },
    floors,
    rooms,
    walls,
    doors,
    connectors: options.connectors,
    stations: cursor.stations,
  };
}

function buildWetWellnessLevel(
  draft: GymQuestionnaireDraft,
  gridW: number,
  gridH: number,
  options: {
    id: string;
    code: string;
    name: string;
    elevation: number;
    includeReceptionAndStudios: boolean;
    connectors: GymLevelConnector[];
  },
): GymLevel {
  const cursor = makeCursor(options.id);
  for (const conn of options.connectors) {
    cursor.occupied.add(`${conn.x},${conn.y}`);
  }

  const floors: GymFloorTile[] = [];
  const rooms: GymRoom[] = [];
  const walls: GymWallSegment[] = [];
  const doors: GymDoor[] = [];

  const splitX = Math.max(7, Math.floor(gridW * 0.62));
  const poolBottomY = Math.max(4, Math.floor(gridH * 0.52));

  // Pool wing
  if (draft.hasPool) {
    floors.push(...fillRect(1, 1, splitX - 2, poolBottomY - 1, 'pool_water'));
    rooms.push({
      id: `${options.id}-pool`,
      name: draft.brand === 'Village Gym' ? '23m Heated Indoor Pool' : '25m Lap Pool',
      kind: 'pool',
      x: 0,
      y: 0,
      width: splitX,
      height: poolBottomY + 1,
    });
    placeInRect(
      cursor,
      { x0: 3, y0: poolBottomY - 1, x1: splitX - 2, y1: poolBottomY },
      {
        kind: 'lap_pool',
        label: draft.brand === 'Village Gym' ? '23m Heated Lap Pool' : '25m Lap Pool',
        machineArchetype: 'lap_pool_20_25m',
        variant: 'boutique_teal',
        keywords: ['swim', 'swimming', 'freestyle', 'lap pool'],
      },
      1,
      1,
    );
    if (draft.hasWhirlpool) {
      placeInRect(
        cursor,
        { x0: splitX - 2, y0: 1, x1: splitX - 1, y1: 2 },
        {
          kind: 'lap_pool',
          label: 'Whirlpool Spa',
          machineArchetype: 'whirlpool_spa',
          variant: 'boutique_teal',
          keywords: ['whirlpool', 'spa'],
        },
        1,
        1,
      );
    }
  }

  // Thermal suite (East upper)
  const thermalBottomY = Math.max(3, Math.floor(gridH * 0.42));
  floors.push(...fillRect(splitX, 0, gridW - 1, thermalBottomY - 1, 'sauna_wood'));
  floors.push(...fillRect(splitX, thermalBottomY, gridW - 1, poolBottomY, 'wet_tile'));
  walls.push({ id: `${options.id}-wet-sep`, x1: splitX, y1: 0, x2: splitX, y2: gridH, kind: 'wet' });
  walls.push({ id: `${options.id}-therm-s`, x1: splitX, y1: thermalBottomY, x2: gridW, y2: thermalBottomY, kind: 'wet' });
  doors.push({ id: `${options.id}-sauna-door`, x: splitX, y: 2, orientation: 'v', kind: 'swing', swingDir: 1 });

  rooms.push({
    id: `${options.id}-thermal`,
    name: draft.hasSteamRoom ? 'Sauna & Steam Suite' : 'Cedar Sauna',
    kind: 'sauna',
    x: splitX,
    y: 0,
    width: gridW - splitX,
    height: thermalBottomY,
  });

  if (draft.hasSauna) {
    placeInRect(
      cursor,
      { x0: splitX + 1, y0: 1, x1: gridW - 2, y1: thermalBottomY - 1 },
      { kind: 'sauna_bench', label: 'Cedar Dry Sauna', machineArchetype: 'cedar_sauna', variant: 'wood_craft' },
      2,
      1,
    );
  }
  if (draft.hasSteamRoom) {
    placeInRect(
      cursor,
      { x0: splitX + 1, y0: 1, x1: gridW - 1, y1: thermalBottomY - 1 },
      { kind: 'sauna_bench', label: 'Aroma Steam Room', machineArchetype: 'steam_room', variant: 'boutique_teal' },
      2,
      1,
    );
  }

  rooms.push({
    id: `${options.id}-showers`,
    name: draft.hasColdPlunge ? 'Showers & Cold Plunge' : 'Rain Showers',
    kind: 'showers',
    x: splitX,
    y: thermalBottomY,
    width: gridW - splitX,
    height: Math.max(2, poolBottomY - thermalBottomY + 1),
  });
  placeInRect(
    cursor,
    { x0: splitX + 1, y0: thermalBottomY, x1: gridW - 1, y1: poolBottomY },
    { kind: 'shower_stall', label: 'Rain Shower #1', variant: 'boutique_teal' },
    2,
    1,
  );
  if (draft.hasColdPlunge) {
    placeInRect(
      cursor,
      { x0: splitX + 1, y0: thermalBottomY, x1: gridW - 1, y1: poolBottomY },
      { kind: 'shower_stall', label: '6°C Cold Plunge', machineArchetype: 'cold_plunge_tub', variant: 'boutique_teal' },
      2,
      1,
    );
  }

  // Lower band: Changing Rooms + Studios / Reception
  const lowerY = poolBottomY + 1;
  floors.push(...fillRect(0, lowerY, gridW - 1, gridH - 1, 'tile'));
  walls.push({ id: `${options.id}-pool-s`, x1: 0, y1: lowerY, x2: splitX, y2: lowerY, kind: 'glass' });
  doors.push({ id: `${options.id}-chg-d`, x: Math.min(4, splitX - 2), y: lowerY, orientation: 'h', kind: 'double' });

  rooms.push({
    id: `${options.id}-changing`,
    name: options.includeReceptionAndStudios ? 'Reception, Changing & Studios' : 'Changing Rooms & Lockers',
    kind: 'changing',
    x: 0,
    y: lowerY,
    width: splitX,
    height: gridH - lowerY,
  });

  if (options.includeReceptionAndStudios) {
    placeInRect(
      cursor,
      { x0: 1, y0: lowerY + 1, x1: 3, y1: gridH - 1 },
      { kind: 'front_desk', label: `${draft.name} Reception`, variant: 'wood_craft', rotation: 2 },
      1,
      1,
    );
    if (draft.hasCafeReception) {
      placeInRect(
        cursor,
        { x0: 4, y0: lowerY + 1, x1: 5, y1: gridH - 1 },
        { kind: 'espresso_bar', label: 'Coffee & Fuel Bar', variant: 'wood_craft', rotation: 2 },
        1,
        1,
      );
    }
    if (draft.hasSpinStudio) {
      placeInRect(
        cursor,
        { x0: splitX + 1, y0: lowerY + 1, x1: gridW - 2, y1: gridH - 1 },
        { kind: 'bike_erg', label: 'Spin / Cycling Studio', machineArchetype: 'spin_studio_bike', variant: 'stealth_black' },
        2,
        1,
      );
    }
    if (draft.hasGroupStudio) {
      placeInRect(
        cursor,
        { x0: 6, y0: lowerY + 1, x1: splitX - 1, y1: gridH - 1 },
        { kind: 'ab_mat', label: 'Main Group Fitness Studio', variant: 'boutique_teal' },
        1,
        1,
      );
    }
  } else {
    placeInRect(
      cursor,
      { x0: 1, y0: gridH - 1, x1: 4, y1: gridH - 1 },
      { kind: 'locker_bank', label: 'Member Lockers A', variant: 'pro_steel', rotation: 2 },
      2,
      1,
    );
    placeInRect(
      cursor,
      { x0: 5, y0: lowerY + 1, x1: splitX - 1, y1: gridH - 1 },
      { kind: 'changing_bench', label: 'Changing Bench', variant: 'wood_craft' },
      2,
      1,
    );
  }

  return {
    id: options.id,
    code: options.code,
    name: options.name,
    elevation: options.elevation,
    grid: { width: gridW, height: gridH, defaultFloor: 'pool_deck' },
    floors,
    rooms,
    walls,
    doors,
    connectors: options.connectors,
    stations: cursor.stations,
  };
}

export function compileQuestionnaireToGymSpec(draft: GymQuestionnaireDraft): GymSpec {
  const { width, height } = dimensionsForShape(draft.layoutShape);
  const stairX = Math.max(width - 3, 5);
  const stairY = Math.max(height - 2, 4);
  const liftX = Math.max(width - 1, 6);

  const amenities: string[] = [];
  if (draft.hasPool) amenities.push(draft.brand === 'Village Gym' ? '23m Heated Pool' : 'Lap Pool');
  if (draft.hasWhirlpool) amenities.push('Whirlpool Spa');
  if (draft.hasSauna) amenities.push('Cedar Sauna');
  if (draft.hasSteamRoom) amenities.push('Steam Room');
  if (draft.hasColdPlunge) amenities.push('Cold Plunge');
  if (draft.hasSpinStudio) amenities.push('Spin Studio');
  if (draft.hasGroupStudio) amenities.push('Group Fitness Studio');
  if (draft.hasTurfZone) amenities.push('Functional Sprint Turf');
  if (draft.hasCafeReception) amenities.push('Club Café & Reception');

  const levels: GymLevel[] = [];

  if (draft.floorPlan === 'single') {
    levels.push(
      populateTrainingLevel(draft, width, height, {
        id: 'gf',
        code: 'GF',
        name: 'Main Training Floor',
        elevation: 0,
        includeReception: true,
        includeCardio: true,
        includeStrength: true,
        connectors: [],
      }),
    );
  } else if (draft.floorPlan === 'two_floor_pool_atrium') {
    // Village Gym Liverpool signature layout: GF Pool/Wellness/Studios -> L1 Elevated Gym Floor overlooking Pool Void!
    levels.push(
      buildWetWellnessLevel(draft, width, height, {
        id: 'gf',
        code: 'GF',
        name: 'Pool, Spa, Reception & Studios',
        elevation: 0,
        includeReceptionAndStudios: true,
        connectors: [
          { id: 'gf-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['l1'], label: 'Main Stair' },
          { id: 'gf-lift', kind: 'elevator', x: liftX, y: stairY, connectsLevels: ['l1'], label: 'Club Lift' },
        ],
      }),
    );
    levels.push(
      populateTrainingLevel(draft, width, height, {
        id: 'l1',
        code: 'L1',
        name: 'Elevated Gym Floor (Pool Overlook)',
        elevation: 1,
        voidRect: draft.hasPool ? { x0: 0, y0: 0, x1: Math.min(4, Math.floor(width * 0.34)), y1: Math.min(3, Math.floor(height * 0.35)) } : undefined,
        includeReception: false,
        includeCardio: true,
        includeStrength: true,
        connectors: [
          { id: 'l1-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['gf'], label: 'Main Stair' },
          { id: 'l1-lift', kind: 'elevator', x: liftX, y: stairY, connectsLevels: ['gf'], label: 'Club Lift' },
        ],
      }),
    );
  } else if (draft.floorPlan === 'two_floor_basement_strength') {
    levels.push(
      populateTrainingLevel(draft, width, height, {
        id: 'b1',
        code: 'B1',
        name: 'Vaulted Barbell & Machine Basement',
        elevation: -1,
        includeReception: false,
        includeCardio: false,
        includeStrength: true,
        connectors: [
          { id: 'b1-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['gf'], label: 'Vault Stair' },
        ],
      }),
    );
    levels.push(
      populateTrainingLevel(draft, width, height, {
        id: 'gf',
        code: 'GF',
        name: 'Reception, Conditioning & Cardio',
        elevation: 0,
        includeReception: true,
        includeCardio: true,
        includeStrength: false,
        connectors: [
          { id: 'gf-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['b1'], label: 'Vault Stair' },
        ],
      }),
    );
  } else {
    // 3-floor stacked flagship
    levels.push(
      buildWetWellnessLevel(draft, width, height, {
        id: 'b1',
        code: 'B1',
        name: 'Pool & Thermal Suite',
        elevation: -1,
        includeReceptionAndStudios: false,
        connectors: [
          { id: 'b1-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['gf'], label: 'Main Stair' },
          { id: 'b1-lift', kind: 'elevator', x: liftX, y: stairY, connectsLevels: ['gf'], label: 'Club Lift' },
        ],
      }),
    );
    levels.push(
      populateTrainingLevel(draft, width, height, {
        id: 'gf',
        code: 'GF',
        name: 'Reception & Strength Hall',
        elevation: 0,
        includeReception: true,
        includeCardio: false,
        includeStrength: true,
        connectors: [
          { id: 'gf-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['b1', 'l1'], label: 'Main Stair' },
          { id: 'gf-lift', kind: 'elevator', x: liftX, y: stairY, connectsLevels: ['b1', 'l1'], label: 'Club Lift' },
        ],
      }),
    );
    levels.push(
      populateTrainingLevel(draft, width, height, {
        id: 'l1',
        code: 'L1',
        name: 'Cardio Mezzanine & Studio',
        elevation: 1,
        voidRect: { x0: 0, y0: 0, x1: 4, y1: 3 },
        includeReception: false,
        includeCardio: true,
        includeStrength: false,
        connectors: [
          { id: 'l1-stairs', kind: 'stairs', x: stairX, y: stairY, connectsLevels: ['gf'], label: 'Main Stair' },
          { id: 'l1-lift', kind: 'elevator', x: liftX, y: stairY, connectsLevels: ['gf'], label: 'Club Lift' },
        ],
      }),
    );
  }

  return {
    schemaVersion: GYM_SPEC_VERSION,
    id: draft.id.trim() || 'custom-questionnaire-gym',
    name: draft.name.trim() || 'My Modeled Gym',
    description: `Modeled via Guided Questionnaire (${draft.city}, ${draft.country}) · ${levels.length} floor${levels.length === 1 ? '' : 's'} · ${draft.selectedMachines.length} machine archetypes.`,
    author: 'guided-questionnaire',
    createdAt: '2026-12-29T12:00:00.000Z',
    updatedAt: '2026-12-29T12:00:00.000Z',
    location: {
      city: draft.city.trim() || 'Liverpool',
      country: draft.country.trim() || 'United Kingdom',
      lat: draft.lat,
      lng: draft.lng,
      brand: draft.brand.trim() || 'Independent',
    },
    theme: {
      wallStyle: draft.wallStyle,
      lighting: 'day',
      accent: 'cobalt',
      surroundings: draft.surroundings,
    },
    amenities,
    levels,
  };
}

export interface QuestionnaireCoverageSummary {
  matchedExercises: number;
  totalExercises: number;
  coveragePct: number;
  suggestedMachineIds: string[];
}

export function scoreQuestionnaireHevyCoverage(
  gym: GymSpec,
  snapshot: LabSnapshot,
  selectedMachines: readonly string[],
): QuestionnaireCoverageSummary {
  const projection = projectWorkoutsOntoGym({
    gym,
    workouts: snapshot.workouts,
    templates: snapshot.exerciseTemplates,
  });

  const coveragePct =
    projection.totalExerciseEntries > 0
      ? Math.round((projection.matchedExercisesCount / projection.totalExerciseEntries) * 100)
      : 100;

  const selectedSet = new Set(selectedMachines);
  const suggested = new Set<string>();
  for (const unmapped of projection.unmappedExercises) {
    const title = unmapped.title.toLowerCase();
    for (const arch of MACHINE_ARCHETYPES) {
      if (selectedSet.has(arch.id)) continue;
      if (arch.keywords.some((kw) => title.includes(kw.toLowerCase()))) {
        suggested.add(arch.id);
        break;
      }
    }
  }

  return {
    matchedExercises: projection.matchedExercisesCount,
    totalExercises: projection.totalExerciseEntries,
    coveragePct,
    suggestedMachineIds: Array.from(suggested).slice(0, 6),
  };
}
