import type { HevyExerciseTemplate, HevyWorkout, HevyWorkoutExercise } from '@/lib/hevy/types';
import { STATION_BY_KIND } from './catalog';
import { extractGymTags, gymMatchesTag } from './mapper';
import { getAllStations, type GymLevel, type GymSpec, type GymStation, type StationKind } from './schema';

export const TAXONOMY_PROPOSAL_SCHEMA = 'hevy-taxonomy-proposal/0.1-beta' as const;

export const COARSE_EQUIPMENT_TYPES: ReadonlySet<string> = new Set([
  'machine',
  'other',
  'cable',
  'cardio',
]);

export type CanonicalMachineArchetypeId =
  | 'dual_pulley_cable_stack'
  | 'plate_loaded_45_leg_press'
  | 'lat_pulldown_selectorized'
  | 'concept2_flywheel_erg'
  | 'smith_counterbalanced_rail'
  | 'aquatic_lap_lane'
  | 'preacher_cam_curl'
  | 'hack_pendulum_squat'
  | 'selectorized_leg_lever'
  | 'plate_loaded_chest_row'
  | 'air_fan_bike_erg'
  | 'motorized_curved_treadmill'
  | 'ab_wheel_floor_core'
  | 'calibrated_barbell_rack'
  | 'fixed_dumbbell_bench'
  | 'kettlebell_ballistic_zone'
  | 'calisthenics_rig_suspension';

export type ResistanceProfile =
  | 'pulley_stack'
  | 'plate_loaded_leverage'
  | 'selectorized_cam'
  | 'flywheel_air'
  | 'counterbalanced_rail'
  | 'aquatic_drag'
  | 'free_gravity'
  | 'bodyweight_suspension';

export type PrVarianceRisk = 'high' | 'medium' | 'low';

export interface MachineArchetypeDefinition {
  id: CanonicalMachineArchetypeId;
  label: string;
  preferredStationKinds: readonly StationKind[];
  resistanceProfile: ResistanceProfile;
  prVarianceRisk: PrVarianceRisk;
  biomechanicsNote: string;
  keywords: readonly string[];
}

export const MACHINE_ARCHETYPE_CATALOG: readonly MachineArchetypeDefinition[] = [
  {
    id: 'dual_pulley_cable_stack',
    label: 'Dual-Pulley Cable Stack',
    preferredStationKinds: ['cable_crossover', 'cable_tower'],
    resistanceProfile: 'pulley_stack',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Cable pulley ratios (1:1 vs 2:1) vary by gym — bind PRs to station ID to avoid false regressions when switching clubs.',
    keywords: [
      'cable crossover',
      'cable fly',
      'cable chest fly',
      'seated cable row',
      'cable row',
      'tricep pushdown',
      'cable pushdown',
      'face pull',
      'cable curl',
      'cable lateral raise',
      'cable press',
      'functional trainer',
      'cable crunch',
      'cable woodchop',
      'cable',
    ],
  },
  {
    id: 'lat_pulldown_selectorized',
    label: 'Selectorized Lat Pulldown Stack',
    preferredStationKinds: ['lat_pulldown', 'cable_tower'],
    resistanceProfile: 'pulley_stack',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Overhead pulley friction, thigh-pad leverage, and stack gearing (1:1 vs dual-pulley) shift apparent load by 15-30% across clubs.',
    keywords: [
      'lat pulldown',
      'straight arm pulldown',
      'single arm pulldown',
      'close grip pulldown',
      'wide grip pulldown',
      'pulldown',
    ],
  },
  {
    id: 'plate_loaded_45_leg_press',
    label: 'Plate-Loaded 45° Leg Press Sled',
    preferredStationKinds: ['leg_press'],
    resistanceProfile: 'plate_loaded_leverage',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Sled tare weight (35-75 kg), rail incline (35° vs 45°), and bearing drag make cross-gym leg press totals non-comparable without station binding.',
    keywords: [
      'leg press',
      '45 leg press',
      'horizontal leg press',
      'single leg press',
      'vertical leg press',
    ],
  },
  {
    id: 'hack_pendulum_squat',
    label: 'Hack / Pendulum Squat Carriage',
    preferredStationKinds: [],
    resistanceProfile: 'plate_loaded_leverage',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Pivot arc and carriage counterweight dramatically alter bottom-position torque — log PRs per machine model or station ID.',
    keywords: [
      'pendulum squat',
      'hack squat',
      'belt squat',
      'v squat',
      'sissy squat machine',
    ],
  },
  {
    id: 'selectorized_leg_lever',
    label: 'Selectorized Leg Lever / Cam Machine',
    preferredStationKinds: ['leg_press'],
    resistanceProfile: 'selectorized_cam',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Eccentric cam shapes and lever arm lengths differ per OEM (Technogym vs Cybex vs Nautilus), creating non-linear load curves.',
    keywords: [
      'leg extension',
      'leg curl',
      'seated leg curl',
      'lying leg curl',
      'hamstring curl',
      'hip adductor',
      'hip abductor',
      'standing calf raise machine',
      'seated calf raise',
      'calf raise',
      'hip thrust machine',
      'glute drive',
    ],
  },
  {
    id: 'plate_loaded_chest_row',
    label: 'Converging Plate-Loaded Press / Row',
    preferredStationKinds: [],
    resistanceProfile: 'plate_loaded_leverage',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Converging lever geometry and starting arm mass vary across plate-loaded press/row frames; scope PRs to the specific station.',
    keywords: [
      'chest press machine',
      'iso lateral',
      'chest supported row',
      't bar row',
      'leverage row',
      'machine row',
      'machine chest press',
      'shoulder press machine',
      'machine shoulder press',
      'pec deck',
      'butterfly',
      'rear delt fly',
      'reverse pec deck',
      'dip machine',
    ],
  },
  {
    id: 'smith_counterbalanced_rail',
    label: 'Counterbalanced Smith Rail',
    preferredStationKinds: ['smith_machine'],
    resistanceProfile: 'counterbalanced_rail',
    prVarianceRisk: 'high',
    biomechanicsNote:
      'Smith bar tare weights range from 7 kg (counterbalanced) to 20 kg (unbalanced) with 0° vs 7° rail pitch — track loads per station.',
    keywords: [
      'smith machine',
      'incline smith',
      'smith press',
      'smith squat',
      'smith bench',
      'smith incline',
      'smith calf',
      'smith rdl',
      'smith',
    ],
  },
  {
    id: 'preacher_cam_curl',
    label: 'Preacher Bench / Cam Curl',
    preferredStationKinds: ['preacher_curl'],
    resistanceProfile: 'selectorized_cam',
    prVarianceRisk: 'medium',
    biomechanicsNote:
      'Pad angle (45° vs 60°) and cam vs free EZ-bar loading change peak elbow torque at the bottom stretch.',
    keywords: [
      'preacher curl',
      'preacher',
      'spider curl',
      'machine bicep curl',
      'bicep curl machine',
      'ez bar curl',
      'concentration curl',
    ],
  },
  {
    id: 'concept2_flywheel_erg',
    label: 'Flywheel Air Ergometer (RowErg / SkiErg)',
    preferredStationKinds: ['rowing_machine', 'ski_erg'],
    resistanceProfile: 'flywheel_air',
    prVarianceRisk: 'medium',
    biomechanicsNote:
      'Air-flywheel damper settings map to different drag factors as fan cages collect dust — normalize splits by drag factor (115-130).',
    keywords: [
      'concept2',
      'rowing erg',
      'rowerg',
      'rowing machine',
      'rowing',
      'rower',
      'ski erg',
      'skierg',
    ],
  },
  {
    id: 'air_fan_bike_erg',
    label: 'Air-Fan Resistance Bike / BikeErg',
    preferredStationKinds: ['bike_erg'],
    resistanceProfile: 'flywheel_air',
    prVarianceRisk: 'medium',
    biomechanicsNote:
      'Assault Bike, Echo Bike, and BikeErg wattage formulas diverge sharply — bind calorie and watt PRs to the specific bike model.',
    keywords: [
      'assault bike',
      'echo bike',
      'air bike',
      'bikeerg',
      'bike erg',
      'stationary bike',
      'spin bike',
      'cycling',
    ],
  },
  {
    id: 'motorized_curved_treadmill',
    label: 'Motorized / Non-Motorized Curved Treadmill',
    preferredStationKinds: ['treadmill'],
    resistanceProfile: 'flywheel_air',
    prVarianceRisk: 'medium',
    biomechanicsNote:
      'Slatted and curved non-motorized decks demand ~15-20% higher metabolic output at the same pace than flat belt treadmills.',
    keywords: [
      'treadmill',
      'woodway',
      'curved runner',
      'incline walk',
      'sprint interval',
      'run',
    ],
  },
  {
    id: 'aquatic_lap_lane',
    label: '25m / 50m Aquatic Lap Lane',
    preferredStationKinds: ['lap_pool'],
    resistanceProfile: 'aquatic_drag',
    prVarianceRisk: 'medium',
    biomechanicsNote:
      'Pool length (25m SCM vs 50m LCM vs 25yd SCY) alters turn-push cadence and pace per 100m — record pool length per facility.',
    keywords: [
      'freestyle swim',
      'lap pool',
      'swimming',
      'swim',
      'breaststroke',
      'backstroke',
      'butterfly swim',
    ],
  },
  {
    id: 'ab_wheel_floor_core',
    label: 'Floor / Unstable Core & Turf Apparatus',
    preferredStationKinds: ['ab_mat'],
    resistanceProfile: 'bodyweight_suspension',
    prVarianceRisk: 'low',
    biomechanicsNote:
      'Surface friction (rubber vs turf vs mat) and sled drag vary across facilities, affecting effort on rollouts, carries, and sleds.',
    keywords: [
      'ab wheel',
      'rollout',
      'plank',
      'crunch',
      'sit up',
      'russian twist',
      'dead bug',
      'sled push',
      'sled pull',
      'prowler',
      'battle rope',
      'farmers walk',
      'farmer carry',
      'turf',
    ],
  },
  {
    id: 'calibrated_barbell_rack',
    label: 'Olympic Barbell & Competition Rack / Platform',
    preferredStationKinds: ['power_rack', 'bench_press', 'deadlift_platform'],
    resistanceProfile: 'free_gravity',
    prVarianceRisk: 'medium',
    biomechanicsNote:
      'Barbell whip, knurling, calibrated plate tolerance, and bench pad height/width influence peak 1RM stability across clubs.',
    keywords: [
      'barbell',
      'squat',
      'bench press',
      'deadlift',
      'romanian deadlift',
      'rdl',
      'overhead press',
      'military press',
      'hip thrust',
      'trap bar',
      'rack pull',
      'clean',
      'snatch',
    ],
  },
  {
    id: 'fixed_dumbbell_bench',
    label: 'Free-Weight Dumbbell Rack & Adjustable Bench',
    preferredStationKinds: ['dumbbell_rack', 'incline_bench'],
    resistanceProfile: 'free_gravity',
    prVarianceRisk: 'low',
    biomechanicsNote:
      'Free gravity loading transfers well across clubs; note dumbbell step increments (2 kg vs 2.5 kg vs 5 lb) when tracking micro-PRs.',
    keywords: [
      'incline dumbbell',
      'incline db',
      'dumbbell',
      'lateral raise',
      'split squat',
      'bulgarian',
      'lunge',
      'hammer curl',
      'arnold press',
      'skullcrusher',
      'chest fly',
    ],
  },
  {
    id: 'kettlebell_ballistic_zone',
    label: 'Competition Kettlebell Ballistic Zone',
    preferredStationKinds: ['kettlebell_zone'],
    resistanceProfile: 'free_gravity',
    prVarianceRisk: 'low',
    biomechanicsNote:
      'Cast-iron vs steel competition bell handle geometry shifts grip fatigue slightly; mass transfers directly across gyms.',
    keywords: ['kettlebell', 'swing', 'turkish get up', 'goblet'],
  },
  {
    id: 'calisthenics_rig_suspension',
    label: 'Pull-Up Rig / Parallel Bars / Suspension',
    preferredStationKinds: ['pullup_rig'],
    resistanceProfile: 'bodyweight_suspension',
    prVarianceRisk: 'low',
    biomechanicsNote:
      'Bar diameter, knurling, and dip bar spacing change leverage slightly; track added external load + bodyweight for clean PRs.',
    keywords: [
      'pull up',
      'chin up',
      'dip',
      'hanging leg raise',
      'toes to bar',
      'muscle up',
      'ring',
      'trx',
      'suspension',
    ],
  },
];

