import type { StationKind } from './schema';

export type MachineCatalogGroup =
  | 'barbell_racks'
  | 'lower_machines'
  | 'upper_push'
  | 'upper_pull'
  | 'cables_functional'
  | 'cardio_studios'
  | 'wet_recovery';

export type MachineLoadMechanism =
  | 'free_weight'
  | 'plate_loaded'
  | 'pin_stack'
  | 'cable'
  | 'bodyweight'
  | 'cardio'
  | 'wet_amenity';

export type TaxonomyProvenance = 'free-exercise-db-unlicense' | 'movekit-cc-by-4.0' | 'gym-spec-facility';

export interface MachineArchetype {
  id: string;
  name: string;
  shortCode: string;
  group: MachineCatalogGroup;
  baseKind: StationKind;
  loadMechanism: MachineLoadMechanism;
  primaryMuscles: readonly string[];
  keywords: readonly string[];
  swapFamily: string;
  provenance: TaxonomyProvenance;
}

export const MACHINE_CATALOG_GROUPS: ReadonlyArray<{
  id: MachineCatalogGroup;
  label: string;
  blurb: string;
}> = [
  { id: 'barbell_racks', label: 'Barbell & Racks', blurb: 'Power racks, platforms, benches & dumbbells' },
  { id: 'lower_machines', label: 'Lower-Body Machines', blurb: 'Squat variations, leg press, curls, calves & glutes' },
  { id: 'upper_push', label: 'Upper Push Machines', blurb: 'Chest presses, flyes, shoulder & tricep stations' },
  { id: 'upper_pull', label: 'Upper Pull Machines', blurb: 'Rows, pulldowns, pull-up assist & curls' },
  { id: 'cables_functional', label: 'Cables, Turf & Core', blurb: 'Functional trainers, sleds, rigs, kettlebells & core' },
  { id: 'cardio_studios', label: 'Cardio & Studios', blurb: 'Treadmills, ergs, stair climbers, spin & group studio' },
  { id: 'wet_recovery', label: 'Wet, Spa & Club', blurb: 'Pools, whirlpool, sauna, steam, plunge & lockers' },
];

/**
 * Copyright-clean, brand-neutral equipment taxonomy derived exclusively from
 * open factual exercise schemas (`yuhonas/free-exercise-db` Unlicense and
 * `movekit-dev/exercise-database` CC BY 4.0) plus standard architectural facility
 * primitives. Zero third-party media, zero proprietary brand trademarks.
 */
