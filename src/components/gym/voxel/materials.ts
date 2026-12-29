import type { GymAccent, LightingMood, WallStyle } from '@/lib/gym/schema';

/**
 * 4-tone hue-shifted material ramps ([shadow, mid, lit, highlight]) for the
 * Canvas 2D voxel-stack gym renderer.
 *
 * Intentionally separate from @rtkelly-labs/design-system (which styles the HUD).
 */
export type GymMaterialId =
  | 0 // air
  | 1 // rubber_dark
  | 2 // rubber_alt
  | 3 // turf_green
  | 4 // wood_maple
  | 5 // concrete_cool
  | 6 // foam_teal
  | 7 // plaster_warm
  | 8 // wood_trim
  | 9 // iron_matte
  | 10 // chrome_steel
  | 11 // leather_crimson
  | 12 // leather_charcoal
  | 13 // plate_red (25kg IWF)
  | 14 // plate_blue (20kg IWF)
  | 15 // plate_yellow (15kg IWF)
  | 16 // plate_green (10kg IWF)
  | 17 // kb_cyan (12kg)
  | 18 // emissive_screen
  | 19 // water_white
  | 20 // water_jug
  | 21 // terracotta
  | 22 // foliage_green
  | 23 // mirror_glass
  | 24 // skin_warm
  | 25 // hair_dark
  | 26 // headband_red
  | 27 // shirt_blue
  | 28 // shorts_dark
  | 29 // shoe_white
  | 30 // brass_accent
  | 31 // window_sky
  | 32 // skin_light
  | 33 // skin_tan
  | 34 // skin_amber
  | 35 // skin_deep
  | 36 // hair_ginger
  | 37 // hair_blonde
  | 38 // hair_silver
  | 39 // cloth_violet
  | 40 // smoothie_pink (emissive neon / berry)
  | 41 // boutique_cream
  | 42 // leaf tips
  | 43 // deep pine
  | 44 // tinted glass
  | 45 // coral enamel
  | 46 // lantern
  | 47 // pool_water
  | 48 // pool_deck
  | 49 // sauna_cedar
  | 50 // wet_tile
  | 51; // lobby_tile

export const VOXEL_FLAG_EMISSIVE = 0b01;

