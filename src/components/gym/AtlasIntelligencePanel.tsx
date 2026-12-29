'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  Progress,
  Select,
  SeverityBadge,
  useCopyToClipboard,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  ArrowRightLeft,
  Check,
  Clock,
  Compass,
  Filter,
  MapPin,
  Send,
  Share2,
} from 'lucide-react';
import { STATION_BY_KIND } from '@/lib/gym/catalog';
import {
  buildAdaptedTravelRoutine,
  COMPATIBILITY_WEIGHTS,
  estimateGymCongestion,
  findBestTrainingWindows,
  scoreRoutineCompatibility,
  suggestStationSwaps,
  type CongestionDayKind,
  type CongestionLevel,
  type ExerciseCompatibilityEntry,
  type ExerciseSwapSuggestion,
  type GymCongestionEstimate,
} from '@/lib/gym/compatibility';
import { extractGymTags, gymMatchesTag } from '@/lib/gym/mapper';
import { optimizeRoutineOrderForGym } from '@/lib/gym/routineOptimizer';
import type { GymSpec } from '@/lib/gym/schema';
import { buildGymShareUrl, encodeGymSpecToToken } from '@/lib/gym/shareCodec';
import { parseGymTag } from '@/lib/hevy/exercise-stats';
import type {
  CreateRoutineInput,
  HevyRoutine,
  HevyWorkout,
  LabSnapshot,
} from '@/lib/hevy/types';
import {
  gymMatchesAmenity,
  type GymAtlasTravelArc,
} from './GymAtlasMap';

export const ATLAS_AMENITY_FILTERS = [
  'All',
  '25m Pool',
  'Sauna',
  'Multi-Floor',
  'Sprint Turf',
  'Calibrated Plates',
  'Home Studio',
] as const;

export type AtlasAmenityFilter = (typeof ATLAS_AMENITY_FILTERS)[number];

const CONGESTION_PRESETS: ReadonlyArray<{ label: string; hour: number }> = [
  { label: '06:30', hour: 6 },
  { label: '12:30', hour: 12 },
  { label: '18:00', hour: 18 },
  { label: '21:00', hour: 21 },
];

const KEEP_ORIGINAL_VALUE = '__keep_original__';
const MAX_SWAP_RAW_SCORE = 122;

export interface TravelogueGymSummary {
  gymId: string;
  gymName: string;
  city: string;
  country: string;
  workoutsCount: number;
  tonnageKg: number;
  lastTrainedAt: string | null;
}

export interface TravelogueFootprint {
  summaries: TravelogueGymSummary[];
  arcs: GymAtlasTravelArc[];
  taggedWorkoutsCount: number;
}

export interface AtlasIntelligencePanelProps {
  gyms: readonly GymSpec[];
  activeGym: GymSpec;
  snapshot: LabSnapshot;
  onSelectGym: (gymId: string) => void;
  /** Controlled amenity filter; when omitted the panel manages filter state internally. */
  selectedAmenity?: string | null;
  onSelectAmenity?: (amenity: string | null) => void;
  /** Notified whenever the Peak-Hour Congestion Scrubber updates so the indoor canvas can paint live heat. */
  onCongestionChange?: (congestion: GymCongestionEstimate) => void;
  /** Optional callback invoked when a ported routine is created via POST /api/hevy/routines. */
  onRoutinePushed?: (routine: HevyRoutine) => void;
  /** Optional callback reporting computed compatibility scores across all gyms for the selected routine. */
  onCompatibilityMapChange?: (compatibilityByGymId: Record<string, number>) => void;
  /** Optional callback reporting travelogue arcs computed from @gym:<slug> workout tags. */
  onTravelogueChange?: (footprint: TravelogueFootprint) => void;
}

interface PushedRoutineNotice {
  gymId: string;
  title: string;
  mode: string;
  simulated: boolean;
  swapsApplied: number;
  savedMeters: number;
}

function workoutToVirtualRoutine(workout: HevyWorkout): HevyRoutine {
  return {
    id: `workout-fallback-${workout.id}`,
    title: workout.title,
    folder_id: null,
    notes: workout.description ?? null,
    created_at: workout.created_at ?? workout.start_time,
    updated_at: workout.updated_at ?? workout.end_time,
    exercises: workout.exercises.map((ex) => ({
      index: ex.index,
      title: ex.title,
      exercise_template_id: ex.exercise_template_id,
      superset_id: ex.superset_id ?? null,
      rest_seconds: null,
      notes: ex.notes ?? null,
      sets: ex.sets.map((s) => ({
        index: s.index,
        type: s.type,
        weight_kg: s.weight_kg,
        reps: s.reps,
        distance_meters: s.distance_meters,
        duration_seconds: s.duration_seconds,
        rpe: s.rpe,
      })),
    })),
  };
}

function computeWorkoutTonnageKg(workout: HevyWorkout): number {
  let tonnage = 0;
  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (set.type === 'warmup') continue;
      const weight = set.weight_kg ?? 0;
      const reps = set.reps ?? 0;
      if (weight > 0 && reps > 0) {
        tonnage += weight * reps;
      }
    }
  }
  return Math.round(tonnage);
}

/**
 * Builds per-gym travelogue stats and weighted city-to-city arcs from @gym:<slug> workout tags.
 */
