import type { StationVariant } from '@/lib/gym/schema';

export type TopDownTheme = 'print' | 'blueprint';

export type CongestionBand = 'quiet' | 'moderate' | 'busy' | 'peak';

export const SOLAR_DISTANCE_RAMP = [
  '#050F1E',
  '#3841A7',
  '#983166',
  '#CF4238',
  '#F47432',
  '#FFA841',
  '#FFCF67',
] as const;

export const OCEAN_DEPTH_RAMP = [
  '#D9F7F2',
  '#86DED6',
  '#2BB8C6',
  '#0E86A8',
] as const;

export interface CongestionBandPalette {
  ring: string;
  fill: string;
  text: string;
}

export const CONGESTION_BAND_COLORS: Record<CongestionBand, CongestionBandPalette> = {
  quiet: {
    ring: '#2E9E76',
    fill: 'rgba(46, 158, 118, 0.16)',
    text: '#1E6E52',
  },
  moderate: {
    ring: '#D69E2E',
    fill: 'rgba(214, 158, 46, 0.18)',
    text: '#8F6412',
  },
  busy: {
    ring: '#E86A2C',
    fill: 'rgba(232, 106, 44, 0.22)',
    text: '#A64214',
  },
  peak: {
    ring: '#D13438',
    fill: 'rgba(209, 52, 56, 0.26)',
    text: '#9B1C20',
  },
};

export interface TopDownPalette {
  theme: TopDownTheme;

  // Drafting desk & presentation sheet
  deskBg: string;
  deskGrid: string;
  deskVignette: string;
  sheetShadow: string;
  sheetBg: string;
  sheetFrame: string;
  sheetFrameSubtle: string;
  sheetHeaderBg: string;

  // Architectural typography & annotation
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  inkSubtle: string;
  roomLabel: string;

  // Floor materials
  concrete: string;
  concreteSeam: string;
  concreteSpeck: string;
  wood: string;
  woodAlt: string;
  woodGrain: string;
  rubber: string;
  rubberSeam: string;
  rubberSpeck: string;
  turf: string;
  turfStripe: string;
  turfLine: string;
  mat: string;
  matSeam: string;
  tile: string;
  tileGrout: string;
  wetTile: string;
  wetTileGrout: string;
  poolDeck: string;
  poolDeckSeam: string;
  saunaWood: string;
  saunaSlat: string;
  saunaGlow: string;
  voidBg: string;
  voidHatch: string;
  voidBorder: string;

  // Pool detail
  poolCoping: string;
  poolLaneLine: string;
  poolRopeFloatA: string;
  poolRopeFloatB: string;
  poolCaustic: string;
  poolLadder: string;
  poolBlock: string;

  // Architecture (walls, glazing, doors, connectors)
  wallPoche: string;
  wallStroke: string;
  wallGlassFrame: string;
  wallGlassFill: string;
  wallGlassSheen: string;
  wallWetPoche: string;
  wallWetEdge: string;
  doorLeaf: string;
  doorArc: string;
  doorThreshold: string;
  stairFill: string;
  stairTread: string;
  stairArrow: string;
  elevatorCab: string;
  elevatorCross: string;

  // Exterior site apron
  asphalt: string;
  asphaltGrain: string;
  asphaltLine: string;
  asphaltCrosswalk: string;
  sidewalk: string;
  sidewalkJoint: string;
  curb: string;
  lawn: string;
  lawnDetail: string;
  fence: string;
  industrialLot: string;
  industrialSeam: string;
  hazardYellow: string;
  hazardDark: string;
  shadow: string;
  shadowStrong: string;
  // Unified directional cast shadows (soft neutral warm-slate) & wall ambient occlusion
  castShadow: string;
  wallAo: string;
  treeCanopyOuter: string;
  treeCanopyMid: string;
  treeCanopyLight: string;
  treeOutline: string;
  carBodies: readonly string[];
  carGlass: string;
  carGlassSheen: string;
  carOutline: string;
  bikeMetal: string;

