import type { LabSnapshot } from '@/lib/hevy/types';

export type AvatarSkinTone = 'light' | 'warm' | 'tan' | 'amber' | 'deep';
export type AvatarHairStyle = 'dark' | 'ginger' | 'blonde' | 'silver' | 'buzz';
export type AvatarOutfitColor = 'cobalt' | 'crimson' | 'emerald' | 'amber' | 'violet' | 'obsidian';
export type AvatarAccessory = 'headband_red' | 'headband_teal' | 'gold_crown' | 'none';

export interface LifterAppearance {
  skin: AvatarSkinTone;
  hair: AvatarHairStyle;
  outfit: AvatarOutfitColor;
  accessory: AvatarAccessory;
}

export const DEFAULT_LIFTER_APPEARANCE: LifterAppearance = {
  skin: 'warm',
  hair: 'dark',
  outfit: 'cobalt',
  accessory: 'headband_red',
};

export interface SimsMotive {
  id: 'pump' | 'strength' | 'recovery' | 'variety' | 'consistency';
  label: string;
  value: number; // 0..100
  status: 'high' | 'mid' | 'low';
  detail: string;
}

export interface SimsMoodlet {
  id: string;
  title: string;
  bonus: string;
  tone: 'positive' | 'neutral' | 'tense';
  detail: string;
}

export interface SimsStatusReport {
  plumbobMood: 'energized' | 'focused' | 'strained';
  moodLabel: string;
  motives: SimsMotive[];
  moodlets: SimsMoodlet[];
}

function clamp100(v: number): number {
  return Math.max(8, Math.min(100, Math.round(v)));
}

function motiveStatus(v: number): 'high' | 'mid' | 'low' {
  if (v >= 70) return 'high';
  if (v >= 40) return 'mid';
  return 'low';
}

/**
 * Translates real Hevy workout telemetry into Sims-style Motives, Moodlets,
 * and Plumbob colour so the avatar reflects honest training state.
 */