export const GYM_MATERIAL_RAMPS: Record<GymMaterialId, [string, string, string, string]> = {
  0: ['#000000', '#000000', '#000000', '#000000'],
  1: ['#212430', '#2f3442', '#3f4657', '#555e73'],
  2: ['#1c1f29', '#282c38', '#363c4b', '#4b5366'],
  3: ['#215938', '#337d48', '#4fa357', '#7cc76d'],
  4: ['#7a4d2c', '#ad7444', '#cf965c', '#ebc088'],
  5: ['#4a5061', '#697182', '#8a93a6', '#b2bac9'],
  6: ['#22536e', '#327494', '#4999ba', '#78c3de'],
  7: ['#a3998b', '#cfc6b6', '#e6dfd0', '#faf5eb'],
  8: ['#4d3428', '#75503b', '#9c6e50', '#c29370'],
  9: ['#1b1e29', '#2e3342', '#444b5e', '#626b82'],
  10: ['#667185', '#95a1b5', '#c5cfde', '#eef3fa'],
  11: ['#661d28', '#9c2b38', '#c9434d', '#eb7578'],
  12: ['#21242e', '#353a47', '#4d5466', '#6d758a'],
  13: ['#781d26', '#bd2d35', '#e34949', '#ff857d'],
  14: ['#1c3e7d', '#2b61b8', '#4788e0', '#87baf5'],
  15: ['#8f6218', '#cc9424', '#f0be37', '#ffe680'],
  16: ['#1d5e37', '#2e8f4e', '#4ab866', '#83de8f'],
  17: ['#1c5a8a', '#2d84bf', '#4db0e8', '#91d8fa'],
  18: ['#167369', '#24b39d', '#4ce3c5', '#b8fff0'],
  19: ['#8e96a8', '#c2c9d6', '#e4e9f2', '#ffffff'],
  20: ['#286f9c', '#3fa0d4', '#72c9f2', '#c4eeff'],
  21: ['#703224', '#a84d32', '#d47048', '#f09e75'],
  22: ['#1c4d32', '#317d45', '#52b058', '#8ade7a'],
  23: ['#4e7894', '#76a8c4', '#a8d5eb', '#e8f8ff'],
  24: ['#9c634d', '#cc8d72', '#edb498', '#ffd8c2'],
  25: ['#241918', '#3d2a25', '#593e35', '#78574a'],
  26: ['#85202e', '#c73443', '#eb545e', '#ff9499'],
  27: ['#1f3f7a', '#2f62b8', '#4b86e3', '#8ab8fa'],
  28: ['#1a1e2b', '#2a3042', '#3e465e', '#596380'],
  29: ['#98a1b3', '#cad1de', '#ebeff5', '#ffffff'],
  30: ['#825324', '#bd822c', '#e6b647', '#ffe88c'],
  31: ['#477ea3', '#6db1d9', '#9ed6f5', '#e3f7ff'],
  32: ['#b58572', '#e0b39e', '#f5d2be', '#ffe9db'], // skin_light
  33: ['#854f38', '#b07052', '#d49472', '#f0ba99'], // skin_tan
  34: ['#633622', '#8c5134', '#b0704c', '#cf936d'], // skin_amber
  35: ['#3d2017', '#5c3324', '#7d4935', '#9e664f'], // skin_deep
  36: ['#6b2c20', '#a3482c', '#cf6d3c', '#ed9b5c'], // hair_ginger
  37: ['#8c682b', '#bf943b', '#e6be5a', '#fae08c'], // hair_blonde
  38: ['#7a8191', '#a6aebf', '#cfd6e3', '#f0f4fa'], // hair_silver
  39: ['#45256e', '#6f3da8', '#9c63db', '#cfa6ff'], // cloth_violet
  40: ['#8f2454', '#cc3d78', '#f26ba2', '#ffb8d4'], // smoothie_pink
  42: ['#457144', '#7fa93f', '#b0ce50', '#dfed86'],
  43: ['#173745', '#1e5654', '#258364', '#63ad6d'],
  44: ['#172439', '#254663', '#437991', '#8ec7cf'],
  45: ['#903431', '#d04a38', '#ff7650', '#ffbb79'],
  46: ['#ed9538', '#ffcc61', '#ffe48a', '#fff6c9'],
  47: ['#136694', '#1d90c4', '#3bb4e0', '#8ce0fa'], // pool_water
  48: ['#8f8a7d', '#b8b2a3', '#d4cfc0', '#ebe7db'], // pool_deck
  49: ['#734322', '#a16032', '#c77f46', '#e6a56c'], // sauna_cedar
  50: ['#527580', '#739ca8', '#96bfc9', '#c2e2eb'], // wet_tile
  51: ['#8a929e', '#b3bac7', '#cfd6e0', '#ebf0f5'], // lobby_tile
  41: ['#b0a89c', '#dbd4c8', '#f0ece1', '#fffdf7'], // boutique_cream
};

export interface WallStyleColors {
  wallLeft: string;
  wallRight: string;
  baseboard: string;
  seamColor: string;
  pattern: 'plain' | 'brick' | 'slats' | 'tile';
}