  // Equipment CAD materials
  metalDark: string;
  metalMid: string;
  metalLight: string;
  chrome: string;
  padDark: string;
  padMid: string;
  padHighlight: string;
  woodEquip: string;
  woodEquipDark: string;
  ceramic: string;
  ceramicRim: string;
  waterTint: string;
  plateRed: string;
  plateBlue: string;
  plateYellow: string;
  plateGreen: string;
  kbAccentA: string;
  kbAccentB: string;
  kbAccentC: string;
  equipStroke: string;
  equipInnerLine: string;

  // Telemetry overlays: route, superset, selection, routine, underlay
  routeCore: string;
  routeMid: string;
  routeGlow: string;
  routeHalo: string;
  routeDim: string;
  athleteRing: string;
  athleteFill: string;
  athleteStroke: string;
  transferBadgeBg: string;
  transferBadgeText: string;
  transferBadgeBorder: string;
  selectionStroke: string;
  selectionFill: string;
  hoverStroke: string;
  hoverFill: string;
  supersetStroke: string;
  supersetCrossFloor: string;
  supersetBadgeBg: string;
  supersetBadgeText: string;
  routineLine: string;
  routineBadgeBg: string;
  routineBadgeText: string;
  calibrationLine: string;
  calibrationPin: string;
  calibrationTextBg: string;

  // Lane B: cached micro-surface material textures
  concreteGrainA: string;
  concreteGrainB: string;
  woodGrainDark: string;
  woodEndJoint: string;
  rubberBrush: string;
  turfMowLight: string;
  turfMowDark: string;
  asphaltAggregateA: string;
  asphaltAggregateB: string;

  // Lane B: organic ink-and-wash canopy & crisp architectural vehicles
  treeCanopySun: string;
  treeCanopyShade: string;
  treeInk: string;
  carRoof: string;
  carPanelSeam: string;

  // Desaturation neutral swatch
  neutralGrey: string;
}