export function computeTravelogueFootprint(
  workouts: readonly HevyWorkout[],
  gyms: readonly GymSpec[],
): TravelogueFootprint {
  const chronological = [...workouts].sort(
    (a, b) => Date.parse(a.start_time) - Date.parse(b.start_time),
  );

  const summaryMap = new Map<string, TravelogueGymSummary>();
  const arcMap = new Map<string, GymAtlasTravelArc>();
  let taggedWorkoutsCount = 0;
  let previousGymId: string | null = null;

  for (const workout of chronological) {
    const rawTags = extractGymTags(workout.description);
    const parsedSingle = parseGymTag(workout.description);
    const tags =
      parsedSingle && !rawTags.includes(parsedSingle)
        ? [...rawTags, parsedSingle]
        : rawTags;

    if (tags.length === 0) continue;

    const matchedGym = gyms.find((gym) => tags.some((tag) => gymMatchesTag(gym, tag)));
    if (!matchedGym) continue;

    taggedWorkoutsCount += 1;
    const tonnageKg = computeWorkoutTonnageKg(workout);
    const existing = summaryMap.get(matchedGym.id);
    if (existing) {
      existing.workoutsCount += 1;
      existing.tonnageKg += tonnageKg;
      existing.lastTrainedAt = workout.start_time;
    } else {
      summaryMap.set(matchedGym.id, {
        gymId: matchedGym.id,
        gymName: matchedGym.name,
        city: matchedGym.location?.city ?? 'Custom Pin',
        country: matchedGym.location?.country ?? 'Atlas',
        workoutsCount: 1,
        tonnageKg,
        lastTrainedAt: workout.start_time,
      });
    }

    if (previousGymId && previousGymId !== matchedGym.id) {
      const [a, b] =
        previousGymId < matchedGym.id
          ? [previousGymId, matchedGym.id]
          : [matchedGym.id, previousGymId];
      const arcKey = `${a}=>${b}`;
      const existingArc = arcMap.get(arcKey);
      if (existingArc) {
        existingArc.workoutsCount += 1;
      } else {
        arcMap.set(arcKey, {
          fromGymId: previousGymId,
          toGymId: matchedGym.id,
          workoutsCount: 1,
        });
      }
    }
    previousGymId = matchedGym.id;
  }

  const summaries = Array.from(summaryMap.values()).sort(
    (a, b) => b.workoutsCount - a.workoutsCount || b.tonnageKg - a.tonnageKg,
  );
  const arcs = Array.from(arcMap.values()).sort(
    (a, b) => b.workoutsCount - a.workoutsCount,
  );

  return { summaries, arcs, taggedWorkoutsCount };
}

function swapSimilarityPct(swap: ExerciseSwapSuggestion): number {
  return Math.min(99, Math.max(45, Math.round((swap.score / MAX_SWAP_RAW_SCORE) * 100)));
}

function compatibilityAccent(score: number): 'success' | 'warning' | 'danger' {
  if (score >= 80) return 'success';
  if (score >= 55) return 'warning';
  return 'danger';
}

function congestionSeverity(
  level: CongestionLevel,
): 'resolved' | 'info' | 'warning' | 'critical' {
  switch (level) {
    case 'quiet':
      return 'resolved';
    case 'moderate':
      return 'info';
    case 'busy':
      return 'warning';
    case 'peak':
      return 'critical';
  }
}

function congestionAccent(level: CongestionLevel): 'success' | 'info' | 'warning' | 'danger' {
  switch (level) {
    case 'quiet':
      return 'success';
    case 'moderate':
      return 'info';
    case 'busy':
      return 'warning';
    case 'peak':
      return 'danger';
  }
}

function formatHourLabel(hour: number): string {
  const padded = String(hour).padStart(2, '0');
  return `${padded}:00`;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  return new Date(parsed).toISOString().slice(0, 10);
}

function quietToggleButtonClass(isActive: boolean): string {
  return `inline-flex items-center gap-1.5 px-2 py-1 text-xs font-mono uppercase border transition-colors cursor-pointer ${
    isActive
      ? 'bg-accent-primary border-edge-strong text-content-inverse font-semibold'
      : 'border-edge-default bg-surface-base text-content-secondary hover:text-content-primary hover:border-edge-strong'
  }`;
}