export const ARCHETYPE_BY_ID: Readonly<Record<CanonicalMachineArchetypeId, MachineArchetypeDefinition>> =
  Object.fromEntries(MACHINE_ARCHETYPE_CATALOG.map((def) => [def.id, def])) as Record<
    CanonicalMachineArchetypeId,
    MachineArchetypeDefinition
  >;

const STATION_KIND_TO_ARCHETYPE: Readonly<Partial<Record<StationKind, CanonicalMachineArchetypeId>>> = {
  cable_crossover: 'dual_pulley_cable_stack',
  cable_tower: 'dual_pulley_cable_stack',
  lat_pulldown: 'lat_pulldown_selectorized',
  leg_press: 'plate_loaded_45_leg_press',
  smith_machine: 'smith_counterbalanced_rail',
  preacher_curl: 'preacher_cam_curl',
  rowing_machine: 'concept2_flywheel_erg',
  ski_erg: 'concept2_flywheel_erg',
  bike_erg: 'air_fan_bike_erg',
  treadmill: 'motorized_curved_treadmill',
  lap_pool: 'aquatic_lap_lane',
  ab_mat: 'ab_wheel_floor_core',
  power_rack: 'calibrated_barbell_rack',
  bench_press: 'calibrated_barbell_rack',
  deadlift_platform: 'calibrated_barbell_rack',
  incline_bench: 'fixed_dumbbell_bench',
  dumbbell_rack: 'fixed_dumbbell_bench',
  kettlebell_zone: 'kettlebell_ballistic_zone',
  pullup_rig: 'calisthenics_rig_suspension',
};

const EQUIPMENT_BRAND_PHRASES: readonly string[] = [
  'hammer strength',
  'life fitness',
  'star trac',
  'booty builder',
  'arsenal strength',
  'prime fitness',
  'pure strength',
  'technogym',
  'nautilus',
  'cybex',
  'precor',
  'matrix',
  'panatta',
  'rogue',
  'eleiko',
  'watson',
  'atlantis',
  'hoist',
  'keiser',
  'gymleco',
  'woodway',
  'concept2',
  'c2',
  'cybex',
  'bodymasters',
  'freemotion',
  'lifefitness',
];

const ABBREVIATION_MAP: Readonly<Record<string, string>> = {
  db: 'dumbbell',
  dbs: 'dumbbell',
  bb: 'barbell',
  kb: 'kettlebell',
  ohp: 'overhead press',
  rdl: 'romanian deadlift',
  ez: 'ezbar',
  inc: 'incline',
  dec: 'decline',
  alt: 'alternating',
  sa: 'single arm',
  sl: 'single leg',
};

const SINGULARIZE_MAP: Readonly<Record<string, string>> = {
  presses: 'press',
  rows: 'row',
  curls: 'curl',
  squats: 'squat',
  pulldowns: 'pulldown',
  pullups: 'pullup',
  chinups: 'chinup',
  dips: 'dip',
  raises: 'raise',
  flies: 'fly',
  flys: 'fly',
  flyes: 'fly',
  deadlifts: 'deadlift',
  extensions: 'extension',
  pushdowns: 'pushdown',
  lunges: 'lunge',
  swings: 'swing',
  crunches: 'crunch',
  shrugs: 'shrug',
  thrusts: 'thrust',
  rollouts: 'rollout',
  intervals: 'interval',
  crossovers: 'crossover',
};