export function computeSimsStatus(snapshot: LabSnapshot): SimsStatusReport {
  const workouts = snapshot.workouts;
  if (workouts.length === 0) {
    return {
      plumbobMood: 'focused',
      moodLabel: 'RESTING',
      motives: [
        { id: 'pump', label: 'Pump', value: 20, status: 'low', detail: 'No workouts logged yet' },
        { id: 'strength', label: 'Strength', value: 50, status: 'mid', detail: 'Waiting for first lift' },
        { id: 'recovery', label: 'Recovery', value: 95, status: 'high', detail: 'Fully rested' },
        { id: 'variety', label: 'Variety', value: 20, status: 'low', detail: '0 movements tracked' },
        { id: 'consistency', label: 'Streak', value: 15, status: 'low', detail: 'Start a session in Hevy' },
      ],
      moodlets: [
        {
          id: 'fresh-start',
          title: 'Fresh Gym Bag',
          bonus: '+1',
          tone: 'neutral',
          detail: 'Ready for session #1.',
        },
      ],
    };
  }

  const refMs = Date.parse(snapshot.syncedAt) || Date.parse(workouts[0].start_time);
  const dayMs = 24 * 60 * 60 * 1000;

  let recentWorkingSets = 0;
  let rpeSum = 0;
  let rpeCount = 0;
  let recentTonnage = 0;
  let olderTonnage = 0;

  for (let i = 0; i < workouts.length; i++) {
    const w = workouts[i];
    const ageDays = Math.max(0, (refMs - Date.parse(w.start_time)) / dayMs);
    let wTonnage = 0;

    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (s.type === 'warmup') continue;
        if (ageDays <= 7) recentWorkingSets += 1;
        if (typeof s.rpe === 'number' && s.rpe > 0) {
          rpeSum += s.rpe;
          rpeCount += 1;
        }
        if (s.weight_kg && s.reps) {
          wTonnage += s.weight_kg * s.reps;
        }
      }
    }

    if (i < Math.min(6, workouts.length)) {
      recentTonnage += wTonnage;
    } else if (i < Math.min(12, workouts.length)) {
      olderTonnage += wTonnage;
    }
  }

  const avgRpe = rpeCount > 0 ? rpeSum / rpeCount : 7.8;
  const daysSinceLatest = Math.max(
    0,
    (refMs - Date.parse(workouts[0].end_time || workouts[0].start_time)) / dayMs,
  );
  const recentWeeksCount = workouts.filter(
    (w) => (refMs - Date.parse(w.start_time)) / dayMs <= 28,
  ).length;

  const pump = clamp100((recentWorkingSets / 42) * 100);
  const tonnageRatio = olderTonnage > 0 ? recentTonnage / olderTonnage : 1.05;
  const strength = clamp100(55 + (tonnageRatio - 0.85) * 110);
  const recovery = clamp100(92 - Math.max(0, avgRpe - 7.2) * 20 + Math.min(18, daysSinceLatest * 6));
  const variety = clamp100((snapshot.summary.uniqueExercises / 12) * 100);
  const consistency = clamp100((recentWeeksCount / 12) * 100);

  const motives: SimsMotive[] = [
    {
      id: 'pump',
      label: 'Pump',
      value: pump,
      status: motiveStatus(pump),
      detail: `${recentWorkingSets} working sets in last 7d`,
    },
    {
      id: 'strength',
      label: 'Strength',
      value: strength,
      status: motiveStatus(strength),
      detail: `${Math.round(tonnageRatio * 100)}% vs prior block tonnage`,
    },
    {
      id: 'recovery',
      label: 'Recovery',
      value: recovery,
      status: motiveStatus(recovery),
      detail: `Avg RPE ${avgRpe.toFixed(1)} · ${daysSinceLatest.toFixed(1)}d since last`,
    },
    {
      id: 'variety',
      label: 'Variety',
      value: variety,
      status: motiveStatus(variety),
      detail: `${snapshot.summary.uniqueExercises} distinct movements`,
    },
    {
      id: 'consistency',
      label: 'Streak',
      value: consistency,
      status: motiveStatus(consistency),
      detail: `${recentWeeksCount} sessions in last 28d`,
    },
  ];

  const moodlets: SimsMoodlet[] = [];
  if (tonnageRatio >= 1.04) {
    moodlets.push({
      id: 'pr-momentum',
      title: 'Progressive Overload',
      bonus: '+3 Energized',
      tone: 'positive',
      detail: 'Recent 6-session tonnage is trending above the prior block.',
    });
  }
  if (recentWeeksCount >= 10) {
    moodlets.push({
      id: 'iron-habit',
      title: 'Iron Habit',
      bonus: '+2 Focused',
      tone: 'positive',
      detail: `${recentWeeksCount} workouts logged in the past 4 weeks.`,
    });
  }
  if (avgRpe >= 8.5) {
    moodlets.push({
      id: 'high-rpe',
      title: 'Heavy Grinder',
      bonus: '-1 Tense',
      tone: 'tense',
      detail: `Average working RPE is ${avgRpe.toFixed(1)} — deload or smoothie bar recommended.`,
    });
  }
  if (moodlets.length === 0) {
    moodlets.push({
      id: 'steady-groove',
      title: 'Steady Training Groove',
      bonus: '+1 Focused',
      tone: 'neutral',
      detail: 'Consistent sessions with sustainable effort.',
    });
  }

  const plumbobMood: SimsStatusReport['plumbobMood'] =
    recovery < 48 || avgRpe >= 8.7
      ? 'strained'
      : pump >= 65 && strength >= 65
        ? 'energized'
        : 'focused';

  const moodLabel =
    plumbobMood === 'energized'
      ? 'ENERGIZED'
      : plumbobMood === 'strained'
        ? 'FATIGUED'
        : 'FOCUSED';

  return { plumbobMood, moodLabel, motives, moodlets };
}