export const TOPDOWN_PALETTES: Record<TopDownTheme, TopDownPalette> = {
  print: {
    theme: 'print',

    deskBg: '#1C2026',
    deskGrid: 'rgba(255, 255, 255, 0.035)',
    deskVignette: 'rgba(8, 10, 14, 0.42)',
    sheetShadow: 'rgba(8, 10, 14, 0.56)',
    sheetBg: '#F4F2EC',
    sheetFrame: '#2A2F36',
    sheetFrameSubtle: '#BDB8AC',
    sheetHeaderBg: '#EAE6DC',

    inkPrimary: '#1E232A',
    inkSecondary: '#3E454F',
    inkMuted: '#686F79',
    inkSubtle: '#8E949D',
    roomLabel: 'rgba(30, 35, 42, 0.58)',

    concrete: '#D8D5CD',
    concreteSeam: '#C4C0B6',
    concreteSpeck: 'rgba(42, 47, 54, 0.08)',
    wood: '#D9B684',
    woodAlt: '#CFA874',
    woodGrain: '#B58E5B',
    rubber: '#C2C0B8',
    rubberSeam: '#B5B2A8',
    rubberSpeck: 'rgba(42, 47, 54, 0.08)',
    turf: '#7D9476',
    turfStripe: '#869D7F',
    turfLine: 'rgba(248, 250, 245, 0.82)',
    mat: '#6A7A86',
    matSeam: '#5B6A75',
    tile: '#E6E2D8',
    tileGrout: '#CEC9BC',
    wetTile: '#BCC5C9',
    wetTileGrout: '#A4B0B6',
    poolDeck: '#D4CFC4',
    poolDeckSeam: '#BDB7AA',
    saunaWood: '#B9834F',
    saunaSlat: '#986638',
    saunaGlow: '#E86F33',
    voidBg: '#ECE9E2',
    voidHatch: '#C6C0B4',
    voidBorder: '#7A8088',

    poolCoping: '#E5E0D5',
    poolLaneLine: 'rgba(14, 66, 92, 0.52)',
    poolRopeFloatA: '#E55A4A',
    poolRopeFloatB: '#F2F7F8',
    poolCaustic: 'rgba(255, 255, 255, 0.24)',
    poolLadder: '#D9E0E4',
    poolBlock: '#EFECE6',

    wallPoche: '#252A32',
    wallStroke: '#15181E',
    wallGlassFrame: '#3E4752',
    wallGlassFill: '#C7DFE6',
    wallGlassSheen: 'rgba(255, 255, 255, 0.65)',
    wallWetPoche: '#45515C',
    wallWetEdge: '#8EA2AD',
    doorLeaf: '#252A32',
    doorArc: 'rgba(37, 42, 50, 0.45)',
    doorThreshold: 'rgba(37, 42, 50, 0.28)',
    stairFill: '#DDD9CF',
    stairTread: '#3A414A',
    stairArrow: '#252A32',
    elevatorCab: '#CFCBC2',
    elevatorCross: '#4A525C',

    asphalt: '#494E56',
    asphaltGrain: 'rgba(255, 255, 255, 0.04)',
    asphaltLine: 'rgba(235, 238, 242, 0.68)',
    asphaltCrosswalk: 'rgba(242, 244, 246, 0.82)',
    sidewalk: '#DDDAD1',
    sidewalkJoint: '#C2BEB3',
    curb: '#A8A49A',
    lawn: '#7E916A',
    lawnDetail: '#6C7E59',
    fence: '#7A5B3E',
    industrialLot: '#B5B2AA',
    industrialSeam: '#9A978E',
    hazardYellow: '#D4A12A',
    hazardDark: '#30353D',
    shadow: 'rgba(58, 52, 44, 0.20)',
    shadowStrong: 'rgba(48, 42, 36, 0.30)',
    castShadow: '#4A443C',
    wallAo: '#3E3A33',
    treeCanopyOuter: '#4D6A3B',
    treeCanopyMid: '#68894B',
    treeCanopyLight: '#89AA63',
    treeOutline: '#2E4223',
    carBodies: ['#4C535D', '#D8DCE2', '#7E8692', '#31363F', '#B2B8C2'],
    carGlass: '#242A33',
    carGlassSheen: 'rgba(220, 232, 245, 0.38)',
    carOutline: '#1E232A',
    bikeMetal: '#2A3038',

    metalDark: '#262B33',
    metalMid: '#525A66',
    metalLight: '#8E97A4',
    chrome: '#D4DBE4',
    padDark: '#2C313A',
    padMid: '#4A515E',
    padHighlight: '#737B89',
    woodEquip: '#C99E68',
    woodEquipDark: '#9A7244',
    ceramic: '#EAE7DF',
    ceramicRim: '#B4B0A6',
    waterTint: '#72C2D4',
    plateRed: '#C8423B',
    plateBlue: '#356BA8',
    plateYellow: '#D4A12A',
    plateGreen: '#3E8255',
    kbAccentA: '#C8423B',
    kbAccentB: '#356BA8',
    kbAccentC: '#D4A12A',
    equipStroke: '#1B1F26',
    equipInnerLine: 'rgba(244, 242, 236, 0.35)',

    routeCore: '#FFF8E4',
    routeMid: '#FFCF67',
    routeGlow: '#F47432',
    routeHalo: 'rgba(244, 116, 50, 0.34)',
    routeDim: 'rgba(255, 224, 178, 0.45)',
    athleteRing: '#F47432',
    athleteFill: '#FFF8E4',
    athleteStroke: '#252A32',
    transferBadgeBg: '#252A32',
    transferBadgeText: '#FFF8E4',
    transferBadgeBorder: '#FFA841',
    selectionStroke: '#F47432',
    selectionFill: 'rgba(244, 116, 50, 0.16)',
    hoverStroke: 'rgba(37, 42, 50, 0.65)',
    hoverFill: 'rgba(255, 255, 255, 0.24)',
    supersetStroke: '#3841A7',
    supersetCrossFloor: '#CF4238',
    supersetBadgeBg: '#1E232A',
    supersetBadgeText: '#FFCF67',
    routineLine: '#2B5EA8',
    routineBadgeBg: '#2B5EA8',
    routineBadgeText: '#F4F2EC',
    calibrationLine: '#CF4238',
    calibrationPin: '#FFA841',
    calibrationTextBg: '#1E232A',

    // Lane B micro-surface textures
    concreteGrainA: 'rgba(110, 105, 92, 0.10)',
    concreteGrainB: 'rgba(255, 252, 244, 0.16)',
    woodGrainDark: 'rgba(122, 82, 40, 0.26)',
    woodEndJoint: 'rgba(124, 88, 48, 0.34)',
    rubberBrush: 'rgba(58, 61, 66, 0.10)',
    turfMowLight: 'rgba(196, 220, 176, 0.20)',
    turfMowDark: 'rgba(52, 72, 46, 0.16)',
    asphaltAggregateA: 'rgba(255, 255, 255, 0.05)',
    asphaltAggregateB: 'rgba(10, 12, 16, 0.22)',

    // Lane B organic canopy & vehicles
    treeCanopySun: '#A1BD72',
    treeCanopyShade: '#3A5330',
    treeInk: '#26391F',
    carRoof: '#393F49',
    carPanelSeam: 'rgba(18, 22, 28, 0.30)',

    neutralGrey: '#808080',
  },

  blueprint: {
    theme: 'blueprint',

    deskBg: '#0F141B',
    deskGrid: 'rgba(116, 152, 194, 0.06)',
    deskVignette: 'rgba(4, 7, 11, 0.55)',
    sheetShadow: 'rgba(2, 4, 8, 0.72)',
    sheetBg: '#141B24',
    sheetFrame: '#3B4A5E',
    sheetFrameSubtle: '#1F2A38',
    sheetHeaderBg: '#18212D',

    inkPrimary: '#E3ECF5',
    inkSecondary: '#AFC1D4',
    inkMuted: '#7E93AA',
    inkSubtle: '#54687E',
    roomLabel: 'rgba(175, 193, 212, 0.36)',

    concrete: '#1B2430',
    concreteSeam: '#243140',
    concreteSpeck: 'rgba(175, 198, 224, 0.05)',
    wood: '#2C2721',
    woodAlt: '#26221C',
    woodGrain: '#3C342B',
    rubber: '#171E28',
    rubberSeam: '#232E3C',
    rubberSpeck: 'rgba(148, 174, 204, 0.08)',
    turf: '#1C2C26',
    turfStripe: '#21342D',
    turfLine: 'rgba(168, 210, 192, 0.38)',
    mat: '#1F2B38',
    matSeam: '#2A394A',
    tile: '#1C2531',
    tileGrout: '#273444',
    wetTile: '#1A2A34',
    wetTileGrout: '#253B48',
    poolDeck: '#1D2733',
    poolDeckSeam: '#293646',
    saunaWood: '#33251B',
    saunaSlat: '#4A3628',
    saunaGlow: '#F47432',
    voidBg: '#10161E',
    voidHatch: '#222F3E',
    voidBorder: '#3B4A5E',

    poolCoping: '#2D3E50',
    poolLaneLine: 'rgba(134, 222, 214, 0.48)',
    poolRopeFloatA: '#F47432',
    poolRopeFloatB: '#C7EEF2',
    poolCaustic: 'rgba(217, 247, 242, 0.2)',
    poolLadder: '#9AB2C8',
    poolBlock: '#3A4D61',

    wallPoche: '#3B4A5E',
    wallStroke: '#5B708B',
    wallGlassFrame: '#6C87A6',
    wallGlassFill: 'rgba(104, 184, 214, 0.28)',
    wallGlassSheen: 'rgba(200, 236, 250, 0.45)',
    wallWetPoche: '#31495E',
    wallWetEdge: '#5E85A3',
    doorLeaf: '#8FA8C4',
    doorArc: 'rgba(143, 168, 196, 0.45)',
    doorThreshold: 'rgba(143, 168, 196, 0.24)',
    stairFill: '#1B2532',
    stairTread: '#6C84A0',
    stairArrow: '#BFD2E6',
    elevatorCab: '#1E2A38',
    elevatorCross: '#6C84A0',

    asphalt: '#111720',
    asphaltGrain: 'rgba(175, 198, 224, 0.03)',
    asphaltLine: 'rgba(128, 154, 184, 0.34)',
    asphaltCrosswalk: 'rgba(156, 182, 212, 0.42)',
    sidewalk: '#18212C',
    sidewalkJoint: '#243140',
    curb: '#324256',
    lawn: '#162520',
    lawnDetail: '#1D322B',
    fence: '#45576B',
    industrialLot: '#19222C',
    industrialSeam: '#263444',
    hazardYellow: '#C99630',
    hazardDark: '#10151C',
    shadow: 'rgba(16, 26, 40, 0.34)',
    shadowStrong: 'rgba(10, 18, 30, 0.48)',
    castShadow: '#2E4256',
    wallAo: '#243341',
    treeCanopyOuter: '#1E3A30',
    treeCanopyMid: '#284D3F',
    treeCanopyLight: '#366553',
    treeOutline: '#4B7B68',
    carBodies: ['#253242', '#3A4A5E', '#2D3C4E', '#1E2A38', '#46586E'],
    carGlass: '#0F151D',
    carGlassSheen: 'rgba(150, 190, 230, 0.28)',
    carOutline: '#566E88',
    bikeMetal: '#7E98B4',

    metalDark: '#2A3646',
    metalMid: '#4E627A',
    metalLight: '#7E96B2',
    chrome: '#BBD0E6',
    padDark: '#202B38',
    padMid: '#37485C',
    padHighlight: '#5A718C',
    woodEquip: '#6E5338',
    woodEquipDark: '#4D3925',
    ceramic: '#394A5E',
    ceramicRim: '#586E87',
    waterTint: '#2BB8C6',
    plateRed: '#D4524A',
    plateBlue: '#4A84C8',
    plateYellow: '#E0B03E',
    plateGreen: '#4EA06B',
    kbAccentA: '#D4524A',
    kbAccentB: '#4A84C8',
    kbAccentC: '#E0B03E',
    equipStroke: '#9AB2CC',
    equipInnerLine: 'rgba(227, 236, 245, 0.28)',

    routeCore: '#FFF8E4',
    routeMid: '#FFCF67',
    routeGlow: '#F47432',
    routeHalo: 'rgba(255, 168, 65, 0.42)',
    routeDim: 'rgba(255, 207, 103, 0.36)',
    athleteRing: '#FFCF67',
    athleteFill: '#FFF8E4',
    athleteStroke: '#0F141B',
    transferBadgeBg: '#0F141B',
    transferBadgeText: '#FFCF67',
    transferBadgeBorder: '#FFA841',
    selectionStroke: '#FFA841',
    selectionFill: 'rgba(255, 168, 65, 0.18)',
    hoverStroke: 'rgba(227, 236, 245, 0.68)',
    hoverFill: 'rgba(227, 236, 245, 0.08)',
    supersetStroke: '#86DED6',
    supersetCrossFloor: '#F47432',
    supersetBadgeBg: '#0F141B',
    supersetBadgeText: '#FFCF67',
    routineLine: '#86DED6',
    routineBadgeBg: '#2BB8C6',
    routineBadgeText: '#0F141B',
    calibrationLine: '#FFA841',
    calibrationPin: '#FFCF67',
    calibrationTextBg: '#0F141B',

    // Lane B micro-surface textures
    concreteGrainA: 'rgba(175, 198, 224, 0.06)',
    concreteGrainB: 'rgba(28, 40, 56, 0.16)',
    woodGrainDark: 'rgba(0, 0, 0, 0.34)',
    woodEndJoint: 'rgba(120, 100, 78, 0.20)',
    rubberBrush: 'rgba(148, 174, 204, 0.10)',
    turfMowLight: 'rgba(168, 210, 192, 0.12)',
    turfMowDark: 'rgba(2, 8, 6, 0.24)',
    asphaltAggregateA: 'rgba(175, 198, 224, 0.04)',
    asphaltAggregateB: 'rgba(0, 0, 0, 0.26)',

    // Lane B organic canopy & vehicles
    treeCanopySun: '#4A8567',
    treeCanopyShade: '#12281F',
    treeInk: '#69A28E',
    carRoof: '#0A0F16',
    carPanelSeam: 'rgba(150, 185, 220, 0.20)',

    neutralGrey: '#808080',
  },
};