const NOISE_TOKENS: ReadonlySet<string> = new Set([
  'the',
  'a',
  'an',
  'on',
  'at',
  'with',
  'of',
  'for',
  'my',
  'custom',
  'club',
  'gym',
  'station',
  'machine',
  'selectorized',
  'plate',
  'loaded',
  'pin',
  'stack',
  'v1',
  'v2',
  'new',
  'old',
]);

// Modifiers that change the underlying biomechanical movement enough that two exercises
// differing on them should NOT be merged as duplicates.
const DISTINCT_MODIFIER_TOKENS: ReadonlySet<string> = new Set([
  'incline',
  'decline',
  'front',
  'back',
  'bulgarian',
  'goblet',
  'romanian',
  'sumo',
  'stiff',
  'single',
  'unilateral',
  'close',
  'wide',
  'reverse',
  'spider',
  'concentration',
  'preacher',
  'hammer',
  'arnold',
  'pendulum',
  'hack',
  'belt',
  'smith',
  'floor',
  'overhead',
  'lateral',
  'rear',
  'upright',
  'straight',
]);

const MODALITY_TOKENS: ReadonlySet<string> = new Set([
  'barbell',
  'dumbbell',
  'kettlebell',
  'smith',
  'bodyweight',
  'cable',
  'band',
  'suspension',
]);

export type RefinementReason = 'coarse_equipment' | 'custom_exercise' | 'coarse_and_custom';

export interface CoarseEquipmentRefinement {
  templateId: string;
  title: string;
  currentEquipment: string | null;
  isCustom: boolean;
  reason: RefinementReason;
  proposedArchetypeId: CanonicalMachineArchetypeId;
  proposedArchetypeLabel: string;
  resistanceProfile: ResistanceProfile;
  prVarianceRisk: PrVarianceRisk;
  biomechanicsNote: string;
  confidence: number;
  matchedStationId: string | null;
  matchedStationLabel: string | null;
  matchedLevelId: string | null;
  matchedLevelCode: string | null;
  alreadyPinnedToStation: boolean;
  setsLogged: number;
  occurrences: number;
}

export interface ExerciseDuplicateCandidate {
  id: string;
  canonicalTemplateId: string;
  canonicalTitle: string;
  canonicalIsCustom: boolean;
  duplicateTemplateId: string;
  duplicateTitle: string;
  duplicateIsCustom: boolean;
  normalizedKey: string;
  similarity: number;
  reason: 'exact_normalized_title' | 'brand_or_alias_match' | 'high_token_overlap';
  strippedBrandOrNoise: boolean;
}

export type CatalogGapKind =
  | 'unmatched_everywhere'
  | 'unmatched_in_active_gym'
  | 'equipment_fallback_only';

export interface CatalogGapSignal {
  templateId: string;
  title: string;
  equipment: string | null;
  primaryMuscleGroup: string | null;
  isCustom: boolean;
  gapKind: CatalogGapKind;
  totalSets: number;
  workingSets: number;
  occurrences: number;
  matchedGymCount: number;
  totalGymsChecked: number;
  fallbackStationId: string | null;
  fallbackStationLabel: string | null;
  suggestedArchetypeId: CanonicalMachineArchetypeId;
  suggestedArchetypeLabel: string;
  impactScore: number;
  catalogRecommendation: string;
}

export interface CrossGymPrGymEntry {
  gymKey: string;
  gymName: string;
  gymId: string | null;
  sessions: number;
  workingSets: number;
  maxWeightKg: number;
  bestE1rmKg: number;
  matchedStationId: string | null;
  matchedStationLabel: string | null;
}

export type PrNormalizationScope = 'station_id' | 'gym_id' | 'global_ok_with_tag';

export interface CrossGymPrAlert {
  templateId: string;
  title: string;
  equipment: string | null;
  proposedArchetypeId: CanonicalMachineArchetypeId;
  proposedArchetypeLabel: string;
  varianceRisk: PrVarianceRisk;
  recommendedScope: PrNormalizationScope;
  varianceReason: string;
  gymCount: number;
  totalWorkingSets: number;
  weightSpreadKg: number;
  weightSpreadPct: number;
  pinnedOnActiveGym: boolean;
  gyms: CrossGymPrGymEntry[];
}

export interface TaxonomyScoreBreakdown {
  specificityScore: number;
  dedupScore: number;
  coverageScore: number;
  prReadinessScore: number;
}

export interface TaxonomyAuditSummary {
  totalTemplatesAnalyzed: number;
  coarseOrCustomCount: number;
  pinnedRefinementsCount: number;
  duplicateCandidateCount: number;
  catalogGapCount: number;
  catalogGapSets: number;
  crossGymPrAlertCount: number;
  highVariancePrCount: number;
}

export interface EquipmentTaxonomyAudit {
  schemaVersion: typeof TAXONOMY_PROPOSAL_SCHEMA;
  gymId: string;
  gymName: string;
  levelCount: number;
  equipmentStationCount: number;
  referenceDate: string;
  hygieneScore: number;
  scoreBreakdown: TaxonomyScoreBreakdown;
  summary: TaxonomyAuditSummary;
  refinements: CoarseEquipmentRefinement[];
  duplicateCandidates: ExerciseDuplicateCandidate[];
  catalogGaps: CatalogGapSignal[];
  crossGymPrAlerts: CrossGymPrAlert[];
}

export interface TaxonomyAuditInput {
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  gym: GymSpec;
  allGyms?: readonly GymSpec[];
}

type StationMatchTier =
  | 'exact_binding'
  | 'custom_keyword'
  | 'default_keyword'
  | 'equipment_fallback'
  | 'none';