export const MACHINE_ARCHETYPES: readonly MachineArchetype[] = [
  // 1. Barbell & Racks (10)
  { id: 'power_rack', name: 'Power Rack / Squat Cage', shortCode: 'PRK', group: 'barbell_racks', baseKind: 'power_rack', loadMechanism: 'free_weight', primaryMuscles: ['quadriceps', 'glutes', 'shoulders'], keywords: ['squat', 'overhead press', 'rack pull', 'barbell'], swapFamily: 'squat_primary', provenance: 'free-exercise-db-unlicense' },
  { id: 'half_rack_platform', name: 'Half Rack w/ Oak Platform', shortCode: 'HRK', group: 'barbell_racks', baseKind: 'power_rack', loadMechanism: 'free_weight', primaryMuscles: ['quadriceps', 'hamstrings', 'glutes'], keywords: ['squat', 'front squat', 'clean', 'overhead press'], swapFamily: 'squat_primary', provenance: 'movekit-cc-by-4.0' },
  { id: 'deadlift_platform', name: 'Olympic Deadlift Platform', shortCode: 'DLP', group: 'barbell_racks', baseKind: 'deadlift_platform', loadMechanism: 'free_weight', primaryMuscles: ['hamstrings', 'glutes', 'lower_back'], keywords: ['deadlift', 'romanian deadlift', 'rdl', 'barbell row'], swapFamily: 'hinge_primary', provenance: 'free-exercise-db-unlicense' },
  { id: 'flat_bench_press', name: 'Competition Flat Bench Press', shortCode: 'BPR', group: 'barbell_racks', baseKind: 'bench_press', loadMechanism: 'free_weight', primaryMuscles: ['chest', 'triceps'], keywords: ['bench press', 'barbell bench', 'close grip bench'], swapFamily: 'horizontal_press', provenance: 'free-exercise-db-unlicense' },
  { id: 'incline_bench_press', name: 'Fixed Incline Barbell Bench', shortCode: 'IBP', group: 'barbell_racks', baseKind: 'incline_bench', loadMechanism: 'free_weight', primaryMuscles: ['chest', 'shoulders'], keywords: ['incline bench', 'incline press'], swapFamily: 'incline_press', provenance: 'free-exercise-db-unlicense' },
  { id: 'adjustable_db_bench', name: 'Adjustable Dumbbell Bench', shortCode: 'ADB', group: 'barbell_racks', baseKind: 'incline_bench', loadMechanism: 'free_weight', primaryMuscles: ['chest', 'shoulders', 'upper_back'], keywords: ['incline dumbbell', 'dumbbell press', 'shoulder press', 'chest supported'], swapFamily: 'incline_press', provenance: 'free-exercise-db-unlicense' },
  { id: 'smith_machine', name: 'Counterbalanced Smith Machine', shortCode: 'SMH', group: 'barbell_racks', baseKind: 'smith_machine', loadMechanism: 'plate_loaded', primaryMuscles: ['quadriceps', 'chest', 'glutes'], keywords: ['smith', 'smith squat', 'smith bench', 'smith lunge'], swapFamily: 'squat_guided', provenance: 'free-exercise-db-unlicense' },
  { id: 'dumbbell_rack_light', name: 'Dumbbells (2–30 kg)', shortCode: 'DB30', group: 'barbell_racks', baseKind: 'dumbbell_rack', loadMechanism: 'free_weight', primaryMuscles: ['shoulders', 'biceps', 'chest'], keywords: ['dumbbell', 'lateral raise', 'bicep curl', 'bulgarian split'], swapFamily: 'free_dumbbell', provenance: 'free-exercise-db-unlicense' },
  { id: 'dumbbell_rack_heavy', name: 'Heavy Dumbbells (32–60 kg)', shortCode: 'DB60', group: 'barbell_racks', baseKind: 'dumbbell_rack', loadMechanism: 'free_weight', primaryMuscles: ['chest', 'upper_back', 'quadriceps'], keywords: ['heavy dumbbell', 'dumbbell row', 'dumbbell press', 'goblet'], swapFamily: 'free_dumbbell', provenance: 'movekit-cc-by-4.0' },
  { id: 'ez_bar_preacher_bench', name: 'EZ-Bar & Preacher Curl Bench', shortCode: 'PRC', group: 'barbell_racks', baseKind: 'preacher_curl', loadMechanism: 'free_weight', primaryMuscles: ['biceps'], keywords: ['preacher curl', 'ez bar curl', 'skullcrusher'], swapFamily: 'elbow_flexion', provenance: 'free-exercise-db-unlicense' },

  // 2. Lower-Body Machines (14)
  { id: 'leg_press_45', name: '45° Plate-Loaded Leg Press', shortCode: 'LP45', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['quadriceps', 'glutes'], keywords: ['leg press', '45 degree leg press', 'calf press'], swapFamily: 'quad_press', provenance: 'free-exercise-db-unlicense' },
  { id: 'horizontal_leg_press', name: 'Pin-Loaded Horizontal Leg Press', shortCode: 'HLP', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'pin_stack', primaryMuscles: ['quadriceps', 'glutes'], keywords: ['seated leg press', 'leg press'], swapFamily: 'quad_press', provenance: 'movekit-cc-by-4.0' },
  { id: 'hack_squat_machine', name: 'Linear Hack Squat Machine', shortCode: 'HCK', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['quadriceps', 'glutes'], keywords: ['hack squat', 'machine squat'], swapFamily: 'squat_guided', provenance: 'free-exercise-db-unlicense' },
  { id: 'pendulum_squat', name: 'Pendulum Squat Machine', shortCode: 'PND', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['quadriceps', 'glutes'], keywords: ['pendulum squat', 'squat'], swapFamily: 'squat_guided', provenance: 'movekit-cc-by-4.0' },
  { id: 'belt_squat_machine', name: 'Pit / Belt Squat Station', shortCode: 'BSQ', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['quadriceps', 'glutes'], keywords: ['belt squat', 'squat'], swapFamily: 'squat_guided', provenance: 'movekit-cc-by-4.0' },
  { id: 'v_squat_machine', name: 'V-Squat / Leverage Squat', shortCode: 'VSQ', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['quadriceps', 'glutes'], keywords: ['v squat', 'leverage squat'], swapFamily: 'squat_guided', provenance: 'movekit-cc-by-4.0' },
  { id: 'leg_extension_machine', name: 'Seated Leg Extension', shortCode: 'LEX', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'pin_stack', primaryMuscles: ['quadriceps'], keywords: ['leg extension', 'quad extension'], swapFamily: 'knee_extension', provenance: 'free-exercise-db-unlicense' },
  { id: 'seated_leg_curl', name: 'Seated Leg Curl Machine', shortCode: 'SLC', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'pin_stack', primaryMuscles: ['hamstrings'], keywords: ['seated leg curl', 'hamstring curl'], swapFamily: 'knee_flexion', provenance: 'free-exercise-db-unlicense' },
  { id: 'lying_leg_curl', name: 'Prone / Lying Leg Curl', shortCode: 'LLC', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'pin_stack', primaryMuscles: ['hamstrings'], keywords: ['lying leg curl', 'leg curl'], swapFamily: 'knee_flexion', provenance: 'free-exercise-db-unlicense' },
  { id: 'hip_thrust_machine', name: 'Plate-Loaded Hip Thrust / Glute Drive', shortCode: 'HTR', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['glutes', 'hamstrings'], keywords: ['hip thrust', 'glute bridge', 'glute drive'], swapFamily: 'hip_extension', provenance: 'movekit-cc-by-4.0' },
  { id: 'hip_abductor_adductor', name: 'Dual Hip Abductor / Adductor', shortCode: 'ABD', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'pin_stack', primaryMuscles: ['abductors', 'adductors', 'glutes'], keywords: ['hip abduction', 'hip adduction', 'abductor', 'adductor'], swapFamily: 'hip_isolation', provenance: 'free-exercise-db-unlicense' },
  { id: 'standing_calf_raise', name: 'Standing Calf Raise Machine', shortCode: 'SCR', group: 'lower_machines', baseKind: 'smith_machine', loadMechanism: 'pin_stack', primaryMuscles: ['calves'], keywords: ['standing calf raise', 'calf raise'], swapFamily: 'calf_raise', provenance: 'free-exercise-db-unlicense' },
  { id: 'seated_calf_raise', name: 'Seated Plate-Loaded Calf Raise', shortCode: 'CFR', group: 'lower_machines', baseKind: 'leg_press', loadMechanism: 'plate_loaded', primaryMuscles: ['calves'], keywords: ['seated calf raise', 'calf'], swapFamily: 'calf_raise', provenance: 'free-exercise-db-unlicense' },
  { id: 'glute_ham_developer', name: 'Glute-Ham Developer (GHD)', shortCode: 'GHD', group: 'lower_machines', baseKind: 'incline_bench', loadMechanism: 'bodyweight', primaryMuscles: ['hamstrings', 'glutes', 'lower_back'], keywords: ['glute ham raise', 'ghd', 'back extension'], swapFamily: 'hip_extension', provenance: 'free-exercise-db-unlicense' },

  // 3. Upper Push Machines (10)
  { id: 'pin_chest_press', name: 'Pin-Loaded Converging Chest Press', shortCode: 'CHP', group: 'upper_push', baseKind: 'bench_press', loadMechanism: 'pin_stack', primaryMuscles: ['chest', 'triceps'], keywords: ['chest press', 'machine chest press'], swapFamily: 'horizontal_press', provenance: 'free-exercise-db-unlicense' },
  { id: 'plate_chest_press', name: 'Iso-Lateral Plate Chest Press', shortCode: 'ICP', group: 'upper_push', baseKind: 'bench_press', loadMechanism: 'plate_loaded', primaryMuscles: ['chest', 'triceps'], keywords: ['iso-lateral chest press', 'chest press'], swapFamily: 'horizontal_press', provenance: 'movekit-cc-by-4.0' },
  { id: 'plate_incline_press', name: 'Plate-Loaded Incline Chest Press', shortCode: 'ILP', group: 'upper_push', baseKind: 'incline_bench', loadMechanism: 'plate_loaded', primaryMuscles: ['chest', 'shoulders'], keywords: ['incline chest press', 'machine incline'], swapFamily: 'incline_press', provenance: 'movekit-cc-by-4.0' },
  { id: 'pec_deck_rear_delt', name: 'Pec Deck / Rear Delt Fly', shortCode: 'PEC', group: 'upper_push', baseKind: 'cable_tower', loadMechanism: 'pin_stack', primaryMuscles: ['chest', 'shoulders'], keywords: ['pec deck', 'butterfly', 'chest fly', 'reverse fly', 'rear delt'], swapFamily: 'horizontal_adduction', provenance: 'free-exercise-db-unlicense' },
  { id: 'pin_shoulder_press', name: 'Pin-Loaded Overhead Shoulder Press', shortCode: 'SHP', group: 'upper_push', baseKind: 'incline_bench', loadMechanism: 'pin_stack', primaryMuscles: ['shoulders', 'triceps'], keywords: ['shoulder press', 'machine overhead press'], swapFamily: 'vertical_press', provenance: 'free-exercise-db-unlicense' },
  { id: 'plate_shoulder_press', name: 'Iso-Lateral Plate Shoulder Press', shortCode: 'ISP', group: 'upper_push', baseKind: 'incline_bench', loadMechanism: 'plate_loaded', primaryMuscles: ['shoulders', 'triceps'], keywords: ['iso-lateral shoulder press', 'overhead press'], swapFamily: 'vertical_press', provenance: 'movekit-cc-by-4.0' },
  { id: 'lateral_raise_machine', name: 'Seated Lateral Raise Machine', shortCode: 'LTR', group: 'upper_push', baseKind: 'cable_tower', loadMechanism: 'pin_stack', primaryMuscles: ['shoulders'], keywords: ['lateral raise', 'side raise'], swapFamily: 'shoulder_abduction', provenance: 'movekit-cc-by-4.0' },
  { id: 'assisted_dip_pullup', name: 'Assisted Dip & Chin-Up Station', shortCode: 'ADP', group: 'upper_push', baseKind: 'pullup_rig', loadMechanism: 'pin_stack', primaryMuscles: ['chest', 'triceps', 'lats'], keywords: ['assisted dip', 'assisted pull up', 'chest dip', 'tricep dip'], swapFamily: 'vertical_pull_dip', provenance: 'free-exercise-db-unlicense' },
  { id: 'seated_tricep_dip', name: 'Seated Tricep Dip Machine', shortCode: 'TDP', group: 'upper_push', baseKind: 'preacher_curl', loadMechanism: 'pin_stack', primaryMuscles: ['triceps'], keywords: ['tricep dip', 'seated dip', 'machine dip'], swapFamily: 'elbow_extension', provenance: 'free-exercise-db-unlicense' },
  { id: 'tricep_extension_machine', name: 'Overhead / Seated Tricep Extension', shortCode: 'TEX', group: 'upper_push', baseKind: 'preacher_curl', loadMechanism: 'pin_stack', primaryMuscles: ['triceps'], keywords: ['tricep extension', 'machine tricep'], swapFamily: 'elbow_extension', provenance: 'movekit-cc-by-4.0' },

  // 4. Upper Pull Machines (10)
  { id: 'lat_pulldown_stack', name: 'Lat Pulldown Weight Stack', shortCode: 'LPD', group: 'upper_pull', baseKind: 'lat_pulldown', loadMechanism: 'pin_stack', primaryMuscles: ['lats', 'upper_back'], keywords: ['lat pulldown', 'wide grip pulldown', 'close grip pulldown'], swapFamily: 'vertical_pull', provenance: 'free-exercise-db-unlicense' },
  { id: 'iso_lat_pulldown', name: 'Plate-Loaded High Row / Pulldown', shortCode: 'ILP2', group: 'upper_pull', baseKind: 'lat_pulldown', loadMechanism: 'plate_loaded', primaryMuscles: ['lats', 'upper_back'], keywords: ['high row', 'plate loaded pulldown', 'dy row'], swapFamily: 'vertical_pull', provenance: 'movekit-cc-by-4.0' },
  { id: 'seated_cable_row', name: 'Seated Low Cable Row', shortCode: 'SCRW', group: 'upper_pull', baseKind: 'cable_tower', loadMechanism: 'cable', primaryMuscles: ['upper_back', 'lats'], keywords: ['seated cable row', 'low row', 'cable row'], swapFamily: 'horizontal_pull', provenance: 'free-exercise-db-unlicense' },
  { id: 'chest_supported_tbar', name: 'Chest-Supported T-Bar Row', shortCode: 'TBR', group: 'upper_pull', baseKind: 'incline_bench', loadMechanism: 'plate_loaded', primaryMuscles: ['upper_back', 'lats'], keywords: ['t-bar row', 'chest supported row'], swapFamily: 'horizontal_pull', provenance: 'free-exercise-db-unlicense' },
  { id: 'iso_lateral_row', name: 'Iso-Lateral Plate Seated Row', shortCode: 'ILR', group: 'upper_pull', baseKind: 'lat_pulldown', loadMechanism: 'plate_loaded', primaryMuscles: ['upper_back', 'lats'], keywords: ['iso-lateral row', 'machine row', 'seated row'], swapFamily: 'horizontal_pull', provenance: 'movekit-cc-by-4.0' },
  { id: 'pin_seated_row', name: 'Pin-Loaded Diverging Seated Row', shortCode: 'PSR', group: 'upper_pull', baseKind: 'lat_pulldown', loadMechanism: 'pin_stack', primaryMuscles: ['upper_back', 'lats'], keywords: ['seated row', 'machine row'], swapFamily: 'horizontal_pull', provenance: 'free-exercise-db-unlicense' },
  { id: 'pullover_machine', name: 'Nautilus-Style Lat Pullover Machine', shortCode: 'PLO', group: 'upper_pull', baseKind: 'lat_pulldown', loadMechanism: 'pin_stack', primaryMuscles: ['lats', 'chest'], keywords: ['pullover', 'machine pullover'], swapFamily: 'vertical_pull', provenance: 'movekit-cc-by-4.0' },
  { id: 'machine_bicep_curl', name: 'Seated Cam Bicep Curl Machine', shortCode: 'BCL', group: 'upper_pull', baseKind: 'preacher_curl', loadMechanism: 'pin_stack', primaryMuscles: ['biceps'], keywords: ['bicep curl', 'machine curl', 'preacher curl'], swapFamily: 'elbow_flexion', provenance: 'free-exercise-db-unlicense' },
  { id: 'shrug_machine', name: 'Standing Plate-Loaded Shrug', shortCode: 'SHG', group: 'upper_pull', baseKind: 'smith_machine', loadMechanism: 'plate_loaded', primaryMuscles: ['traps'], keywords: ['shrug', 'trap shrug'], swapFamily: 'scapular_elevation', provenance: 'movekit-cc-by-4.0' },
  { id: 'reverse_hyper', name: 'Reverse Hyperextension Bench', shortCode: 'RHY', group: 'upper_pull', baseKind: 'incline_bench', loadMechanism: 'plate_loaded', primaryMuscles: ['glutes', 'lower_back', 'hamstrings'], keywords: ['reverse hyper', 'back extension'], swapFamily: 'hip_extension', provenance: 'movekit-cc-by-4.0' },

  // 5. Cables, Turf & Core (8)
  { id: 'dual_cable_crossover', name: 'Wide Dual Cable Crossover', shortCode: 'CXO', group: 'cables_functional', baseKind: 'cable_crossover', loadMechanism: 'cable', primaryMuscles: ['chest', 'shoulders', 'triceps'], keywords: ['cable crossover', 'cable fly', 'face pull', 'tricep pushdown'], swapFamily: 'cable_multi', provenance: 'free-exercise-db-unlicense' },
  { id: 'functional_trainer', name: 'Compact Dual-Pulley Functional Trainer', shortCode: 'FTR', group: 'cables_functional', baseKind: 'cable_tower', loadMechanism: 'cable', primaryMuscles: ['chest', 'upper_back', 'shoulders', 'biceps'], keywords: ['cable', 'cable curl', 'cable lateral raise', 'pushdown', 'woodchop'], swapFamily: 'cable_multi', provenance: 'movekit-cc-by-4.0' },
  { id: 'multi_jungle_4stack', name: '4-Stack Cable Multi-Jungle', shortCode: 'MJ4', group: 'cables_functional', baseKind: 'cable_crossover', loadMechanism: 'cable', primaryMuscles: ['lats', 'upper_back', 'triceps', 'biceps'], keywords: ['cable row', 'lat pulldown', 'tricep pushdown', 'cable curl'], swapFamily: 'cable_multi', provenance: 'movekit-cc-by-4.0' },
  { id: 'calisthenics_rig', name: 'Pull-Up & Functional Rig', shortCode: 'RIG', group: 'cables_functional', baseKind: 'pullup_rig', loadMechanism: 'bodyweight', primaryMuscles: ['lats', 'abdominals'], keywords: ['pull up', 'chin up', 'hanging leg raise', 'muscle up'], swapFamily: 'vertical_pull', provenance: 'free-exercise-db-unlicense' },
  { id: 'kettlebell_sled_bay', name: 'Kettlebell & Sled Turf Zone', shortCode: 'KBL', group: 'cables_functional', baseKind: 'kettlebell_zone', loadMechanism: 'free_weight', primaryMuscles: ['glutes', 'quadriceps', 'hamstrings'], keywords: ['kettlebell', 'goblet squat', 'sled push', 'farmer carry'], swapFamily: 'functional_carry', provenance: 'free-exercise-db-unlicense' },
  { id: 'ab_crunch_machine', name: 'Weighted Ab Crunch Machine', shortCode: 'ABC', group: 'cables_functional', baseKind: 'ab_mat', loadMechanism: 'pin_stack', primaryMuscles: ['abdominals'], keywords: ['ab crunch', 'machine crunch', 'cable crunch'], swapFamily: 'trunk_flexion', provenance: 'free-exercise-db-unlicense' },
  { id: 'back_extension_45', name: '45° Back Extension / Roman Chair', shortCode: 'BEX', group: 'cables_functional', baseKind: 'ab_mat', loadMechanism: 'bodyweight', primaryMuscles: ['lower_back', 'glutes'], keywords: ['back extension', 'hyperextension'], swapFamily: 'hip_extension', provenance: 'free-exercise-db-unlicense' },
  { id: 'mobility_mat_zone', name: 'Core & Mobility Mat Bay', shortCode: 'MAT', group: 'cables_functional', baseKind: 'ab_mat', loadMechanism: 'bodyweight', primaryMuscles: ['abdominals'], keywords: ['plank', 'ab wheel', 'dead bug', 'stretch', 'mobility'], swapFamily: 'trunk_stability', provenance: 'free-exercise-db-unlicense' },

  // 6. Cardio & Studios (9)
  { id: 'commercial_treadmill', name: 'Commercial Motorized Treadmill', shortCode: 'TRD', group: 'cardio_studios', baseKind: 'treadmill', loadMechanism: 'cardio', primaryMuscles: ['cardio'], keywords: ['treadmill', 'running', 'incline walk'], swapFamily: 'cardio_run', provenance: 'free-exercise-db-unlicense' },
  { id: 'curved_sprint_treadmill', name: 'Curved Non-Motorized Sprint Treadmill', shortCode: 'CTR', group: 'cardio_studios', baseKind: 'treadmill', loadMechanism: 'cardio', primaryMuscles: ['cardio'], keywords: ['skillrun', 'curved treadmill', 'sprint'], swapFamily: 'cardio_run', provenance: 'movekit-cc-by-4.0' },
  { id: 'concept2_row_erg', name: 'Flywheel Rowing Ergometer', shortCode: 'ROW', group: 'cardio_studios', baseKind: 'rowing_machine', loadMechanism: 'cardio', primaryMuscles: ['cardio', 'upper_back'], keywords: ['rowing', 'row erg', 'concept2'], swapFamily: 'cardio_row', provenance: 'free-exercise-db-unlicense' },
  { id: 'air_bike_erg', name: 'Dual-Action Air / Assault Bike', shortCode: 'ABK', group: 'cardio_studios', baseKind: 'bike_erg', loadMechanism: 'cardio', primaryMuscles: ['cardio', 'quadriceps'], keywords: ['assault bike', 'air bike', 'echo bike'], swapFamily: 'cardio_cycle', provenance: 'movekit-cc-by-4.0' },
  { id: 'bike_erg_upright', name: 'Upright / Wattage BikeErg', shortCode: 'BKE', group: 'cardio_studios', baseKind: 'bike_erg', loadMechanism: 'cardio', primaryMuscles: ['cardio', 'quadriceps'], keywords: ['cycling', 'stationary bike', 'bike erg'], swapFamily: 'cardio_cycle', provenance: 'free-exercise-db-unlicense' },
  { id: 'spin_studio_bike', name: 'Indoor Cycling / Spin Bike Row', shortCode: 'SPN', group: 'cardio_studios', baseKind: 'bike_erg', loadMechanism: 'cardio', primaryMuscles: ['cardio', 'quadriceps'], keywords: ['spin', 'indoor cycling', 'virtual cycling'], swapFamily: 'cardio_cycle', provenance: 'gym-spec-facility' },
  { id: 'ski_erg_station', name: 'Standing Ski Ergometer', shortCode: 'SKI', group: 'cardio_studios', baseKind: 'ski_erg', loadMechanism: 'cardio', primaryMuscles: ['cardio', 'lats'], keywords: ['ski erg', 'skierg'], swapFamily: 'cardio_upper', provenance: 'movekit-cc-by-4.0' },
  { id: 'stair_climber', name: 'Revolving Stair Climber', shortCode: 'STR', group: 'cardio_studios', baseKind: 'treadmill', loadMechanism: 'cardio', primaryMuscles: ['cardio', 'glutes', 'calves'], keywords: ['stairmaster', 'stair climber', 'stepmill'], swapFamily: 'cardio_climb', provenance: 'free-exercise-db-unlicense' },
  { id: 'elliptical_cross_trainer', name: 'Elliptical Cross-Trainer', shortCode: 'ELP', group: 'cardio_studios', baseKind: 'treadmill', loadMechanism: 'cardio', primaryMuscles: ['cardio'], keywords: ['elliptical', 'cross trainer'], swapFamily: 'cardio_low_impact', provenance: 'free-exercise-db-unlicense' },

  // 7. Wet, Spa & Club Facilities (9)
  { id: 'lap_pool_20_25m', name: '20m–25m Heated Lap Pool', shortCode: 'POL', group: 'wet_recovery', baseKind: 'lap_pool', loadMechanism: 'wet_amenity', primaryMuscles: ['cardio'], keywords: ['swim', 'swimming', 'freestyle', 'lap pool'], swapFamily: 'aquatics', provenance: 'gym-spec-facility' },
  { id: 'whirlpool_spa', name: 'Whirlpool / Hydrotherapy Spa', shortCode: 'SPA', group: 'wet_recovery', baseKind: 'lap_pool', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['whirlpool', 'jacuzzi', 'spa'], swapFamily: 'thermal_recovery', provenance: 'gym-spec-facility' },
  { id: 'cedar_sauna', name: 'Cedar Dry Sauna', shortCode: 'SAU', group: 'wet_recovery', baseKind: 'sauna_bench', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['sauna'], swapFamily: 'thermal_recovery', provenance: 'gym-spec-facility' },
  { id: 'steam_room', name: 'Aroma Steam Room', shortCode: 'STM', group: 'wet_recovery', baseKind: 'sauna_bench', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['steam room', 'steam'], swapFamily: 'thermal_recovery', provenance: 'gym-spec-facility' },
  { id: 'cold_plunge_tub', name: 'Cold Plunge / Contrast Tub', shortCode: 'CLD', group: 'wet_recovery', baseKind: 'shower_stall', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['cold plunge', 'ice bath'], swapFamily: 'thermal_recovery', provenance: 'gym-spec-facility' },
  { id: 'rain_shower_suite', name: 'Rain Shower Suite', shortCode: 'SHW', group: 'wet_recovery', baseKind: 'shower_stall', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['shower'], swapFamily: 'club_amenity', provenance: 'gym-spec-facility' },
  { id: 'locker_changing_bank', name: 'Wristband Lockers & Changing', shortCode: 'LCK', group: 'wet_recovery', baseKind: 'locker_bank', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['locker', 'changing'], swapFamily: 'club_amenity', provenance: 'gym-spec-facility' },
  { id: 'reception_turnstiles', name: 'Reception Desk & Entry Gates', shortCode: 'RCP', group: 'wet_recovery', baseKind: 'front_desk', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['reception'], swapFamily: 'club_amenity', provenance: 'gym-spec-facility' },
  { id: 'cafe_espresso_bar', name: 'Club Café / Espresso Counter', shortCode: 'CAF', group: 'wet_recovery', baseKind: 'espresso_bar', loadMechanism: 'wet_amenity', primaryMuscles: ['recovery'], keywords: ['espresso', 'cafe', 'coffee'], swapFamily: 'club_amenity', provenance: 'gym-spec-facility' },
];

export const MACHINE_ARCHETYPE_BY_ID: Readonly<Record<string, MachineArchetype>> = Object.fromEntries(
  MACHINE_ARCHETYPES.map((m) => [m.id, m]),
);

export function getMachineArchetypesByGroup(group: MachineCatalogGroup): readonly MachineArchetype[] {
  return MACHINE_ARCHETYPES.filter((m) => m.group === group);
}