export interface VariantAccentStyle {
  frame: string;
  pad: string;
  accent: string;
}

export function getVariantStyle(
  variant: StationVariant | undefined,
  palette: TopDownPalette,
): VariantAccentStyle {
  const isBlueprint = palette.theme === 'blueprint';
  switch (variant) {
    case 'pro_steel':
      return {
        frame: isBlueprint ? '#8AA6C4' : '#5E6876',
        pad: isBlueprint ? '#2D4866' : '#324B6B',
        accent: '#3B82C4',
      };
    case 'retro_gold':
      return {
        frame: isBlueprint ? '#B8944A' : '#8A6B2F',
        pad: isBlueprint ? '#523824' : '#6A4426',
        accent: '#D6A136',
      };
    case 'stealth_black':
      return {
        frame: isBlueprint ? '#4C5B6E' : '#1E2228',
        pad: isBlueprint ? '#25303E' : '#2C313A',
        accent: isBlueprint ? '#7E96B2' : '#58606E',
      };
    case 'boutique_teal':
      return {
        frame: isBlueprint ? '#7EA6B8' : '#7C8B94',
        pad: isBlueprint ? '#1E525E' : '#2B7A84',
        accent: '#2BB8C6',
      };
    case 'wood_craft':
      return {
        frame: isBlueprint ? '#8C6B48' : '#8E673E',
        pad: isBlueprint ? '#264638' : '#355B47',
        accent: '#C99E68',
      };
    case 'standard':
    default:
      return {
        frame: palette.metalDark,
        pad: isBlueprint ? '#4B282C' : '#5B2B30',
        accent: palette.plateRed,
      };
  }
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHexRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

function sampleRampRgb(ramp: readonly string[], t: number): RgbColor {
  const clamped = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
  if (ramp.length === 0) return { r: 0, g: 0, b: 0 };
  if (ramp.length === 1 || clamped <= 0) return parseHexRgb(ramp[0]);
  if (clamped >= 1) return parseHexRgb(ramp[ramp.length - 1]);

  const scaled = clamped * (ramp.length - 1);
  const idx = Math.min(ramp.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = parseHexRgb(ramp[idx]);
  const b = parseHexRgb(ramp[idx + 1]);
  return {
    r: a.r + (b.r - a.r) * frac,
    g: a.g + (b.g - a.g) * frac,
    b: a.b + (b.b - a.b) * frac,
  };
}

export function sampleSolarDistance(t: number): string {
  const { r, g, b } = sampleRampRgb(SOLAR_DISTANCE_RAMP, t);
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function sampleSolarDistanceRgba(t: number, alpha: number): string {
  const { r, g, b } = sampleRampRgb(SOLAR_DISTANCE_RAMP, t);
  const a = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

export function sampleOceanDepth(t: number): string {
  const { r, g, b } = sampleRampRgb(OCEAN_DEPTH_RAMP, t);
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function sampleOceanDepthRgba(t: number, alpha: number): string {
  const { r, g, b } = sampleRampRgb(OCEAN_DEPTH_RAMP, t);
  const a = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

export function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  const a = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

/**
 * Deterministic, seed-only PRNG (mulberry32). Produces a stable [0, 1) stream
 * for seeded procedural detail — zero dependency on `Math.random()`, so renders
 * stay byte-identical across passes and machines.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MuscleTerritoryStyle {
  key: string;
  shortLabel: string;
  fill: string;
  stroke: string;
  badgeBg: string;
  badgeText: string;
}

interface MuscleEditorialSwatch {
  shortLabel: string;
  accentHex: string;
  darkBgHex: string;
  lightTextHex: string;
}

export const MUSCLE_TERRITORY_SWATCHES: Record<string, MuscleEditorialSwatch> = {
  quads: {
    shortLabel: 'QUADS',
    accentHex: '#C45C3E',
    darkBgHex: '#422018',
    lightTextHex: '#FCEAE4',
  },
  hamstrings: {
    shortLabel: 'HAMS',
    accentHex: '#A64D57',
    darkBgHex: '#3B1C20',
    lightTextHex: '#F9E6E8',
  },
  glutes: {
    shortLabel: 'GLUTES',
    accentHex: '#B85D68',
    darkBgHex: '#3F1F24',
    lightTextHex: '#FAE8EB',
  },
  calves: {
    shortLabel: 'CALVES',
    accentHex: '#9C6B4E',
    darkBgHex: '#35241A',
    lightTextHex: '#F6ECE5',
  },
  chest: {
    shortLabel: 'CHEST',
    accentHex: '#3F6E9C',
    darkBgHex: '#182C3E',
    lightTextHex: '#E5F0FA',
  },
  back: {
    shortLabel: 'BACK',
    accentHex: '#2F7D7A',
    darkBgHex: '#133332',
    lightTextHex: '#E3F5F4',
  },
  shoulders: {
    shortLabel: 'SHOULDERS',
    accentHex: '#7A609C',
    darkBgHex: '#2C223B',
    lightTextHex: '#EFEAF8',
  },
  arms: {
    shortLabel: 'ARMS',
    accentHex: '#B37E38',
    darkBgHex: '#3D2B13',
    lightTextHex: '#FAF0E2',
  },
  core: {
    shortLabel: 'CORE',
    accentHex: '#4E825A',
    darkBgHex: '#1B3020',
    lightTextHex: '#E7F4EA',
  },
  cardio: {
    shortLabel: 'CARDIO',
    accentHex: '#2E8B9E',
    darkBgHex: '#12363E',
    lightTextHex: '#E2F5F8',
  },
  full_body: {
    shortLabel: 'FULL',
    accentHex: '#687687',
    darkBgHex: '#242B33',
    lightTextHex: '#ECEFF3',
  },
};

const MUSCLE_ALIASES: Record<string, keyof typeof MUSCLE_TERRITORY_SWATCHES> = {
  quads: 'quads',
  quadriceps: 'quads',
  legs: 'quads',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  adductors: 'glutes',
  abductors: 'glutes',
  calves: 'calves',
  chest: 'chest',
  pectorals: 'chest',
  pecs: 'chest',
  back: 'back',
  lats: 'back',
  upper_back: 'back',
  lower_back: 'back',
  traps: 'back',
  shoulders: 'shoulders',
  delts: 'shoulders',
  deltoids: 'shoulders',
  arms: 'arms',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  core: 'core',
  abdominals: 'core',
  abs: 'core',
  obliques: 'core',
  cardio: 'cardio',
  conditioning: 'cardio',
  full_body: 'full_body',
};

export function getMuscleTerritoryStyle(
  muscleGroup: string,
  theme: TopDownTheme,
): MuscleTerritoryStyle {
  const normalized = muscleGroup.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const key = MUSCLE_ALIASES[normalized] ?? 'full_body';
  const swatch = MUSCLE_TERRITORY_SWATCHES[key];
  const customShortLabel =
    MUSCLE_ALIASES[normalized] !== undefined
      ? swatch.shortLabel
      : muscleGroup.trim().toUpperCase().slice(0, 9) || swatch.shortLabel;

  const isBlueprint = theme === 'blueprint';
  return {
    key,
    shortLabel: customShortLabel,
    fill: withAlpha(swatch.accentHex, isBlueprint ? 0.24 : 0.17),
    stroke: withAlpha(swatch.accentHex, isBlueprint ? 0.78 : 0.68),
    badgeBg: isBlueprint ? swatch.darkBgHex : swatch.accentHex,
    badgeText: swatch.lightTextHex,
  };
}

export function sampleFlowRibbonColors(
  weight: number,
  theme: TopDownTheme,
): { core: string; glow: string; badgeBg: string; badgeText: string } {
  const w = Number.isFinite(weight) ? Math.max(0, Math.min(1, weight)) : 0;
  const isBlueprint = theme === 'blueprint';
  const rampT = 0.56 + w * 0.34;
  return {
    core: sampleSolarDistanceRgba(rampT, (isBlueprint ? 0.34 : 0.28) + w * 0.52),
    glow: sampleSolarDistanceRgba(Math.min(1, rampT + 0.08), (isBlueprint ? 0.18 : 0.14) + w * 0.26),
    badgeBg: isBlueprint ? '#141B24' : '#252A32',
    badgeText: '#FFCF67',
  };
}