export const WALL_STYLE_THEMES: Record<WallStyle, WallStyleColors> = {
  plaster: {
    wallLeft: '#cbc4b4',
    wallRight: '#e3ddd0',
    baseboard: '#7d614a',
    seamColor: '#b5ad9c',
    pattern: 'plain',
  },
  brick: {
    wallLeft: '#8f4739',
    wallRight: '#a85645',
    baseboard: '#4a352c',
    seamColor: '#693026',
    pattern: 'brick',
  },
  slate: {
    wallLeft: '#30374a',
    wallRight: '#3d465c',
    baseboard: '#1e2330',
    seamColor: '#252b3b',
    pattern: 'plain',
  },
  concrete: {
    wallLeft: '#6a7180',
    wallRight: '#7d8594',
    baseboard: '#3c424f',
    seamColor: '#555c6b',
    pattern: 'plain',
  },
  wood_panel: {
    wallLeft: '#9e7048',
    wallRight: '#b88558',
    baseboard: '#593b25',
    seamColor: '#754f30',
    pattern: 'slats',
  },
  pastel_tile: {
    wallLeft: '#b9d4d1',
    wallRight: '#d2e8e5',
    baseboard: '#5f8783',
    seamColor: '#91b5b1',
    pattern: 'tile',
  },
};

export interface LightingMoodColors {
  backdropTop: string;
  backdropBottom: string;
  windowSky: string;
  overlayColor: string;
  overlayAlpha: number;
  shadowAlpha: number;
  emissiveBoost: number;
}

export const LIGHTING_MOOD_THEMES: Record<LightingMood, LightingMoodColors> = {
  morning: {
    backdropTop: '#24304a',
    backdropBottom: '#3e4c6b',
    windowSky: '#b5e3ff',
    overlayColor: '#ffdfb0',
    overlayAlpha: 0.07,
    shadowAlpha: 0.24,
    emissiveBoost: 0.5,
  },
  day: {
    backdropTop: '#1d2538',
    backdropBottom: '#2d3852',
    windowSky: '#8fd3f4',
    overlayColor: '#ffffff',
    overlayAlpha: 0,
    shadowAlpha: 0.22,
    emissiveBoost: 0.45,
  },
  golden: {
    backdropTop: '#262138',
    backdropBottom: '#4a3647',
    windowSky: '#f7b267',
    overlayColor: '#ff9e4a',
    overlayAlpha: 0.13,
    shadowAlpha: 0.3,
    emissiveBoost: 0.72,
  },
  night: {
    backdropTop: '#0f1320',
    backdropBottom: '#1a2033',
    windowSky: '#233257',
    overlayColor: '#121a38',
    overlayAlpha: 0.26,
    shadowAlpha: 0.32,
    emissiveBoost: 1.0,
  },
};

export const GYM_ACCENT_COLORS: Record<GymAccent, string> = {
  crimson: '#e8505b',
  cobalt: '#3b82f6',
  emerald: '#22c55e',
  amber: '#f59e0b',
  violet: '#a855f7',
  monochrome: '#cbd5e1',
};

export const PLUMBOB_COLORS = {
  energized: { light: '#7bf7a6', mid: '#22c55e', dark: '#15803d' },
  focused: { light: '#99f6e4', mid: '#14b8a6', dark: '#0f766e' },
  strained: { light: '#fde047', mid: '#f97316', dark: '#c2410c' },
} as const;

export const EXTERIOR_COLORS = {
  asphaltA: '#2a2f3a',
  asphaltB: '#252a34',
  asphaltSpeck: '#3d4454',
  asphaltOil: '#1d2230',
  paintWhite: '#dce3ee',
  paintYellow: '#eab308',
  sidewalkA: '#9ea6b3',
  sidewalkB: '#9199a6',
  sidewalkSeam: '#757d8a',
  lawnA: '#428749',
  lawnB: '#3a7a42',
  lawnFlower: '#f5d061',
  gardenPath: '#bfa584',
  drivewayA: '#5f6775',
  drivewayB: '#555d6b',
  yardA: '#5b626e',
  yardB: '#515863',
  plinthConcrete: '#4c5466',
  plinthClay: '#6e503c',
  plinthBedrock: '#2b2f3d',
  lampGlow: '#ffcf70',
  neonGlow: '#4ce3c5',
} as const;