interface TieredStationMatch {
  tier: StationMatchTier;
  station: GymStation | null;
  level: GymLevel | null;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function estimateE1rmKg(weightKg: number | null | undefined, reps: number | null | undefined): number {
  if (
    typeof weightKg !== 'number' ||
    typeof reps !== 'number' ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(reps) ||
    weightKg <= 0 ||
    reps <= 0
  ) {
    return 0;
  }
  if (reps <= 1) return round1(weightKg);
  const cappedReps = Math.min(reps, 12);
  return round1(weightKg * (1 + cappedReps / 30));
}

export interface NormalizedExerciseTokens {
  normalizedTitle: string;
  coreTokens: string[];
  allTokens: string[];
  modalities: string[];
  modifiers: string[];
  strippedBrandOrNoise: boolean;
}

/**
 * Tokenizes and normalizes an exercise title by stripping brand names, parentheticals,
 * punctuation, and gym-specific noise while preserving biomechanical modifiers.
 */
export function normalizeExerciseTitle(title: string): NormalizedExerciseTokens {
  const lower = title.toLowerCase();

  // Extract modality words that might live inside parentheticals (e.g. "(Barbell)", "(Dumbbell)")
  const modalities = new Set<string>();
  const rawWords = lower.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  for (const rawWord of rawWords) {
    const expanded = ABBREVIATION_MAP[rawWord] ?? rawWord;
    for (const part of expanded.split(/\s+/)) {
      if (MODALITY_TOKENS.has(part)) {
        modalities.add(part);
      }
    }
  }

  let strippedBrandOrNoise = false;

  // Strip parentheticals & bracketed annotations
  let cleaned = lower.replace(/\([^)]*\)|\[[^\]]*\]/g, () => {
    strippedBrandOrNoise = true;
    return ' ';
  });

  // Strip degree / pulley-ratio patterns like "45 deg", "45°", "2:1", "1:1"
  cleaned = cleaned.replace(/\b\d+\s*(?:deg|degree|degrees|kg|lb|lbs|m)\b/g, () => {
    strippedBrandOrNoise = true;
    return ' ';
  });
  cleaned = cleaned.replace(/\b\d+\s*:\s*\d+\b/g, () => {
    strippedBrandOrNoise = true;
    return ' ';
  });

  // Strip punctuation
  cleaned = cleaned.replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Strip known equipment brand names (longest phrases first)
  for (const brand of EQUIPMENT_BRAND_PHRASES) {
    const pattern = new RegExp(`(?:^|\\s)${brand.replace(/\s+/g, '\\s+')}(?=\\s|$)`, 'g');
    if (pattern.test(cleaned)) {
      strippedBrandOrNoise = true;
      cleaned = cleaned.replace(pattern, ' ');
    }
  }

  const rawCleanedTokens = cleaned.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const expandedTokens: string[] = [];
  for (const token of rawCleanedTokens) {
    const mapped = ABBREVIATION_MAP[token];
    if (mapped) {
      expandedTokens.push(...mapped.split(' '));
    } else {
      expandedTokens.push(token);
    }
  }

  const allTokens: string[] = [];
  const coreTokens: string[] = [];
  const modifiers = new Set<string>();

  for (const token of expandedTokens) {
    const singular = SINGULARIZE_MAP[token] ?? token;
    allTokens.push(singular);
    if (MODALITY_TOKENS.has(singular)) {
      modalities.add(singular);
    }
    if (DISTINCT_MODIFIER_TOKENS.has(singular)) {
      modifiers.add(singular);
    }
    if (NOISE_TOKENS.has(singular)) {
      strippedBrandOrNoise = true;
      continue;
    }
    coreTokens.push(singular);
  }

  // Deduplicate coreTokens preserving order for readable normalizedTitle
  const uniqueOrdered: string[] = [];
  const seen = new Set<string>();
  for (const t of coreTokens) {
    if (!seen.has(t)) {
      seen.add(t);
      uniqueOrdered.push(t);
    }
  }

  // Also strip equipment modality tokens only when building the core movement comparison key
  const normalizedTitle = uniqueOrdered.join(' ');

  return {
    normalizedTitle,
    coreTokens: uniqueOrdered,
    allTokens,
    modalities: Array.from(modalities).sort(),
    modifiers: Array.from(modifiers).sort(),
    strippedBrandOrNoise,
  };
}

export function isCoarseEquipment(equipment: string | null | undefined): boolean {
  const norm = normalizeText(equipment);
  if (!norm) return true;
  return COARSE_EQUIPMENT_TYPES.has(norm);
}

function matchExerciseToGymWithTier(
  exercise: Pick<HevyWorkoutExercise, 'exercise_template_id' | 'title'>,
  gym: GymSpec,
  templatesById: ReadonlyMap<string, HevyExerciseTemplate>,
): TieredStationMatch {
  const allEntries = getAllStations(gym).filter((e) => STATION_BY_KIND[e.station.kind].isEquipment);
  if (allEntries.length === 0) {
    return { tier: 'none', station: null, level: null };
  }

  const templateId = exercise.exercise_template_id;
  const titleLower = normalizeText(exercise.title);
  const template = templatesById.get(templateId);
  const equipmentLower = normalizeText(template?.equipment);

  // Tier 1: Explicit templateId binding
  for (const entry of allEntries) {
    if (entry.station.hevyBinding?.templateIds?.includes(templateId)) {
      return { tier: 'exact_binding', station: entry.station, level: entry.level };
    }
  }

  // Tier 2: Station custom keywords or catalog movement keywords (longest wins)
  let bestEntry: { level: GymLevel; station: GymStation } | null = null;
  let bestLen = 0;
  let bestIsCustom = false;

  for (const entry of allEntries) {
    const customKeywords = entry.station.hevyBinding?.keywords ?? [];
    for (const kw of customKeywords) {
      const k = normalizeText(kw);
      if (k && titleLower.includes(k) && k.length + 100 > bestLen) {
        bestLen = k.length + 100;
        bestEntry = entry;
        bestIsCustom = true;
      }
    }

    const defaults = STATION_BY_KIND[entry.station.kind].defaultKeywords;
    for (const kw of defaults) {
      const k = normalizeText(kw);
      if (k && titleLower.includes(k) && k.length > bestLen) {
        bestLen = k.length;
        bestEntry = entry;
        bestIsCustom = false;
      }
    }
  }

  if (bestEntry) {
    return {
      tier: bestIsCustom ? 'custom_keyword' : 'default_keyword',
      station: bestEntry.station,
      level: bestEntry.level,
    };
  }

  // Tier 3: Generic equipment fallback
  const inferredEquipment =
    equipmentLower ||
    (titleLower.includes('kettlebell')
      ? 'kettlebell'
      : titleLower.includes('dumbbell')
        ? 'dumbbell'
        : titleLower.includes('barbell')
          ? 'barbell'
          : titleLower.includes('cable')
            ? 'cable'
            : titleLower.includes('machine')
              ? 'machine'
              : '');

  if (inferredEquipment) {
    for (const entry of allEntries) {
      const customEq = entry.station.hevyBinding?.equipment?.map(normalizeText) ?? [];
      if (customEq.includes(inferredEquipment)) {
        return { tier: 'equipment_fallback', station: entry.station, level: entry.level };
      }
    }
    for (const entry of allEntries) {
      if (STATION_BY_KIND[entry.station.kind].defaultEquipment.includes(inferredEquipment)) {
        return { tier: 'equipment_fallback', station: entry.station, level: entry.level };
      }
    }
  }

  return { tier: 'none', station: null, level: null };
}

export interface InferredArchetype {
  archetype: MachineArchetypeDefinition;
  confidence: number;
}

/**
 * Deterministically infers the most specific canonical machine archetype for an exercise
 * from its title, Hevy equipment metadata, primary muscle group, and optional matched station.
 */
export function inferMachineArchetype(params: {
  title: string;
  equipment?: string | null;
  primaryMuscleGroup?: string | null;
  matchedStationKind?: StationKind | null;
}): InferredArchetype {
  const titleLower = normalizeText(params.title);
  const equipmentLower = normalizeText(params.equipment);
  const muscleLower = normalizeText(params.primaryMuscleGroup);

  // 1. Direct keyword scoring against archetype definitions (longest keyword match wins)
  let bestArchetype: MachineArchetypeDefinition | null = null;
  let bestKeywordScore = 0;

  for (const def of MACHINE_ARCHETYPE_CATALOG) {
    for (const kw of def.keywords) {
      const k = kw.toLowerCase();
      if (titleLower.includes(k)) {
        // Bonus when keyword is multi-word or exact word boundary
        const wordBonus = k.includes(' ') ? 8 : 0;
        const score = k.length + wordBonus;
        if (score > bestKeywordScore) {
          bestKeywordScore = score;
          bestArchetype = def;
        }
      }
    }
  }

  if (bestArchetype) {
    const confidence = bestKeywordScore >= 12 ? 0.96 : bestKeywordScore >= 7 ? 0.9 : 0.84;
    return { archetype: bestArchetype, confidence };
  }

  // 2. Fallback from matched station kind on the active gym
  if (params.matchedStationKind) {
    const mappedId = STATION_KIND_TO_ARCHETYPE[params.matchedStationKind];
    if (mappedId) {
      return { archetype: ARCHETYPE_BY_ID[mappedId], confidence: 0.78 };
    }
  }

  // 3. Fallback from Hevy equipment + primary muscle group
  if (equipmentLower === 'cable') {
    if (muscleLower === 'lats') {
      return { archetype: ARCHETYPE_BY_ID.lat_pulldown_selectorized, confidence: 0.76 };
    }
    return { archetype: ARCHETYPE_BY_ID.dual_pulley_cable_stack, confidence: 0.76 };
  }

  if (equipmentLower === 'machine') {
    if (
      muscleLower === 'quadriceps' ||
      muscleLower === 'hamstrings' ||
      muscleLower === 'glutes' ||
      muscleLower === 'calves'
    ) {
      return { archetype: ARCHETYPE_BY_ID.selectorized_leg_lever, confidence: 0.72 };
    }
    if (muscleLower === 'lats') {
      return { archetype: ARCHETYPE_BY_ID.lat_pulldown_selectorized, confidence: 0.72 };
    }
    if (muscleLower === 'biceps') {
      return { archetype: ARCHETYPE_BY_ID.preacher_cam_curl, confidence: 0.72 };
    }
    return { archetype: ARCHETYPE_BY_ID.plate_loaded_chest_row, confidence: 0.7 };
  }

  if (equipmentLower === 'cardio') {
    return { archetype: ARCHETYPE_BY_ID.concept2_flywheel_erg, confidence: 0.65 };
  }
  if (equipmentLower === 'barbell') {
    return { archetype: ARCHETYPE_BY_ID.calibrated_barbell_rack, confidence: 0.82 };
  }
  if (equipmentLower === 'dumbbell') {
    return { archetype: ARCHETYPE_BY_ID.fixed_dumbbell_bench, confidence: 0.82 };
  }
  if (equipmentLower === 'kettlebell') {
    return { archetype: ARCHETYPE_BY_ID.kettlebell_ballistic_zone, confidence: 0.82 };
  }
  if (equipmentLower === 'none' || equipmentLower === 'suspension') {
    return { archetype: ARCHETYPE_BY_ID.calisthenics_rig_suspension, confidence: 0.75 };
  }

  return { archetype: ARCHETYPE_BY_ID.ab_wheel_floor_core, confidence: 0.62 };
}

