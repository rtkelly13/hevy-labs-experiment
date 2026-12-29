export type HevySetType = 'warmup' | 'normal' | 'failure' | 'dropset';

export interface HevyUserInfo {
  id: string;
  name: string;
  url?: string;
  username?: string;
}

export interface HevySet {
  index: number;
  type: HevySetType;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  custom_metric?: number | null;
}

export interface HevyWorkoutExercise {
  index: number;
  title: string;
  notes?: string | null;
  exercise_template_id: string;
  superset_id?: number | null;
  sets: HevySet[];
}

export interface HevyWorkout {
  id: string;
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  updated_at?: string;
  created_at?: string;
  exercises: HevyWorkoutExercise[];
}

export interface HevyRoutineSet {
  index: number;
  type: HevySetType;
  weight_kg: number | null;
  reps: number | null;
  rep_range?: { start: number | null; end: number | null } | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe?: number | null;
}

export interface HevyRoutineExercise {
  index: number;
  title: string;
  rest_seconds?: number | null;
  notes?: string | null;
  exercise_template_id: string;
  superset_id?: number | null;
  sets: HevyRoutineSet[];
}

export interface HevyRoutine {
  id: string;
  title: string;
  folder_id?: number | null;
  notes?: string | null;
  updated_at?: string;
  created_at?: string;
  exercises: HevyRoutineExercise[];
}

export interface HevyRoutineFolder {
  id: number;
  index: number;
  title: string;
  updated_at?: string;
  created_at?: string;
}

export interface HevyExerciseTemplate {
  id: string;
  title: string;
  type: string;
  primary_muscle_group: string;
  secondary_muscle_groups: string[];
  equipment?: string | null;
  is_custom: boolean;
}

export interface HevyWorkoutEvent {
  type: 'updated' | 'deleted';
  id?: string;
  deleted_at?: string;
  workout?: HevyWorkout;
}

export interface HevyExerciseHistoryEntry {
  workout_id: string;
  workout_title: string;
  workout_start_time: string;
  workout_end_time: string;
  exercise_template_id: string;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  set_type: HevySetType;
}

export interface HevyBodyMeasurement {
  id?: string;
  date: string;
  weight_kg?: number | null;
  body_fat_percentage?: number | null;
}

export interface CreateRoutineInput {
  title: string;
  folder_id?: number | null;
  notes?: string | null;
  exercises: Array<{
    exercise_template_id: string;
    superset_id?: number | null;
    rest_seconds?: number | null;
    notes?: string | null;
    sets: Array<{
      type: HevySetType;
      weight_kg?: number | null;
      reps?: number | null;
      distance_meters?: number | null;
      duration_seconds?: number | null;
      rpe?: number | null;
    }>;
  }>;
}

export type LabConnectionMode = 'oauth' | 'demo' | 'api-key' | 'disconnected';

export interface LabSnapshotSummary {
  totalWorkouts: number;
  loadedWorkouts: number;
  totalRoutines: number;
  totalSets: number;
  workingSets: number;
  totalTonnageKg: number;
  averageDurationMinutes: number;
  uniqueExercises: number;
  latestWorkoutAt: string | null;
}

export interface LabSnapshot {
  mode: Exclude<LabConnectionMode, 'disconnected'>;
  syncedAt: string;
  user: HevyUserInfo;
  workoutCount: number;
  workouts: HevyWorkout[];
  routines: HevyRoutine[];
  exerciseTemplates: HevyExerciseTemplate[];
  bodyMeasurements: HevyBodyMeasurement[];
  summary: LabSnapshotSummary;
  warnings: string[];
}
