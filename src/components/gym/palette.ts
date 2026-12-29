/**
 * Game-world material palette for the Canvas 2D isometric gym renderer.
 *
 * Intentionally decoupled from @rtkelly-labs/design-system (which styles the HUD chrome
 * around the canvas) so the isometric diorama reads as a warm, tactile pixel-art game world
 * with authentic materials: plaster walls, maple wood, green turf, speckled rubber, brushed
 * steel, IWF Olympic bumper plates, and warm avatar skin/apparel tones.
 */
export interface GymWorldPalette {
  backdrop: string;
  backdropGrid: string;
  outline: string;
  outlineSoft: string;
  shadow: string;

  // Room architecture (cut-away walls & slab)
  wallLeft: string;
  wallRight: string;
  wallCap: string;
  wallBaseboard: string;
  windowFrame: string;
  windowSky: string;
  windowSheen: string;
  posterBg: string;
  posterAccent: string;
  slabLeft: string;
  slabRight: string;

  // Floor materials
  rubberA: string;
  rubberB: string;
  rubberSpeck: string;
  turfA: string;
  turfB: string;
  turfLine: string;
  woodA: string;
  woodB: string;
  woodGrain: string;
  concreteA: string;
  concreteB: string;
  matA: string;
  matB: string;
  poolWaterA: string;
  poolWaterB: string;
  poolDeckA: string;
  poolDeckB: string;
  saunaWoodA: string;
  saunaWoodB: string;
  wetTileA: string;
  wetTileB: string;
  tileA: string;
  tileB: string;

  // Equipment & prop materials
  steelLight: string;
  steelMid: string;
  steelDark: string;
  ironTop: string;
  ironLeft: string;
  ironRight: string;
  leatherTop: string;
  leatherSide: string;
  benchHighlight: string;
  plateRed: string;
  plateBlue: string;
  plateYellow: string;
  plateGreen: string;
  kbBlue: string;
  kbYellow: string;
  kbGreen: string;
  screenGlow: string;
  waterWhite: string;
  waterJugTop: string;
  waterJugSide: string;
  potTop: string;
  potSide: string;
  leafBright: string;
  leafMid: string;
  leafDark: string;
  deskWoodTop: string;
  deskWoodLeft: string;
  deskWoodRight: string;
  mirrorGlass: string;
  mirrorSheen: string;

  // pixel lifter avatar
  skin: string;
  hair: string;
  headband: string;
  shirt: string;
  shorts: string;
  shoe: string;
  bubbleBg: string;
  bubbleText: string;

  // Selection, path, & thermal heatmap overlays
  cursorHover: string;
  cursorSelect: string;
  replayPath: string;
  heatCool: string;
  heatMid: string;
  heatHot: string;
  heatLive: string;
}

export const GYM_WORLD_PALETTE: GymWorldPalette = {
  backdrop: '#1a2030',
  backdropGrid: '#262f45',
  outline: '#171923',
  outlineSoft: '#2e3446',
  shadow: '#0d1018',

  wallLeft: '#cfc9ba',
  wallRight: '#e4dfd2',
  wallCap: '#596378',
  wallBaseboard: '#8a6f56',
  windowFrame: '#4a5468',
  windowSky: '#8fd3f4',
  windowSheen: '#e6f7ff',
  posterBg: '#252c3d',
  posterAccent: '#f25c54',
  slabLeft: '#4e5668',
  slabRight: '#383f4f',

  rubberA: '#353a46',
  rubberB: '#2e333e',
  rubberSpeck: '#525a6e',
  turfA: '#3f9653',
  turfB: '#37874a',
  turfLine: '#e8f5ea',
  woodA: '#cf985a',
  woodB: '#c28a4d',
  woodGrain: '#9e6c36',
  concreteA: '#7a828f',
  concreteB: '#6e7682',
  matA: '#3f7ea1',
  matB: '#377294',
  poolWaterA: '#27a4d8',
  poolWaterB: '#1f93c7',
  poolDeckA: '#d4cfc2',
  poolDeckB: '#c9c3b5',
  saunaWoodA: '#c28046',
  saunaWoodB: '#b3713a',
  wetTileA: '#8fb9c4',
  wetTileB: '#81acb8',
  tileA: '#cfd6de',
  tileB: '#c2cad4',

  steelLight: '#d8e0eb',
  steelMid: '#9ca7b8',
  steelDark: '#636d7f',
  ironTop: '#474d5c',
  ironLeft: '#323743',
  ironRight: '#232730',
  leatherTop: '#c43b45',
  leatherSide: '#8c252d',
  benchHighlight: '#e0636c',
  plateRed: '#de3c3c',
  plateBlue: '#2f72db',
  plateYellow: '#ebb934',
  plateGreen: '#3ca35b',
  kbBlue: '#3891eb',
  kbYellow: '#f2c138',
  kbGreen: '#3eb568',
  screenGlow: '#4ce0c3',
  waterWhite: '#eef2f7',
  waterJugTop: '#8ad8fa',
  waterJugSide: '#42a5db',
  potTop: '#d47448',
  potSide: '#9e4c29',
  leafBright: '#67cf6b',
  leafMid: '#40a34c',
  leafDark: '#277035',
  deskWoodTop: '#b8824d',
  deskWoodLeft: '#8f6035',
  deskWoodRight: '#6e4725',
  mirrorGlass: '#a8d8eb',
  mirrorSheen: '#f0faff',

  skin: '#f2c29b',
  hair: '#3a2920',
  headband: '#e84855',
  shirt: '#3b82f6',
  shorts: '#252a36',
  shoe: '#f1f5f9',
  bubbleBg: '#fffef7',
  bubbleText: '#171923',

  cursorHover: '#ffd166',
  cursorSelect: '#4ce0c3',
  replayPath: '#56ccf2',
  heatCool: '#38bdf8',
  heatMid: '#f59e0b',
  heatHot: '#ef4444',
  heatLive: '#22c55e',
};