function getCoreTokensWithoutModality(tokens: readonly string[]): string[] {
  const filtered = tokens.filter((t) => !MODALITY_TOKENS.has(t));
  return filtered.length > 0 ? filtered : [...tokens];
}

function jaccardSimilarity(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function detectDuplicateCandidates(
  templates: readonly HevyExerciseTemplate[],
  setsByTemplateId: ReadonlyMap<string, number>,
): ExerciseDuplicateCandidate[] {
  const normalized = templates.map((tpl) => ({
    template: tpl,
    tokens: normalizeExerciseTitle(tpl.title),
  }));

  const candidates: ExerciseDuplicateCandidate[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      const a = normalized[i];
      const b = normalized[j];
      if (a.template.id === b.template.id) continue;

      // Never merge two non-custom built-ins that have genuinely distinct non-coarse equipment
      // (e.g. "Bench Press (Barbell)" vs "Bench Press (Dumbbell)")
      const aEquip = normalizeText(a.template.equipment);
      const bEquip = normalizeText(b.template.equipment);
      if (
        !a.template.is_custom &&
        !b.template.is_custom &&
        aEquip &&
        bEquip &&
        aEquip !== bEquip &&
        !isCoarseEquipment(aEquip) &&
        !isCoarseEquipment(bEquip)
      ) {
        continue;
      }

      // Guard against conflicting free-weight modalities in titles (e.g., barbell vs dumbbell)
      // when both specify explicit different free-weight modalities
      const freeWeightModalities = new Set(['barbell', 'dumbbell', 'kettlebell', 'smith']);
      const aFree = a.tokens.modalities.filter((m) => freeWeightModalities.has(m));
      const bFree = b.tokens.modalities.filter((m) => freeWeightModalities.has(m));
      if (aFree.length > 0 && bFree.length > 0) {
        const sharesModality = aFree.some((m) => bFree.includes(m));
        if (!sharesModality) {
          continue;
        }
      }

      // Guard against distinct biomechanical angle/stance modifiers (e.g. incline vs flat, bulgarian vs barbell squat)
      const aMods = new Set(a.tokens.modifiers);
      const bMods = new Set(b.tokens.modifiers);
      let modifierMismatch = false;
      for (const m of aMods) {
        if (!bMods.has(m)) {
          modifierMismatch = true;
          break;
        }
      }
      if (!modifierMismatch) {
        for (const m of bMods) {
          if (!aMods.has(m)) {
            modifierMismatch = true;
            break;
          }
        }
      }
      if (modifierMismatch) {
        continue;
      }

      const aMovement = getCoreTokensWithoutModality(a.tokens.coreTokens);
      const bMovement = getCoreTokensWithoutModality(b.tokens.coreTokens);
      const aSortedKey = [...aMovement].sort().join(' ');
      const bSortedKey = [...bMovement].sort().join(' ');
      if (!aSortedKey || !bSortedKey) continue;

      const jaccard = jaccardSimilarity(aMovement, bMovement);
      const sameMuscle =
        normalizeText(a.template.primary_muscle_group) ===
        normalizeText(b.template.primary_muscle_group);
      const hasCustom = a.template.is_custom || b.template.is_custom;

      let similarity = 0;
      let reason: ExerciseDuplicateCandidate['reason'] | null = null;

      if (aSortedKey === bSortedKey) {
        similarity = 1;
        reason =
          a.tokens.strippedBrandOrNoise || b.tokens.strippedBrandOrNoise
            ? 'brand_or_alias_match'
            : 'exact_normalized_title';
      } else if (jaccard >= 0.72 && (hasCustom || sameMuscle)) {
        similarity = Math.round(jaccard * 100) / 100;
        reason =
          a.tokens.strippedBrandOrNoise || b.tokens.strippedBrandOrNoise
            ? 'brand_or_alias_match'
            : 'high_token_overlap';
      }

      if (!reason || similarity < 0.72) continue;

      // Choose canonical template: prefer built-in (!is_custom), then higher logged sets, then shorter cleaner title
      const aSets = setsByTemplateId.get(a.template.id) ?? 0;
      const bSets = setsByTemplateId.get(b.template.id) ?? 0;
      let canonical = a;
      let duplicate = b;

      if (a.template.is_custom !== b.template.is_custom) {
        canonical = a.template.is_custom ? b : a;
        duplicate = a.template.is_custom ? a : b;
      } else if (bSets !== aSets) {
        canonical = bSets > aSets ? b : a;
        duplicate = bSets > aSets ? a : b;
      } else if (b.template.title.length < a.template.title.length) {
        canonical = b;
        duplicate = a;
      }

      const pairKey = [canonical.template.id, duplicate.template.id].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      candidates.push({
        id: `${duplicate.template.id}->${canonical.template.id}`,
        canonicalTemplateId: canonical.template.id,
        canonicalTitle: canonical.template.title,
        canonicalIsCustom: canonical.template.is_custom,
        duplicateTemplateId: duplicate.template.id,
        duplicateTitle: duplicate.template.title,
        duplicateIsCustom: duplicate.template.is_custom,
        normalizedKey: aSortedKey,
        similarity,
        reason,
        strippedBrandOrNoise: a.tokens.strippedBrandOrNoise || b.tokens.strippedBrandOrNoise,
      });
    }
  }

  return candidates.sort((a, b) => {
    if (b.similarity !== a.similarity) return b.similarity - a.similarity;
    if (a.duplicateIsCustom !== b.duplicateIsCustom) return a.duplicateIsCustom ? -1 : 1;
    return a.canonicalTitle.localeCompare(b.canonicalTitle);
  });
}

function buildCrossGymVarianceReason(archetype: MachineArchetypeDefinition): string {
  switch (archetype.resistanceProfile) {
    case 'pulley_stack':
      return `${archetype.biomechanicsNote}`;
    case 'plate_loaded_leverage':
      return `${archetype.biomechanicsNote}`;
    case 'selectorized_cam':
      return `${archetype.biomechanicsNote}`;
    case 'counterbalanced_rail':
      return `${archetype.biomechanicsNote}`;
    case 'flywheel_air':
      return `${archetype.biomechanicsNote}`;
    case 'aquatic_drag':
      return `${archetype.biomechanicsNote}`;
    case 'free_gravity':
      return `${archetype.biomechanicsNote}`;
    case 'bodyweight_suspension':
      return `${archetype.biomechanicsNote}`;
  }
}

