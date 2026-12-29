/**
 * 4-tone hue-shifted material ramps ([shadow, mid, lit, highlight]) for the
 * Canvas 2D voxel-stack gym renderer, inspired by hearth's isometric world palette.
 *
 * Intentionally separate from @rtkelly-labs/design-system (which styles the HUD).
 */
export type GymMaterialId =
  | 0  // air
  | 1  // rubber_dark
  | 2  // rubber_alt
  | 3  // turf_green
  | 4  // wood_maple
  | 5  // concrete_cool
  | 6  // foam_teal
  | 7  // plaster_warm
  | 8  // wood_trim
  | 9  // iron_matte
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
  | 31; // window_sky

export const VOXEL_FLAG_EMISSIVE = 0b01;

export const GYM_MATERIAL_RAMPS: Record<GymMaterialId, [string, string, string, string]> = {
  0: ['#000000', '#000000', '#000000', '#000000'],
  1: ['#212430', '#2f3442', '#3f4657', '#555e73'], // rubber_dark
  2: ['#1c1f29', '#282c38', '#363c4b', '#4b5366'], // rubber_alt
  3: ['#215938', '#337d48', '#4fa357', '#7cc76d'], // turf_green
  4: ['#7a4d2c', '#ad7444', '#cf965c', '#ebc088'], // wood_maple
  5: ['#4a5061', '#697182', '#8a93a6', '#b2bac9'], // concrete_cool
  6: ['#22536e', '#327494', '#4999ba', '#78c3de'], // foam_teal
  7: ['#a3998b', '#cfc6b6', '#e6dfd0', '#faf5eb'], // plaster_warm
  8: ['#4d3428', '#75503b', '#9c6e50', '#c29370'], // wood_trim
  9: ['#1b1e29', '#2e3342', '#444b5e', '#626b82'], // iron_matte
  10: ['#667185', '#95a1b5', '#c5cfde', '#eef3fa'], // chrome_steel
  11: ['#661d28', '#9c2b38', '#c9434d', '#eb7578'], // leather_crimson
  12: ['#21242e', '#353a47', '#4d5466', '#6d758a'], // leather_charcoal
  13: ['#781d26', '#bd2d35', '#e34949', '#ff857d'], // plate_red
  14: ['#1c3e7d', '#2b61b8', '#4788e0', '#87baf5'], // plate_blue
  15: ['#8f6218', '#cc9424', '#f0be37', '#ffe680'], // plate_yellow
  16: ['#1d5e37', '#2e8f4e', '#4ab866', '#83de8f'], // plate_green
  17: ['#1c5a8a', '#2d84bf', '#4db0e8', '#91d8fa'], // kb_cyan
  18: ['#167369', '#24b39d', '#4ce3c5', '#b8fff0'], // emissive_screen
  19: ['#8e96a8', '#c2c9d6', '#e4e9f2', '#ffffff'], // water_white
  20: ['#286f9c', '#3fa0d4', '#72c9f2', '#c4eeff'], // water_jug
  21: ['#703224', '#a84d32', '#d47048', '#f09e75'], // terracotta
  22: ['#1c4d32', '#317d45', '#52b058', '#8ade7a'], // foliage_green
  23: ['#4e7894', '#76a8c4', '#a8d5eb', '#e8f8ff'], // mirror_glass
  24: ['#9c634d', '#cc8d72', '#edb498', '#ffd8c2'], // skin_warm
  25: ['#241918', '#3d2a25', '#593e35', '#78574a'], // hair_dark
  26: ['#85202e', '#c73443', '#eb545e', '#ff9499'], // headband_red
  27: ['#1f3f7a', '#2f62b8', '#4b86e3', '#8ab8fa'], // shirt_blue
  28: ['#1a1e2b', '#2a3042', '#3e465e', '#596380'], // shorts_dark
  29: ['#98a1b3', '#cad1de', '#ebeff5', '#ffffff'], // shoe_white
  30: ['#825324', '#bd822c', '#e6b647', '#ffe88c'], // brass_accent
  31: ['#477ea3', '#6db1d9', '#9ed6f5', '#e3f7ff'], // window_sky
};

export const WORLD_CHROME_COLORS = {
  backdropTop: '#161b29',
  backdropBottom: '#232a3d',
  wallLeft: '#cbc4b4',
  wallRight: '#e3ddd0',
  wallCap: '#545e73',
  wallEdgeLeft: '#3a4152',
  wallEdgeRight: '#4a5368',
  baseboard: '#7d614a',
  windowFrame: '#414b5e',
  windowSky: '#8fd3f4',
  windowSheen: '#ebf8ff',
  posterBg: '#232a3b',
  posterAccent: '#e8505b',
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