export function AtlasIntelligencePanel({
  gyms,
  activeGym,
  snapshot,
  onSelectGym,
  selectedAmenity: controlledAmenity,
  onSelectAmenity,
  onCongestionChange,
  onRoutinePushed,
  onCompatibilityMapChange,
  onTravelogueChange,
}: AtlasIntelligencePanelProps) {
  const { show } = useToast();
  const { copied, copy } = useCopyToClipboard(2400);

  // Amenity filter (controlled or internal)
  const [internalAmenity, setInternalAmenity] = useState<string | null>(null);
  const activeAmenity =
    controlledAmenity !== undefined ? controlledAmenity : internalAmenity;

  const setAmenity = (next: string | null) => {
    const normalized = next === 'All' ? null : next;
    if (onSelectAmenity) {
      onSelectAmenity(normalized);
    } else {
      setInternalAmenity(normalized);
    }
  };

  // Routine list (Hevy routines with clean fallback to unique recent workouts)
  const selectableRoutines = useMemo<HevyRoutine[]>(() => {
    if (snapshot.routines.length > 0) {
      return snapshot.routines;
    }
    const seenTitles = new Set<string>();
    const fallbacks: HevyRoutine[] = [];
    for (const workout of snapshot.workouts) {
      if (workout.exercises.length === 0) continue;
      const key = workout.title.trim().toLowerCase();
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      fallbacks.push(workoutToVirtualRoutine(workout));
      if (fallbacks.length >= 6) break;
    }
    return fallbacks;
  }, [snapshot.routines, snapshot.workouts]);

  const usingWorkoutFallback = snapshot.routines.length === 0 && selectableRoutines.length > 0;

  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(
    () => selectableRoutines[0]?.id ?? '',
  );
  const [keepCompoundsFirst, setKeepCompoundsFirst] = useState<boolean>(true);
  // Map of `${gymId}::${routineId}::${exerciseIndex}` -> selected templateId or KEEP_ORIGINAL_VALUE
  const [swapOverrides, setSwapOverrides] = useState<Record<string, string>>({});
  const [isPushingRoutine, setIsPushingRoutine] = useState<boolean>(false);
  const [lastPushed, setLastPushed] = useState<PushedRoutineNotice | null>(null);

  // Congestion scrubber state
  const [dayKind, setDayKind] = useState<CongestionDayKind>('weekday');
  const [selectedHour, setSelectedHour] = useState<number>(18);

  // Share link preview state
  const [sharePreview, setSharePreview] = useState<{
    tokenLength: number;
    url: string;
  } | null>(null);

  const selectedRoutine = useMemo(
    () =>
      selectableRoutines.find((r) => r.id === selectedRoutineId) ??
      selectableRoutines[0] ??
      null,
    [selectableRoutines, selectedRoutineId],
  );

  // Compatibility across all gyms for map pins and filter chips
  const compatibilityByGymId = useMemo(() => {
    const map: Record<string, number> = {};
    if (!selectedRoutine) return map;
    for (const gym of gyms) {
      map[gym.id] = scoreRoutineCompatibility({
        gym,
        routine: selectedRoutine,
        templates: snapshot.exerciseTemplates,
      }).score;
    }
    return map;
  }, [gyms, selectedRoutine, snapshot.exerciseTemplates]);

  useEffect(() => {
    onCompatibilityMapChange?.(compatibilityByGymId);
  }, [compatibilityByGymId, onCompatibilityMapChange]);

  const filteredGyms = useMemo(
    () => gyms.filter((gym) => gymMatchesAmenity(gym, activeAmenity)),
    [activeAmenity, gyms],
  );

  const amenityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const amenity of ATLAS_AMENITY_FILTERS) {
      counts[amenity] = gyms.filter((gym) => gymMatchesAmenity(gym, amenity)).length;
    }
    return counts;
  }, [gyms]);

  // Base compatibility report on activeGym
  const baseReport = useMemo(() => {
    if (!selectedRoutine) return null;
    return scoreRoutineCompatibility({
      gym: activeGym,
      routine: selectedRoutine,
      templates: snapshot.exerciseTemplates,
    });
  }, [activeGym, selectedRoutine, snapshot.exerciseTemplates]);

  // Ranked alternative suggestions (up to 5) per exercise index for interactive swap picking
  const alternativesByIndex = useMemo(() => {
    const map = new Map<number, ExerciseSwapSuggestion[]>();
    if (!selectedRoutine || !baseReport) return map;

    for (const entry of baseReport.entries) {
      if (
        entry.matchKind === 'swap_available' ||
        entry.matchKind === 'missing' ||
        entry.matchKind === 'equipment_fallback'
      ) {
        const ranked = suggestStationSwaps({
          exercise: {
            exercise_template_id: entry.exerciseTemplateId,
            title: entry.title,
          },
          gym: activeGym,
          templates: snapshot.exerciseTemplates,
          maxSuggestions: 5,
        });
        map.set(entry.index, ranked);
      }
    }
    return map;
  }, [activeGym, baseReport, selectedRoutine, snapshot.exerciseTemplates]);

  const makeOverrideKey = (exerciseIndex: number): string =>
    `${activeGym.id}::${selectedRoutine?.id ?? 'none'}::${exerciseIndex}`;

  const resolveActiveSwap = (
    entry: ExerciseCompatibilityEntry,
  ): ExerciseSwapSuggestion | null => {
    const candidates = alternativesByIndex.get(entry.index) ?? entry.swaps;
    const override = swapOverrides[makeOverrideKey(entry.index)];

    if (override === KEEP_ORIGINAL_VALUE) {
      return null;
    }
    if (override) {
      const explicit = candidates.find((c) => c.template.id === override);
      if (explicit) return explicit;
    }
    if (entry.matchKind === 'swap_available' && candidates.length > 0) {
      return candidates[0];
    }
    return null;
  };

  // Build effective ported routine incorporating user-selected swaps + multi-floor walking optimization
  const portedPlan = useMemo(() => {
    if (!selectedRoutine || !baseReport) return null;

    const baselineTravel = buildAdaptedTravelRoutine({
      routine: selectedRoutine,
      gym: activeGym,
      templates: snapshot.exerciseTemplates,
    });

    let effectiveWeightSum = 0;
    let directCount = 0;
    let swapCount = 0;
    let missingCount = 0;

    const chosenSwaps: Array<{
      index: number;
      originalTitle: string;
      swap: ExerciseSwapSuggestion;
    }> = [];

    const adaptedExercises: HevyRoutine['exercises'] = selectedRoutine.exercises.map(
      (ex, idx) => {
        const entry = baseReport.entries[idx];
        const candidates = alternativesByIndex.get(entry.index) ?? entry.swaps;
        const override = swapOverrides[`${activeGym.id}::${selectedRoutine.id}::${entry.index}`];

        let activeSwap: ExerciseSwapSuggestion | null = null;
        if (override === KEEP_ORIGINAL_VALUE) {
          activeSwap = null;
        } else if (override) {
          activeSwap = candidates.find((c) => c.template.id === override) ?? null;
        } else if (entry.matchKind === 'swap_available' && candidates.length > 0) {
          activeSwap = candidates[0];
        }

        const baseSets =
          ex.sets.length > 0
            ? ex.sets
            : [
                {
                  index: 0,
                  type: 'normal' as const,
                  weight_kg: null,
                  reps: 10,
                  distance_meters: null,
                  duration_seconds: null,
                  rpe: null,
                },
              ];

        if (activeSwap) {
          swapCount += 1;
          effectiveWeightSum +=
            entry.matchKind === 'equipment_fallback'
              ? Math.max(COMPATIBILITY_WEIGHTS.equipment_fallback, COMPATIBILITY_WEIGHTS.swap_available)
              : COMPATIBILITY_WEIGHTS.swap_available;
          chosenSwaps.push({
            index: ex.index,
            originalTitle: ex.title,
            swap: activeSwap,
          });

          const stationLabel =
            activeSwap.station.label ?? STATION_BY_KIND[activeSwap.station.kind].name;
          const adaptedSets = baseSets.map((s) => {
            if (activeSwap.template.type === 'bodyweight_reps') {
              return { ...s, weight_kg: null, reps: s.reps ?? 10 };
            }
            if (activeSwap.template.type === 'distance_duration') {
              return {
                ...s,
                weight_kg: null,
                reps: null,
                distance_meters: s.distance_meters ?? 500,
                duration_seconds: s.duration_seconds ?? 120,
              };
            }
            return s;
          });

          const noteParts = [
            `${activeSwap.levelCode} · ${stationLabel}`,
            `Swapped from ${ex.title}`,
            ex.notes?.trim() ?? '',
          ].filter(Boolean);

          return {
            ...ex,
            exercise_template_id: activeSwap.template.id,
            title: activeSwap.template.title,
            notes: noteParts.join(' | '),
            sets: adaptedSets,
          };
        }

        if (entry.stationId && entry.stationLabel && entry.levelCode) {
          directCount += 1;
          effectiveWeightSum += entry.weight;
          const noteParts = [
            `${entry.levelCode} · ${entry.stationLabel}`,
            ex.notes?.trim() ?? '',
          ].filter(Boolean);
          return {
            ...ex,
            notes: noteParts.join(' | '),
            sets: baseSets,
          };
        }

        missingCount += 1;
        const noteParts = [
          `Unavailable at ${activeGym.name}`,
          ex.notes?.trim() ?? '',
        ].filter(Boolean);
        return {
          ...ex,
          notes: noteParts.join(' | '),
          sets: baseSets,
        };
      },
    );

    const totalCount = selectedRoutine.exercises.length;
    const effectiveScore =
      totalCount === 0 ? 100 : Math.round((effectiveWeightSum / totalCount) * 100);

    const swappedRoutine: HevyRoutine = {
      ...selectedRoutine,
      title: `${selectedRoutine.title} (${activeGym.name} Port)`,
      notes: [
        `Ported for ${activeGym.name} (${effectiveScore}% fit, ${chosenSwaps.length} swap${chosenSwaps.length === 1 ? '' : 's'})`,
        selectedRoutine.notes?.trim() ?? '',
      ]
        .filter(Boolean)
        .join(' · '),
      exercises: adaptedExercises,
    };

    const optimization = optimizeRoutineOrderForGym({
      routine: swappedRoutine,
      gym: activeGym,
      templates: snapshot.exerciseTemplates,
      keepCompoundsFirst,
    });

    const createInput: CreateRoutineInput = {
      ...optimization.createInput,
      title: swappedRoutine.title,
      notes: [
        `Ported for ${activeGym.name} (${effectiveScore}% fit, ${chosenSwaps.length} swap${chosenSwaps.length === 1 ? '' : 's'}, ${optimization.optimizedMeters}m walk)`,
        selectedRoutine.notes?.trim() ?? '',
      ]
        .filter(Boolean)
        .join(' · '),
    };

    return {
      effectiveScore,
      directCount,
      swapCount,
      missingCount,
      totalCount,
      chosenSwaps,
      optimization,
      baselineTravel,
      createInput,
    };
  }, [
    activeGym,
    alternativesByIndex,
    baseReport,
    keepCompoundsFirst,
    selectedRoutine,
    snapshot.exerciseTemplates,
    swapOverrides,
  ]);

  // Peak-hour congestion estimate + best quiet windows
  const referenceWorkout = snapshot.workouts[0];
  const congestion = useMemo(
    () =>
      estimateGymCongestion({
        gym: activeGym,
        dayKind,
        hour: selectedHour,
        workout: referenceWorkout,
        templates: snapshot.exerciseTemplates,
      }),
    [activeGym, dayKind, referenceWorkout, selectedHour, snapshot.exerciseTemplates],
  );

  const bestWindows = useMemo(
    () =>
      findBestTrainingWindows({
        gym: activeGym,
        dayKind,
        workout: referenceWorkout,
        templates: snapshot.exerciseTemplates,
        topN: 3,
      }),
    [activeGym, dayKind, referenceWorkout, snapshot.exerciseTemplates],
  );

  useEffect(() => {
    onCongestionChange?.(congestion);
  }, [congestion, onCongestionChange]);

  // Strength Travelogue Footprint from @gym:<slug> tags
  const travelogue = useMemo(
    () => computeTravelogueFootprint(snapshot.workouts, gyms),
    [gyms, snapshot.workouts],
  );

  useEffect(() => {
    onTravelogueChange?.(travelogue);
  }, [onTravelogueChange, travelogue]);

  // Eagerly build compressed zero-backend share URL preview when activeGym changes
  useEffect(() => {
    let cancelled = false;
    async function prepareShareUrl() {
      try {
        const token = await encodeGymSpecToToken(activeGym);
        if (cancelled) return;
        const baseUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}`
            : 'https://hevy-labs.local/gym';
        const url = buildGymShareUrl({ baseUrl, token });
        setSharePreview({ tokenLength: token.length, url });
      } catch {
        if (!cancelled) {
          setSharePreview(null);
        }
      }
    }
    void prepareShareUrl();
    return () => {
      cancelled = true;
    };
  }, [activeGym]);

  const handleCopyShareLink = async () => {
    try {
      const token = await encodeGymSpecToToken(activeGym);
      const baseUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : 'https://hevy-labs.local/gym';
      const url = buildGymShareUrl({ baseUrl, token });
      setSharePreview({ tokenLength: token.length, url });
      const ok = await copy(url);
      if (ok) {
        show({
          title: 'Shareable gym link copied',
          description: `${activeGym.name} encoded in ${token.length} chars (zero-backend URL).`,
          intent: 'success',
        });
      } else {
        show({
          title: 'Clipboard blocked',
          description: 'Copy the URL directly from the share well below.',
          intent: 'warning',
        });
      }
    } catch (err) {
      show({
        title: 'Could not build share link',
        description: err instanceof Error ? err.message : 'GymSpec encoding failed.',
        intent: 'danger',
      });
    }
  };

  const handlePushPortedRoutine = async () => {
    if (!portedPlan || isPushingRoutine) return;
    setIsPushingRoutine(true);
    try {
      const res = await fetch('/api/hevy/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routine: portedPlan.createInput }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        mode?: string;
        persistedToHevy?: boolean;
        simulated?: boolean;
        routine?: HevyRoutine;
        error?: string;
      };

      if (!res.ok || !payload.ok || !payload.routine) {
        throw new Error(payload.error ?? `Request failed (${res.status}).`);
      }

      const isSimulated = Boolean(payload.simulated || !payload.persistedToHevy);
      setLastPushed({
        gymId: activeGym.id,
        title: payload.routine.title,
        mode: payload.mode ?? snapshot.mode,
        simulated: isSimulated,
        swapsApplied: portedPlan.chosenSwaps.length,
        savedMeters: portedPlan.optimization.savedMeters,
      });

      onRoutinePushed?.(payload.routine);

      show({
        title: isSimulated
          ? 'Ported routine simulated (Demo Mode)'
          : 'Ported routine pushed to Hevy',
        description: `${payload.routine.title} · ${portedPlan.chosenSwaps.length} swap${
          portedPlan.chosenSwaps.length === 1 ? '' : 's'
        }, ${portedPlan.optimization.optimizedMeters}m route (${
          portedPlan.optimization.savedMeters
        }m saved).`,
        intent: 'success',
      });
    } catch (err) {
      show({
        title: 'Failed to push ported routine',
        description: err instanceof Error ? err.message : 'Unexpected API error.',
        intent: 'danger',
      });
    } finally {
      setIsPushingRoutine(false);
    }
  };

  const occupancyPct = Math.round(congestion.overallLoad * 100);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Amenity Filter Strip */}
      <Card
        variant="panel"
        accent="primary"
        badge={`${filteredGyms.length} / ${gyms.length} CLUBS`}
        title="Global Club Filter"
        description="Filter international clubs by facility amenities and jump directly to high-fit floorplans."
      >
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Club amenity filters">
            {ATLAS_AMENITY_FILTERS.map((amenity) => {
              const isSelected =
                amenity === 'All'
                  ? !activeAmenity || activeAmenity === 'All'
                  : activeAmenity === amenity;
              return (
                <button
                  key={amenity}
                  type="button"
                  aria-pressed={isSelected}
                  className={quietToggleButtonClass(isSelected)}
                  onClick={() => setAmenity(amenity)}
                >
                  <Filter className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    {amenity} ({amenityCounts[amenity] ?? 0})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge-subtle pt-2 font-mono text-xs">
            <span className="text-content-muted">
              {activeAmenity ? `Showing clubs with ${activeAmenity}` : 'Showing all Atlas clubs'}
            </span>
            {activeAmenity && (
              <InlineAction onClick={() => setAmenity(null)}>reset filter</InlineAction>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {filteredGyms.map((gym) => {
              const isCurrent = gym.id === activeGym.id;
              const fitScore = compatibilityByGymId[gym.id];
              return (
                <button
                  key={gym.id}
                  type="button"
                  onClick={() => onSelectGym(gym.id)}
                  className={`flex items-center justify-between gap-2 border-2 px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                    isCurrent
                      ? 'border-edge-strong bg-accent-primary text-content-inverse font-bold'
                      : 'border-edge-default bg-surface-raised text-content-primary hover:border-edge-strong'
                  }`}
                >
                  <span className="min-w-0 truncate">
                    <span className="block truncate">{gym.name}</span>
                    <span
                      className={`block truncate text-[10px] ${
                        isCurrent ? 'text-content-inverse' : 'text-content-muted'
                      }`}
                    >
                      {gym.location ? `${gym.location.city}, ${gym.location.country}` : 'Custom'} ·{' '}
                      {gym.levels.length}F
                    </span>
                  </span>
                  {fitScore !== undefined && (
                    <Badge accent={isCurrent ? 'quiet' : compatibilityAccent(fitScore)}>
                      {fitScore}%
                    </Badge>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 2. Routine Compatibility & Porting ("Can I Run My Routine Here?") */}
      <Card
        variant="panel"
        accent="secondary"
        badge={usingWorkoutFallback ? 'WORKOUT FALLBACK' : 'ROUTINE PORTING'}
        title="Can I Run My Routine Here?"
        description={`Inspect station matches at ${activeGym.name}, choose biomechanical alternatives for missing gear, and port an optimized multi-floor order straight to Hevy.`}
      >
        {selectedRoutine && baseReport && portedPlan ? (
          <div className="mt-3 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Select
                id="atlas-routine-select"
                label={usingWorkoutFallback ? 'Source Workout (Fallback)' : 'Hevy Routine to Port'}
                value={selectedRoutine.id}
                onValueChange={(value) => {
                  setSelectedRoutineId(value);
                  setLastPushed(null);
                }}
                options={selectableRoutines.map((routine) => ({
                  value: routine.id,
                  label: `${routine.title} (${routine.exercises.length} exercises)`,
                }))}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge accent={compatibilityAccent(portedPlan.effectiveScore)}>
                    {portedPlan.effectiveScore}% EFFECTIVE FIT
                  </Badge>
                  <Badge accent="info">{portedPlan.directCount} DIRECT</Badge>
                  <Badge accent="warning">{portedPlan.swapCount} SWAPPED</Badge>
                  {portedPlan.missingCount > 0 && (
                    <Badge accent="danger">{portedPlan.missingCount} MISSING</Badge>
                  )}
                </div>
                <InlineAction
                  tone="quiet"
                  onClick={() => setKeepCompoundsFirst((v) => !v)}
                >
                  {keepCompoundsFirst ? 'compounds first: on' : 'compounds first: off'}
                </InlineAction>
              </div>

              <Progress
                value={portedPlan.effectiveScore}
                max={100}
                label="Target Gym Compatibility"
                showValue
                accent={compatibilityAccent(portedPlan.effectiveScore)}
              />
            </div>

            {/* Ported Walking Efficiency Strip */}
            <div className="grid grid-cols-3 gap-2 border border-edge-default bg-surface-base p-2.5 font-mono">
              <div className="min-w-0">
                <div className="truncate text-[10px] uppercase tracking-wider text-content-muted">
                  Ported Walk
                </div>
                <div className="mt-0.5 text-base font-bold tabular-nums text-content-primary">
                  {portedPlan.optimization.optimizedMeters}m
                </div>
                <div className="truncate text-[10px] tabular-nums text-content-muted">
                  orig {portedPlan.optimization.originalMeters}m
                </div>
              </div>
              <div className="min-w-0 border-l border-edge-subtle pl-2">
                <div className="truncate text-[10px] uppercase tracking-wider text-content-muted">
                  Saved
                </div>
                <div
                  className={`mt-0.5 text-base font-bold tabular-nums ${
                    portedPlan.optimization.savedMeters > 0
                      ? 'text-intent-success'
                      : 'text-content-primary'
                  }`}
                >
                  {portedPlan.optimization.savedMeters > 0
                    ? `-${portedPlan.optimization.savedMeters}m`
                    : '0m'}
                </div>
                <div className="truncate text-[10px] text-content-muted">
                  {portedPlan.optimization.savedMeters > 0 ? 'clustered' : 'optimal'}
                </div>
              </div>
              <div className="min-w-0 border-l border-edge-subtle pl-2">
                <div className="truncate text-[10px] uppercase tracking-wider text-content-muted">
                  Floor Hops
                </div>
                <div className="mt-0.5 text-base font-bold tabular-nums text-content-primary">
                  {portedPlan.optimization.optimizedFloorTransitions}
                </div>
                <div className="truncate text-[10px] tabular-nums text-content-muted">
                  {portedPlan.optimization.savedFloorTransitions > 0
                    ? `-${portedPlan.optimization.savedFloorTransitions} saved`
                    : `${activeGym.levels.length}F club`}
                </div>
              </div>
            </div>

            {/* Per-Exercise Direct Matches & Selectable Alternatives */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between font-mono text-xs font-bold uppercase text-content-muted">
                <span>Exercise Mapping &amp; Alternatives</span>
                <span>
                  {portedPlan.directCount + portedPlan.swapCount}/{portedPlan.totalCount} COVERED
                </span>
              </div>

              <ul className="flex flex-col gap-2">
                {baseReport.entries.map((entry) => {
                  const candidates = alternativesByIndex.get(entry.index) ?? entry.swaps;
                  const chosenSwap = resolveActiveSwap(entry);
                  const overrideKey = makeOverrideKey(entry.index);
                  const selectValue = chosenSwap
                    ? chosenSwap.template.id
                    : KEEP_ORIGINAL_VALUE;
                  const showSwapPicker =
                    entry.matchKind === 'swap_available' ||
                    entry.matchKind === 'missing' ||
                    (entry.matchKind === 'equipment_fallback' && candidates.length > 0);

                  return (
                    <li
                      key={`${selectedRoutine.id}-${entry.index}-${entry.exerciseTemplateId}`}
                      className="flex flex-col gap-2 border-2 border-edge-default bg-surface-raised p-2.5 font-mono text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-content-primary">{entry.title}</div>
                          {entry.stationLabel && entry.levelCode && !chosenSwap ? (
                            <div className="mt-0.5 text-content-secondary">
                              Matched: {entry.levelCode} · {entry.stationLabel}
                            </div>
                          ) : chosenSwap ? (
                            <div className="mt-0.5 text-accent-primary">
                              Ported → {chosenSwap.template.title} ({chosenSwap.levelCode} ·{' '}
                              {chosenSwap.station.label ??
                                STATION_BY_KIND[chosenSwap.station.kind].name}
                              )
                            </div>
                          ) : (
                            <div className="mt-0.5 text-intent-danger">
                              No direct station at {activeGym.name}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {entry.matchKind === 'exact_binding' ||
                          entry.matchKind === 'keyword' ? (
                            <Badge accent="success">DIRECT</Badge>
                          ) : entry.matchKind === 'equipment_fallback' && !chosenSwap ? (
                            <Badge accent="info">FALLBACK</Badge>
                          ) : chosenSwap ? (
                            <Badge accent="warning">
                              SWAP · {swapSimilarityPct(chosenSwap)}%
                            </Badge>
                          ) : (
                            <SeverityBadge severity="critical">MISSING</SeverityBadge>
                          )}
                        </div>
                      </div>

                      {showSwapPicker && candidates.length > 0 && (
                        <div className="flex flex-col gap-1.5 border-t border-dashed border-edge-subtle pt-2">
                          <Select
                            id={`swap-select-${entry.index}`}
                            label="Biomechanical Alternative"
                            value={selectValue}
                            onValueChange={(val) =>
                              setSwapOverrides((prev) => ({
                                ...prev,
                                [overrideKey]: val,
                              }))
                            }
                            options={[
                              ...candidates.map((cand) => {
                                const stLabel =
                                  cand.station.label ??
                                  STATION_BY_KIND[cand.station.kind].name;
                                return {
                                  value: cand.template.id,
                                  label: `${cand.template.title} · ${swapSimilarityPct(cand)}% match · ${cand.levelCode} ${stLabel}`,
                                };
                              }),
                              {
                                value: KEEP_ORIGINAL_VALUE,
                                label:
                                  entry.matchKind === 'equipment_fallback' &&
                                  entry.stationLabel &&
                                  entry.levelCode
                                    ? `Keep original on ${entry.levelCode} · ${entry.stationLabel}`
                                    : 'Keep original (mark unavailable)',
                              },
                            ]}
                          />
                          {chosenSwap && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-content-muted">
                              <span className="inline-flex items-center gap-1">
                                <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                                <span>{chosenSwap.reason}</span>
                              </span>
                              <span className="font-bold text-content-secondary">
                                {swapSimilarityPct(chosenSwap)}% SIMILARITY
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Port & Push CTA */}
            <div className="flex flex-col gap-2 border-t-2 border-edge-strong pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  pending={isPushingRoutine}
                  onClick={handlePushPortedRoutine}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isPushingRoutine
                      ? 'PORTING TO HEVY…'
                      : 'PORT & PUSH ROUTINE TO HEVY'}
                  </span>
                </Button>
                <span className="font-mono text-[11px] text-content-muted">
                  {snapshot.mode === 'demo'
                    ? 'Demo Mode: simulated push'
                    : 'Live Hevy API write'}
                </span>
              </div>

              {lastPushed && lastPushed.gymId === activeGym.id && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-sunken px-3 py-2 font-mono text-xs">
                  <span className="inline-flex items-center gap-1.5 text-content-primary">
                    <Check className="h-3.5 w-3.5 text-intent-success" aria-hidden="true" />
                    <span className="font-bold">{lastPushed.title}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge accent={lastPushed.simulated ? 'info' : 'success'}>
                      {lastPushed.simulated ? 'DEMO SIMULATED' : 'LIVE HEVY'}
                    </Badge>
                    <Badge accent="quiet">{lastPushed.swapsApplied} SWAPS</Badge>
                    {lastPushed.savedMeters > 0 && (
                      <Badge accent="success">-{lastPushed.savedMeters}M</Badge>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-3 font-mono text-xs text-content-muted">
            No Hevy routines or workouts available yet to test compatibility.
          </p>
        )}
      </Card>

      {/* 3. Peak-Hour Congestion Scrubber ("Waze for Gyms") */}
      <Card
        variant="panel"
        accent={congestionAccent(congestion.congestionLevel)}
        badge="WAZE FOR GYMS"
        title="Peak-Hour Congestion Scrubber"
        description={`Forecast equipment contention at ${activeGym.name} and feed live station crunch heat to the floorplan.`}
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="Day type">
              <button
                type="button"
                aria-pressed={dayKind === 'weekday'}
                className={quietToggleButtonClass(dayKind === 'weekday')}
                onClick={() => setDayKind('weekday')}
              >
                WEEKDAY
              </button>
              <button
                type="button"
                aria-pressed={dayKind === 'weekend'}
                className={quietToggleButtonClass(dayKind === 'weekend')}
                onClick={() => setDayKind('weekend')}
              >
                WEEKEND
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Time presets">
              {CONGESTION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={selectedHour === preset.hour}
                  className={quietToggleButtonClass(selectedHour === preset.hour)}
                  onClick={() => setSelectedHour(preset.hour)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-content-muted">
              <label htmlFor="atlas-congestion-hour" className="font-bold uppercase">
                Time Scrub · {formatHourLabel(selectedHour)}
              </label>
              <SeverityBadge severity={congestionSeverity(congestion.congestionLevel)}>
                {congestion.congestionLevel.toUpperCase()}
              </SeverityBadge>
            </div>
            <input
              id="atlas-congestion-hour"
              type="range"
              min={6}
              max={22}
              step={1}
              value={selectedHour}
              onChange={(e) => setSelectedHour(Number(e.target.value))}
              className="w-full accent-accent-primary"
            />
          </div>

          <Progress
            value={occupancyPct}
            max={100}
            label="Estimated Floor Occupancy"
            showValue
            accent={congestionAccent(congestion.congestionLevel)}
          />

          <div className="grid grid-cols-2 gap-2">
            <div className="border-2 border-edge-default bg-surface-raised p-2">
              <div className="text-content-muted">EXPECTED WAIT</div>
              <div className="mt-0.5 text-base font-bold text-content-primary">
                {congestion.estimatedWaitMinutes} min
              </div>
            </div>
            <div className="border-2 border-edge-default bg-surface-raised p-2">
              <div className="text-content-muted">BEST QUIET WINDOW</div>
              <div className="mt-0.5 text-base font-bold text-intent-success">
                {bestWindows[0]?.windowLabel ?? '06:00–07:00'}
              </div>
            </div>
          </div>

          {congestion.bottleneckStations.length > 0 && (
            <div className="border-t border-edge-subtle pt-2">
              <div className="mb-1.5 font-bold uppercase text-content-muted">
                Predicted Bottleneck Stations
              </div>
              <ul className="flex flex-col gap-1">
                {congestion.bottleneckStations.map((st) => (
                  <li
                    key={st.stationId}
                    className="flex items-center justify-between gap-2 border-b border-dashed border-edge-subtle pb-1"
                  >
                    <span className="truncate text-content-primary">
                      {st.levelCode} · {st.label}
                    </span>
                    <span className="shrink-0 text-content-secondary">
                      {Math.round(st.occupancy * 100)}% ({st.estimatedWaitMinutes}m)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {bestWindows.length > 0 && (
            <div className="border-t border-edge-subtle pt-2">
              <div className="mb-1.5 font-bold uppercase text-content-muted">
                Top Quiet Windows ({dayKind})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bestWindows.map((win) => (
                  <button
                    key={`${win.dayKind}-${win.hour}`}
                    type="button"
                    aria-pressed={selectedHour === win.hour}
                    className={quietToggleButtonClass(selectedHour === win.hour)}
                    onClick={() => setSelectedHour(win.hour)}
                  >
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {win.windowLabel} ({Math.round(win.overallLoad * 100)}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* 4. URL-Shareable .gym.json Link */}
      <Card
        variant="panel"
        weight="quiet"
        accent="info"
        badge="ZERO-BACKEND LINK"
        title="Shareable .gym.json URL"
        description="Deflate-compress this multi-floor gym into a self-contained URL anyone can open immediately."
      >
        <div className="mt-3 flex flex-col gap-2.5 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleCopyShareLink}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Share2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copied ? 'SHARE LINK COPIED' : 'COPY SHARE LINK'}</span>
            </Button>
            {sharePreview && (
              <Badge accent="info">{sharePreview.tokenLength} CHARS COMPRESSED</Badge>
            )}
          </div>

          {sharePreview && (
            <div className="border-2 border-edge-default bg-surface-sunken px-2.5 py-2 text-[11px] text-content-secondary">
              <div className="truncate">{sharePreview.url}</div>
            </div>
          )}
        </div>
      </Card>

      {/* 5. Multi-Gym Travelogue Summary */}
      <Card
        variant="panel"
        accent="tertiary"
        badge={`${travelogue.summaries.length} CITIES / CLUBS`}
        title="Strength Travelogue Footprint"
        description="Gyms detected automatically from @gym:<slug> tags inside your Hevy workout descriptions."
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          {travelogue.summaries.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-content-muted">
                <Badge accent="primary">
                  {travelogue.taggedWorkoutsCount} TAGGED WORKOUTS
                </Badge>
                <Badge accent="secondary">
                  {travelogue.arcs.length} TRAVEL ARC{travelogue.arcs.length === 1 ? '' : 'S'}
                </Badge>
              </div>

              <ul className="flex flex-col gap-2">
                {travelogue.summaries.map((item) => {
                  const isActive = item.gymId === activeGym.id;
                  return (
                    <li
                      key={item.gymId}
                      className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-default bg-surface-raised p-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-bold text-content-primary">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-primary" aria-hidden="true" />
                          <span className="truncate">{item.gymName}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-content-muted">
                          {item.city}, {item.country} · Last: {formatShortDate(item.lastTrainedAt)}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <div className="font-bold text-content-primary">
                          {item.workoutsCount} workout{item.workoutsCount === 1 ? '' : 's'} ·{' '}
                          {item.tonnageKg.toLocaleString('en-US')} kg
                        </div>
                        {isActive ? (
                          <Badge accent="primary">ACTIVE ON ATLAS</Badge>
                        ) : (
                          <InlineAction onClick={() => onSelectGym(item.gymId)}>
                            focus on atlas
                          </InlineAction>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="flex flex-col gap-1.5 border-2 border-edge-subtle bg-surface-sunken p-3 text-content-muted">
              <div className="inline-flex items-center gap-1.5 font-bold text-content-primary">
                <Compass className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                <span>No @gym:&lt;slug&gt; tags detected yet</span>
              </div>
              <p>
                Add tags like <code className="text-content-primary">@gym:foundry-london</code> or{' '}
                <code className="text-content-primary">@gym:koto-tokyo</code> to your Hevy workout
                notes to map city-to-city travel arcs and tonnage per club.
              </p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