function recommendedPrScope(risk: PrVarianceRisk): PrNormalizationScope {
  switch (risk) {
    case 'high':
      return 'station_id';
    case 'medium':
      return 'gym_id';
    case 'low':
      return 'global_ok_with_tag';
  }
}

const RISK_RANK: Readonly<Record<PrVarianceRisk, number>> = {
  high: 3,
  medium: 2,
  low: 1,
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Runs the full Hevy Equipment Taxonomy & Data Hygiene Audit across workouts,
 * exercise templates, the active gym floorplan, and the wider gym atlas.
 */
export function auditEquipmentTaxonomy(input: TaxonomyAuditInput): EquipmentTaxonomyAudit {
  const { workouts, templates, gym } = input;

  // Build deduplicated gym list with active gym guaranteed present
  const gymsById = new Map<string, GymSpec>();
  gymsById.set(gym.id, gym);
  for (const candidate of input.allGyms ?? []) {
    if (!gymsById.has(candidate.id)) {
      gymsById.set(candidate.id, candidate);
    }
  }
  const checkedGyms = Array.from(gymsById.values());

  // Build template map + synthesize entries for workout exercises missing from `templates`
  const templatesById = new Map<string, HevyExerciseTemplate>();
  for (const tpl of templates) {
    templatesById.set(tpl.id, tpl);
  }

  interface ExerciseUsage {
    templateId: string;
    title: string;
    totalSets: number;
    workingSets: number;
    occurrences: number;
  }

  const usageByTemplateId = new Map<string, ExerciseUsage>();
  let totalWorkoutSets = 0;
  let latestWorkoutTs = '';

  for (const workout of workouts) {
    const ts = workout.end_time || workout.start_time || '';
    if (ts && (!latestWorkoutTs || Date.parse(ts) > Date.parse(latestWorkoutTs))) {
      latestWorkoutTs = ts;
    }

    for (const ex of workout.exercises) {
      const id = ex.exercise_template_id || `synthetic:${normalizeText(ex.title)}`;
      if (!templatesById.has(id)) {
        templatesById.set(id, {
          id,
          title: ex.title,
          type: 'weight_reps',
          primary_muscle_group: 'other',
          secondary_muscle_groups: [],
          equipment: null,
          is_custom: true,
        });
      }

      const workingSets = ex.sets.filter((s) => s.type !== 'warmup').length;
      const setsCount = ex.sets.length;
      totalWorkoutSets += setsCount;

      const existing = usageByTemplateId.get(id);
      if (existing) {
        existing.totalSets += setsCount;
        existing.workingSets += workingSets;
        existing.occurrences += 1;
      } else {
        usageByTemplateId.set(id, {
          templateId: id,
          title: ex.title,
          totalSets: setsCount,
          workingSets,
          occurrences: 1,
        });
      }
    }
  }

  const allTemplates = Array.from(templatesById.values());
  const setsByTemplateId = new Map<string, number>();
  for (const [id, usage] of usageByTemplateId) {
    setsByTemplateId.set(id, usage.totalSets);
  }

  // 1. Coarse-to-Fine Equipment Refining
  const refinements: CoarseEquipmentRefinement[] = [];
  let pinnedRefinementsCount = 0;

  for (const tpl of allTemplates) {
    const coarse = isCoarseEquipment(tpl.equipment);
    const custom = Boolean(tpl.is_custom);
    if (!coarse && !custom) continue;

    const match = matchExerciseToGymWithTier(
      { exercise_template_id: tpl.id, title: tpl.title },
      gym,
      templatesById,
    );
    const { archetype, confidence } = inferMachineArchetype({
      title: tpl.title,
      equipment: tpl.equipment,
      primaryMuscleGroup: tpl.primary_muscle_group,
      matchedStationKind: match.station?.kind ?? null,
    });

    const alreadyPinned = match.tier === 'exact_binding';
    if (alreadyPinned) pinnedRefinementsCount += 1;

    const usage = usageByTemplateId.get(tpl.id);
    const reason: RefinementReason =
      coarse && custom
        ? 'coarse_and_custom'
        : custom
          ? 'custom_exercise'
          : 'coarse_equipment';

    refinements.push({
      templateId: tpl.id,
      title: tpl.title,
      currentEquipment: tpl.equipment ?? null,
      isCustom: custom,
      reason,
      proposedArchetypeId: archetype.id,
      proposedArchetypeLabel: archetype.label,
      resistanceProfile: archetype.resistanceProfile,
      prVarianceRisk: archetype.prVarianceRisk,
      biomechanicsNote: archetype.biomechanicsNote,
      confidence,
      matchedStationId: match.station?.id ?? null,
      matchedStationLabel: match.station
        ? (match.station.label ?? STATION_BY_KIND[match.station.kind].name)
        : null,
      matchedLevelId: match.level?.id ?? null,
      matchedLevelCode: match.level?.code ?? null,
      alreadyPinnedToStation: alreadyPinned,
      setsLogged: usage?.totalSets ?? 0,
      occurrences: usage?.occurrences ?? 0,
    });
  }

  refinements.sort((a, b) => {
    if (a.alreadyPinnedToStation !== b.alreadyPinnedToStation) {
      return a.alreadyPinnedToStation ? 1 : -1;
    }
    if (b.setsLogged !== a.setsLogged) return b.setsLogged - a.setsLogged;
    if (RISK_RANK[b.prVarianceRisk] !== RISK_RANK[a.prVarianceRisk]) {
      return RISK_RANK[b.prVarianceRisk] - RISK_RANK[a.prVarianceRisk];
    }
    return a.title.localeCompare(b.title);
  });

  // 2. Near-Duplicate & Custom Exercise Merge Candidates
  const duplicateCandidates = detectDuplicateCandidates(allTemplates, setsByTemplateId);

  // 3. Catalog Gap Signals (ranked by set volume)
  const catalogGaps: CatalogGapSignal[] = [];
  let catalogGapSets = 0;

  const isNativeArchetypeMatch = (
    match: TieredStationMatch,
    archetype: MachineArchetypeDefinition,
  ): boolean => {
    if (match.tier === 'exact_binding' || match.tier === 'custom_keyword') {
      return true;
    }
    if (match.tier === 'default_keyword' && match.station) {
      return archetype.preferredStationKinds.includes(match.station.kind);
    }
    return false;
  };

  for (const usage of usageByTemplateId.values()) {
    const tpl = templatesById.get(usage.templateId);
    const activeMatch = matchExerciseToGymWithTier(
      { exercise_template_id: usage.templateId, title: usage.title },
      gym,
      templatesById,
    );

    const { archetype } = inferMachineArchetype({
      title: usage.title,
      equipment: tpl?.equipment ?? null,
      primaryMuscleGroup: tpl?.primary_muscle_group ?? null,
      matchedStationKind: activeMatch.station?.kind ?? null,
    });

    const activeIsNative = isNativeArchetypeMatch(activeMatch, archetype);
    if (activeIsNative) continue;

    // Count how many gyms across the atlas have a true native station match
    let nativeMatchedGymCount = 0;
    for (const candidateGym of checkedGyms) {
      const m = matchExerciseToGymWithTier(
        { exercise_template_id: usage.templateId, title: usage.title },
        candidateGym,
        templatesById,
      );
      if (isNativeArchetypeMatch(m, archetype)) {
        nativeMatchedGymCount += 1;
      }
    }

    let gapKind: CatalogGapKind;
    if (activeMatch.tier === 'equipment_fallback') {
      gapKind = 'equipment_fallback_only';
    } else if (nativeMatchedGymCount === 0) {
      gapKind = 'unmatched_everywhere';
    } else {
      gapKind = 'unmatched_in_active_gym';
    }

    catalogGapSets += usage.totalSets;

    const severityMultiplier =
      gapKind === 'unmatched_everywhere' ? 1.5 : gapKind === 'unmatched_in_active_gym' ? 1.2 : 1.0;
    const impactScore = Math.round(usage.totalSets * severityMultiplier);

    const fallbackStationLabel = activeMatch.station
      ? (activeMatch.station.label ?? STATION_BY_KIND[activeMatch.station.kind].name)
      : null;

    const catalogRecommendation =
      gapKind === 'unmatched_everywhere'
        ? `No native station exists across ${checkedGyms.length} mapped gym${checkedGyms.length === 1 ? '' : 's'} — add "${archetype.label}" (${archetype.id}) to the Hevy machine catalog.`
        : gapKind === 'unmatched_in_active_gym'
          ? `Missing native station at ${gym.name} (available at ${nativeMatchedGymCount}/${checkedGyms.length} other clubs) — place or bind a "${archetype.label}" station.`
          : `Fell back to generic equipment on "${fallbackStationLabel ?? 'station'}" — add explicit movement keywords or a dedicated "${archetype.label}" archetype.`;

    catalogGaps.push({
      templateId: usage.templateId,
      title: usage.title,
      equipment: tpl?.equipment ?? null,
      primaryMuscleGroup: tpl?.primary_muscle_group ?? null,
      isCustom: Boolean(tpl?.is_custom),
      gapKind,
      totalSets: usage.totalSets,
      workingSets: usage.workingSets,
      occurrences: usage.occurrences,
      matchedGymCount: nativeMatchedGymCount,
      totalGymsChecked: checkedGyms.length,
      fallbackStationId: activeMatch.station?.id ?? null,
      fallbackStationLabel,
      suggestedArchetypeId: archetype.id,
      suggestedArchetypeLabel: archetype.label,
      impactScore,
      catalogRecommendation,
    });
  }

  catalogGaps.sort((a, b) => {
    if (b.totalSets !== a.totalSets) return b.totalSets - a.totalSets;
    if (b.impactScore !== a.impactScore) return b.impactScore - a.impactScore;
    return a.title.localeCompare(b.title);
  });

  // 4. Gym-Scoped PR Normalization Index
  // Group per-exercise sessions by resolved gym from @gym:<slug> tags
  interface PerGymAccum {
    gymKey: string;
    gymName: string;
    gymObj: GymSpec | null;
    sessions: number;
    workingSets: number;
    maxWeightKg: number;
    bestE1rmKg: number;
  }

  const exerciseGymsMap = new Map<string, { title: string; byGym: Map<string, PerGymAccum> }>();

  for (const workout of workouts) {
    const tags = extractGymTags(workout.description);
    if (tags.length === 0) continue;

    // Resolve first matching gym tag against checkedGyms
    const primaryTag = tags[0];
    const resolvedGym = checkedGyms.find((candidate) => gymMatchesTag(candidate, primaryTag)) ?? null;
    const gymKey = resolvedGym ? resolvedGym.id : primaryTag;
    const gymName = resolvedGym ? resolvedGym.name : `@gym:${primaryTag}`;

    for (const ex of workout.exercises) {
      const templateId = ex.exercise_template_id || `synthetic:${normalizeText(ex.title)}`;
      let exRecord = exerciseGymsMap.get(templateId);
      if (!exRecord) {
        exRecord = { title: ex.title, byGym: new Map() };
        exerciseGymsMap.set(templateId, exRecord);
      }

      let gymAccum = exRecord.byGym.get(gymKey);
      if (!gymAccum) {
        gymAccum = {
          gymKey,
          gymName,
          gymObj: resolvedGym,
          sessions: 0,
          workingSets: 0,
          maxWeightKg: 0,
          bestE1rmKg: 0,
        };
        exRecord.byGym.set(gymKey, gymAccum);
      }

      gymAccum.sessions += 1;
      for (const set of ex.sets) {
        if (set.type === 'warmup') continue;
        gymAccum.workingSets += 1;
        const w = set.weight_kg ?? 0;
        if (w > gymAccum.maxWeightKg) gymAccum.maxWeightKg = w;
        const e1rm = estimateE1rmKg(set.weight_kg, set.reps);
        if (e1rm > gymAccum.bestE1rmKg) gymAccum.bestE1rmKg = e1rm;
      }
    }
  }

  const crossGymPrAlerts: CrossGymPrAlert[] = [];

  for (const [templateId, exRecord] of exerciseGymsMap) {
    if (exRecord.byGym.size < 2) continue;

    const tpl = templatesById.get(templateId);
    const activeMatch = matchExerciseToGymWithTier(
      { exercise_template_id: templateId, title: exRecord.title },
      gym,
      templatesById,
    );

    const { archetype } = inferMachineArchetype({
      title: exRecord.title,
      equipment: tpl?.equipment ?? null,
      primaryMuscleGroup: tpl?.primary_muscle_group ?? null,
      matchedStationKind: activeMatch.station?.kind ?? null,
    });

    const gymsList: CrossGymPrGymEntry[] = Array.from(exRecord.byGym.values())
      .map((entry) => {
        const stationMatch = entry.gymObj
          ? matchExerciseToGymWithTier(
              { exercise_template_id: templateId, title: exRecord.title },
              entry.gymObj,
              templatesById,
            )
          : { tier: 'none' as const, station: null, level: null };

        return {
          gymKey: entry.gymKey,
          gymName: entry.gymName,
          gymId: entry.gymObj?.id ?? null,
          sessions: entry.sessions,
          workingSets: entry.workingSets,
          maxWeightKg: round1(entry.maxWeightKg),
          bestE1rmKg: round1(entry.bestE1rmKg),
          matchedStationId: stationMatch.station?.id ?? null,
          matchedStationLabel: stationMatch.station
            ? (stationMatch.station.label ?? STATION_BY_KIND[stationMatch.station.kind].name)
            : null,
        };
      })
      .sort((a, b) => b.sessions - a.sessions || a.gymName.localeCompare(b.gymName));

    const weightedEntries = gymsList.filter((g) => g.maxWeightKg > 0);
    let weightSpreadKg = 0;
    let weightSpreadPct = 0;
    if (weightedEntries.length >= 2) {
      const weights = weightedEntries.map((g) => g.maxWeightKg);
      const minW = Math.min(...weights);
      const maxW = Math.max(...weights);
      weightSpreadKg = round1(maxW - minW);
      weightSpreadPct = minW > 0 ? Math.round(((maxW - minW) / minW) * 100) : 0;
    }

    const totalWorkingSets = gymsList.reduce((acc, g) => acc + g.workingSets, 0);

    crossGymPrAlerts.push({
      templateId,
      title: exRecord.title,
      equipment: tpl?.equipment ?? null,
      proposedArchetypeId: archetype.id,
      proposedArchetypeLabel: archetype.label,
      varianceRisk: archetype.prVarianceRisk,
      recommendedScope: recommendedPrScope(archetype.prVarianceRisk),
      varianceReason: buildCrossGymVarianceReason(archetype),
      gymCount: gymsList.length,
      totalWorkingSets,
      weightSpreadKg,
      weightSpreadPct,
      pinnedOnActiveGym: activeMatch.tier === 'exact_binding',
      gyms: gymsList,
    });
  }

  crossGymPrAlerts.sort((a, b) => {
    if (RISK_RANK[b.varianceRisk] !== RISK_RANK[a.varianceRisk]) {
      return RISK_RANK[b.varianceRisk] - RISK_RANK[a.varianceRisk];
    }
    if (b.gymCount !== a.gymCount) return b.gymCount - a.gymCount;
    if (b.weightSpreadPct !== a.weightSpreadPct) return b.weightSpreadPct - a.weightSpreadPct;
    return b.totalWorkingSets - a.totalWorkingSets || a.title.localeCompare(b.title);
  });

  // 5. Data Hygiene Score (0-100)
  const totalTemplatesAnalyzed = allTemplates.length;
  const unresolvedCoarseOrCustom = Math.max(0, refinements.length - pinnedRefinementsCount);

  const specificityScore =
    totalTemplatesAnalyzed === 0
      ? 100
      : clampScore(((totalTemplatesAnalyzed - unresolvedCoarseOrCustom) / totalTemplatesAnalyzed) * 100);

  const dedupScore = clampScore(100 - duplicateCandidates.length * 20);

  const coverageScore =
    totalWorkoutSets === 0
      ? 100
      : clampScore(((totalWorkoutSets - catalogGapSets) / totalWorkoutSets) * 100);

  const actionablePrAlerts = crossGymPrAlerts.filter(
    (alert) => alert.varianceRisk !== 'low' && !alert.pinnedOnActiveGym,
  );
  const prReadinessScore =
    crossGymPrAlerts.length === 0
      ? 100
      : clampScore(
          100 -
            actionablePrAlerts.reduce(
              (penalty, alert) => penalty + (alert.varianceRisk === 'high' ? 25 : 12),
              0,
            ),
        );

  const hygieneScore = clampScore(
    0.4 * specificityScore + 0.2 * dedupScore + 0.25 * coverageScore + 0.15 * prReadinessScore,
  );

  const equipmentStationCount = getAllStations(gym).filter(
    (entry) => STATION_BY_KIND[entry.station.kind].isEquipment,
  ).length;

  const highVariancePrCount = crossGymPrAlerts.filter((a) => a.varianceRisk === 'high').length;

  return {
    schemaVersion: TAXONOMY_PROPOSAL_SCHEMA,
    gymId: gym.id,
    gymName: gym.name,
    levelCount: gym.levels.length,
    equipmentStationCount,
    referenceDate: latestWorkoutTs || gym.updatedAt,
    hygieneScore,
    scoreBreakdown: {
      specificityScore,
      dedupScore,
      coverageScore,
      prReadinessScore,
    },
    summary: {
      totalTemplatesAnalyzed,
      coarseOrCustomCount: refinements.length,
      pinnedRefinementsCount,
      duplicateCandidateCount: duplicateCandidates.length,
      catalogGapCount: catalogGaps.length,
      catalogGapSets,
      crossGymPrAlertCount: crossGymPrAlerts.length,
      highVariancePrCount,
    },
    refinements,
    duplicateCandidates,
    catalogGaps,
    crossGymPrAlerts,
  };
}

export interface TaxonomyProposalPayload {
  schema: typeof TAXONOMY_PROPOSAL_SCHEMA;
  referenceDate: string;
  gym: {
    id: string;
    name: string;
    levelCount: number;
    equipmentStationCount: number;
  };
  summary: {
    hygieneScore: number;
    scoreBreakdown: TaxonomyScoreBreakdown;
    counts: TaxonomyAuditSummary;
  };
  equipmentRefinements: Array<{
    templateId: string;
    title: string;
    currentEquipment: string | null;
    isCustom: boolean;
    reason: RefinementReason;
    proposedArchetypeId: CanonicalMachineArchetypeId;
    proposedArchetypeLabel: string;
    resistanceProfile: ResistanceProfile;
    prVarianceRisk: PrVarianceRisk;
    biomechanicsNote: string;
    confidence: number;
    boundStationId: string | null;
    pinned: boolean;
    setsLogged: number;
  }>;
  mergeCandidates: Array<{
    canonicalTemplateId: string;
    canonicalTitle: string;
    duplicateTemplateId: string;
    duplicateTitle: string;
    normalizedKey: string;
    similarity: number;
    reason: ExerciseDuplicateCandidate['reason'];
  }>;
  catalogGapSignals: Array<{
    templateId: string;
    title: string;
    equipment: string | null;
    primaryMuscleGroup: string | null;
    gapKind: CatalogGapKind;
    totalSets: number;
    workingSets: number;
    occurrences: number;
    suggestedArchetypeId: CanonicalMachineArchetypeId;
    suggestedArchetypeLabel: string;
    impactScore: number;
    recommendation: string;
  }>;
  gymScopedPrNormalization: Array<{
    templateId: string;
    title: string;
    proposedArchetypeId: CanonicalMachineArchetypeId;
    varianceRisk: PrVarianceRisk;
    recommendedScope: PrNormalizationScope;
    varianceReason: string;
    gymCount: number;
    weightSpreadKg: number;
    weightSpreadPct: number;
    gyms: CrossGymPrGymEntry[];
  }>;
}

/**
 * Serializes an EquipmentTaxonomyAudit into a structured, copy/export-ready JSON proposal
 * conforming to `schema: 'hevy-taxonomy-proposal/0.1-beta'`.
 */
export function serializeTaxonomyProposalJson(audit: EquipmentTaxonomyAudit): string {
  const payload: TaxonomyProposalPayload = {
    schema: TAXONOMY_PROPOSAL_SCHEMA,
    referenceDate: audit.referenceDate,
    gym: {
      id: audit.gymId,
      name: audit.gymName,
      levelCount: audit.levelCount,
      equipmentStationCount: audit.equipmentStationCount,
    },
    summary: {
      hygieneScore: audit.hygieneScore,
      scoreBreakdown: audit.scoreBreakdown,
      counts: audit.summary,
    },
    equipmentRefinements: audit.refinements.map((item) => ({
      templateId: item.templateId,
      title: item.title,
      currentEquipment: item.currentEquipment,
      isCustom: item.isCustom,
      reason: item.reason,
      proposedArchetypeId: item.proposedArchetypeId,
      proposedArchetypeLabel: item.proposedArchetypeLabel,
      resistanceProfile: item.resistanceProfile,
      prVarianceRisk: item.prVarianceRisk,
      biomechanicsNote: item.biomechanicsNote,
      confidence: item.confidence,
      boundStationId: item.matchedStationId,
      pinned: item.alreadyPinnedToStation,
      setsLogged: item.setsLogged,
    })),
    mergeCandidates: audit.duplicateCandidates.map((dup) => ({
      canonicalTemplateId: dup.canonicalTemplateId,
      canonicalTitle: dup.canonicalTitle,
      duplicateTemplateId: dup.duplicateTemplateId,
      duplicateTitle: dup.duplicateTitle,
      normalizedKey: dup.normalizedKey,
      similarity: dup.similarity,
      reason: dup.reason,
    })),
    catalogGapSignals: audit.catalogGaps.map((gap) => ({
      templateId: gap.templateId,
      title: gap.title,
      equipment: gap.equipment,
      primaryMuscleGroup: gap.primaryMuscleGroup,
      gapKind: gap.gapKind,
      totalSets: gap.totalSets,
      workingSets: gap.workingSets,
      occurrences: gap.occurrences,
      suggestedArchetypeId: gap.suggestedArchetypeId,
      suggestedArchetypeLabel: gap.suggestedArchetypeLabel,
      impactScore: gap.impactScore,
      recommendation: gap.catalogRecommendation,
    })),
    gymScopedPrNormalization: audit.crossGymPrAlerts.map((alert) => ({
      templateId: alert.templateId,
      title: alert.title,
      proposedArchetypeId: alert.proposedArchetypeId,
      varianceRisk: alert.varianceRisk,
      recommendedScope: alert.recommendedScope,
      varianceReason: alert.varianceReason,
      gymCount: alert.gymCount,
      weightSpreadKg: alert.weightSpreadKg,
      weightSpreadPct: alert.weightSpreadPct,
      gyms: alert.gyms,
    })),
  };

  return JSON.stringify(payload, null, 2);
}
