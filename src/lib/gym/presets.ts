import { GYM_SPEC_VERSION, type GymFloorTile, type GymSpec } from './schema';

function fillRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  kind: GymFloorTile['kind'],
): GymFloorTile[] {
  const tiles: GymFloorTile[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      tiles.push({ x, y, kind });
    }
  }
  return tiles;
}

export const PRESET_GYMS: readonly GymSpec[] = [
  {
    schemaVersion: GYM_SPEC_VERSION,
    id: 'preset-neon-iron-dublin',
    name: 'Neon Iron Commercial',
    description:
      'Full commercial floorplan with barbell bay, sprint turf lane, cable wall, kettlebell deck, and check-in lobby.',
    author: 'hevy-labs-community',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-28T18:00:00.000Z',
    location: {
      city: 'Dublin',
      country: 'Ireland',
      lat: 53.3498,
      lng: -6.2603,
      brand: 'Neon Iron',
    },
    grid: { width: 12, height: 10, defaultFloor: 'rubber' },
    floors: [
      ...fillRect(0, 0, 4, 3, 'wood'),
      ...fillRect(5, 0, 11, 2, 'turf'),
      ...fillRect(8, 7, 11, 9, 'concrete'),
      ...fillRect(5, 6, 7, 8, 'mat'),
    ],
    stations: [
      { id: 'rack-1', kind: 'power_rack', x: 1, y: 1, rotation: 0, label: 'Power Rack #1' },
      { id: 'dl-1', kind: 'deadlift_platform', x: 3, y: 1, rotation: 0, label: 'Oly Platform' },
      { id: 'bench-1', kind: 'bench_press', x: 1, y: 4, rotation: 0, label: 'Comp Bench #1' },
      { id: 'incline-1', kind: 'incline_bench', x: 1, y: 6, rotation: 0, label: 'Incline DB Bench' },
      { id: 'db-1', kind: 'dumbbell_rack', x: 0, y: 8, rotation: 1, label: 'Dumbbell Rack (2-40kg)' },
      { id: 'leg-1', kind: 'leg_press', x: 3, y: 8, rotation: 0, label: '45° Leg Press' },
      { id: 'kb-1', kind: 'kettlebell_zone', x: 6, y: 1, rotation: 0, label: 'Kettlebell Bay' },
      { id: 'rig-1', kind: 'pullup_rig', x: 9, y: 1, rotation: 0, label: 'Calisthenics Rig' },
      { id: 'cable-1', kind: 'cable_tower', x: 10, y: 4, rotation: 3, label: 'Dual Cable Stack' },
      { id: 'lat-1', kind: 'lat_pulldown', x: 10, y: 6, rotation: 3, label: 'Lat Pulldown' },
      { id: 'mat-1', kind: 'ab_mat', x: 6, y: 7, rotation: 0, label: 'Core & Mobility Mat' },
      { id: 'cardio-1', kind: 'treadmill', x: 9, y: 8, rotation: 3, label: 'Treadmill #1' },
      { id: 'desk-1', kind: 'front_desk', x: 11, y: 9, rotation: 3, label: 'Check-In Desk' },
      { id: 'water-1', kind: 'water_cooler', x: 7, y: 9, rotation: 0, label: 'Hydration Station' },
      { id: 'plant-1', kind: 'potted_plant', x: 0, y: 0, rotation: 0 },
      { id: 'plant-2', kind: 'potted_plant', x: 11, y: 0, rotation: 0 },
      { id: 'mirror-1', kind: 'mirror_wall', x: 0, y: 5, rotation: 1 },
    ],
  },
  {
    schemaVersion: GYM_SPEC_VERSION,
    id: 'preset-wfh-studio-london',
    name: 'WFH Kettlebell & Pull Studio',
    description:
      'Compact 8x8 home-office gym tailored for fixed-weight kettlebells, pull-up bar, bench, and ab wheel sessions.',
    author: 'rtkelly13',
    createdAt: '2026-12-22T12:00:00.000Z',
    updatedAt: '2026-12-28T14:00:00.000Z',
    location: {
      city: 'London',
      country: 'United Kingdom',
      lat: 51.5074,
      lng: -0.1278,
      brand: 'Home Studio',
    },
    grid: { width: 8, height: 8, defaultFloor: 'wood' },
    floors: [
      ...fillRect(1, 1, 6, 6, 'rubber'),
      ...fillRect(4, 4, 6, 6, 'mat'),
    ],
    stations: [
      { id: 'home-kb', kind: 'kettlebell_zone', x: 2, y: 2, rotation: 0, label: '24kg + 2x12kg Bells' },
      { id: 'home-rig', kind: 'pullup_rig', x: 5, y: 1, rotation: 0, label: 'Doorway Pull-Up Rig' },
      { id: 'home-bench', kind: 'incline_bench', x: 2, y: 5, rotation: 0, label: 'Foldable Bench' },
      { id: 'home-db', kind: 'dumbbell_rack', x: 1, y: 4, rotation: 1, label: 'Adjustable DBs' },
      { id: 'home-mat', kind: 'ab_mat', x: 5, y: 5, rotation: 0, label: 'Ab Wheel Mat' },
      { id: 'home-plant', kind: 'potted_plant', x: 0, y: 0, rotation: 0 },
      { id: 'home-water', kind: 'water_cooler', x: 7, y: 0, rotation: 0 },
      { id: 'home-mirror', kind: 'mirror_wall', x: 0, y: 2, rotation: 1 },
    ],
  },
  {
    schemaVersion: GYM_SPEC_VERSION,
    id: 'preset-iron-cave-glasgow',
    name: 'Subterranean Iron Cave',
    description:
      'Bare-concrete strength room built for barbell triples: twin racks, calibrated deadlift platform, and heavy bench.',
    author: 'barbell-guild',
    createdAt: '2026-12-19T16:00:00.000Z',
    updatedAt: '2026-12-27T20:00:00.000Z',
    location: {
      city: 'Glasgow',
      country: 'United Kingdom',
      lat: 55.8642,
      lng: -4.2518,
      brand: 'Iron Cave',
    },
    grid: { width: 10, height: 8, defaultFloor: 'concrete' },
    floors: [
      ...fillRect(1, 1, 8, 3, 'wood'),
      ...fillRect(1, 4, 8, 6, 'rubber'),
    ],
    stations: [
      { id: 'cave-rack-1', kind: 'power_rack', x: 2, y: 1, rotation: 0, label: 'Combo Rack A' },
      { id: 'cave-rack-2', kind: 'power_rack', x: 5, y: 1, rotation: 0, label: 'Combo Rack B' },
      { id: 'cave-dl', kind: 'deadlift_platform', x: 8, y: 1, rotation: 0, label: 'Deadlift Stage' },
      { id: 'cave-bench', kind: 'bench_press', x: 2, y: 5, rotation: 0, label: 'Competition Bench' },
      { id: 'cave-cable', kind: 'cable_tower', x: 5, y: 5, rotation: 0, label: 'Accessory Cable' },
      { id: 'cave-db', kind: 'dumbbell_rack', x: 8, y: 5, rotation: 3, label: 'Heavy Dumbbells' },
      { id: 'cave-water', kind: 'water_cooler', x: 0, y: 7, rotation: 0 },
    ],
  },
  {
    schemaVersion: GYM_SPEC_VERSION,
    id: 'preset-functional-loft-berlin',
    name: 'Kreuzberg Functional Loft',
    description:
      'Turf-heavy athletic warehouse mixing kettlebells, calisthenics rig, barbell rack, and cable accessories.',
    author: 'kraftwerk-club',
    createdAt: '2026-12-21T11:00:00.000Z',
    updatedAt: '2026-12-26T17:00:00.000Z',
    location: {
      city: 'Berlin',
      country: 'Germany',
      lat: 52.4991,
      lng: 13.4033,
      brand: 'Kraftwerk Loft',
    },
    grid: { width: 10, height: 10, defaultFloor: 'turf' },
    floors: [
      ...fillRect(0, 0, 3, 9, 'rubber'),
      ...fillRect(7, 6, 9, 9, 'mat'),
    ],
    stations: [
      { id: 'bln-rack', kind: 'power_rack', x: 1, y: 1, rotation: 0, label: 'Squat Bay' },
      { id: 'bln-bench', kind: 'bench_press', x: 1, y: 4, rotation: 0, label: 'Press Station' },
      { id: 'bln-dl', kind: 'deadlift_platform', x: 1, y: 7, rotation: 0, label: 'Pull Platform' },
      { id: 'bln-rig', kind: 'pullup_rig', x: 5, y: 2, rotation: 0, label: 'Center Rig' },
      { id: 'bln-kb', kind: 'kettlebell_zone', x: 8, y: 2, rotation: 0, label: 'Competition KBs' },
      { id: 'bln-cable', kind: 'cable_tower', x: 8, y: 5, rotation: 3, label: 'Cable Pulley' },
      { id: 'bln-mat', kind: 'ab_mat', x: 8, y: 8, rotation: 0, label: 'Core Zone' },
      { id: 'bln-plant', kind: 'potted_plant', x: 5, y: 0, rotation: 0 },
    ],
  },
  {
    schemaVersion: GYM_SPEC_VERSION,
    id: 'preset-micro-24h-tokyo',
    name: 'Shibuya Micro 24H',
    description:
      'Ultra-compact urban 24-hour gym packing every compound movement into an 8x8 tile footprint.',
    author: 'iron-tokyo',
    createdAt: '2026-12-23T08:00:00.000Z',
    updatedAt: '2026-12-28T09:00:00.000Z',
    location: {
      city: 'Tokyo',
      country: 'Japan',
      lat: 35.6595,
      lng: 139.7004,
      brand: 'Micro24',
    },
    grid: { width: 8, height: 8, defaultFloor: 'rubber' },
    floors: [
      ...fillRect(5, 0, 7, 3, 'concrete'),
      ...fillRect(0, 5, 2, 7, 'mat'),
    ],
    stations: [
      { id: 'tyo-rack', kind: 'power_rack', x: 1, y: 1, rotation: 0, label: 'Half Rack' },
      { id: 'tyo-bench', kind: 'bench_press', x: 3, y: 1, rotation: 0, label: 'Bench Station' },
      { id: 'tyo-lat', kind: 'lat_pulldown', x: 6, y: 1, rotation: 3, label: 'Lat / Row Combo' },
      { id: 'tyo-cable', kind: 'cable_tower', x: 6, y: 3, rotation: 3, label: 'Functional Trainer' },
      { id: 'tyo-db', kind: 'dumbbell_rack', x: 1, y: 4, rotation: 1, label: 'DB Wall' },
      { id: 'tyo-mat', kind: 'ab_mat', x: 1, y: 6, rotation: 0, label: 'Floor Mat' },
      { id: 'tyo-cardio', kind: 'treadmill', x: 6, y: 6, rotation: 3, label: 'Runner #1' },
      { id: 'tyo-desk', kind: 'front_desk', x: 4, y: 7, rotation: 0, label: 'Keycard Kiosk' },
    ],
  },
];