export const WORLD_CHROME_COLORS = {
  windowFrame: '#414b5e',
  windowSheen: '#ebf8ff',
  posterBg: '#232a3b',
  outline: '#161922',
  slabLeft: '#495163',
  slabRight: '#343b4a',
  bubbleBg: '#fffef7',
  bubbleText: '#171923',
  heatCool: '#38bdf8',
  heatMid: '#f59e0b',
  heatHot: '#ef4444',
  heatLive: '#22c55e',
  cursorHover: '#ffd166',
  cursorSelect: '#4ce0c3',
  replayPath: '#56ccf2',
} as const;

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const ART_DIRECTIONS = [
  {
    id: 'club',
    name: 'Club Sim',
    description: 'Curved frames, animated lifters and bright studio interiors',
  },
  { id: 'storybook', name: 'Storybook', description: 'Warm stone, timber and soft lavender shadows' },
  { id: 'print', name: 'Ink Print', description: 'Flat pigment, crosshatching and ink contours' },
  { id: 'toy', name: 'Toybox', description: 'Bright enamel, edge highlights and rounded topiary' },
  { id: 'dusk', name: 'Afterglow', description: 'Indigo shadows, luminous windows and floating embers' },
] as const;
export type ArtDirection = (typeof ART_DIRECTIONS)[number]['id'];

export const ART = {
  club: {
    sky: '#83bfc4',
    horizon: '#d9e8c5',
    ink: '#263f54',
    curb: '#fff5d9',
    base: '#71a4a8',
    road: '#667c88',
    timber: '#ec8e54',
    light: '#ffe19e',
    shade: '#70a0a1',
    pane: '#57b9cc',
  },
  storybook: {
    sky: '#94b9be',
    horizon: '#ffdbb0',
    ink: '#47384e',
    curb: '#efd4a6',
    base: '#906149',
    road: '#635f69',
    timber: '#a7603b',
    light: '#ffdc89',
    shade: '#86729e',
    pane: '#5b8896',
  },
  print: {
    sky: '#efe7c8',
    horizon: '#fff3db',
    ink: '#19273a',
    curb: '#ffedad',
    base: '#ab513a',
    road: '#657e87',
    timber: '#de5434',
    light: '#fff2ba',
    shade: '#416077',
    pane: '#459397',
  },
  toy: {
    sky: '#75cbe6',
    horizon: '#c3f1de',
    ink: '#233859',
    curb: '#fff9e9',
    base: '#488fb7',
    road: '#506787',
    timber: '#f36246',
    light: '#ffea74',
    shade: '#4878b6',
    pane: '#228bd1',
  },
  dusk: {
    sky: '#171732',
    horizon: '#83517a',
    ink: '#151531',
    curb: '#db8671',
    base: '#653b5c',
    road: '#343754',
    timber: '#b44a56',
    light: '#ffb854',
    shade: '#38347e',
    pane: '#434596',
  },
} as const;

export const PRINT_INKS = [
  '#152a39',
  '#365769',
  '#7d958e',
  '#e7c796',
  '#fff0c2',
  '#d74729',
  '#ffad39',
  '#147975',
  '#539e9a',
  '#e67451',
] as const;

export const CLUB = {
  white: '#fffdf4',
  cream: '#f6e8cb',
  mint: '#bde4cd',
  teal: '#128f92',
  deep: '#185669',
  glass: '#92e0e9',
  coral: '#ff724d',
  gold: '#ffc955',
  floor: {
    wood: '#efbc86',
    turf: '#76bb8b',
    rubber: '#a2b6c2',
    concrete: '#d0d8d4',
    mat: '#68c3c4',
    pool_water: '#4cc3e8',
    pool_deck: '#e6e0d1',
    sauna_wood: '#d9985b',
    wet_tile: '#a8d5de',
    tile: '#dde3e8',
  },
} as const;

export const LIGHT_LAB = {
  warm: '#ffab4d',
  sun: '#fff2a4',
  cold: '#5c83ea',
  haze: '#c6eaf8',
  ink: '#151332',
  fade: '#ac99aa',
  white: '#fffdf0',
  grainDark: '#100d25',
  grainLight: '#fff9ee',
} as const;
