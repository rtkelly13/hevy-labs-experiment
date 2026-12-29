'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  Switch,
  useTheme,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  Activity,
  Box,
  Compass,
  Copy,
  Download,
  Flame,
  Hammer,
  Layers,
  MapPin,
  Pause,
  Play,
  Printer,
  Radio,
  Route,
  Save,
  Trash2,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import type { MicroContributionPrompt } from '@/lib/gym/acquisition';
import {
  GYM_ACCENT_CATALOG,
  LIGHTING_MOOD_CATALOG,
  STATION_BY_KIND,
  SURROUNDING_STYLE_CATALOG,
  WALL_STYLE_CATALOG,
} from '@/lib/gym/catalog';
import {
  estimateGymCongestion,
  type GymCongestionEstimate,
} from '@/lib/gym/compatibility';
import {
  addConnectorToLevel,
  addDoorToLevel,
  addWallToLevel,
  canRedo,
  canUndo,
  createEditorHistory,
  pinExerciseTemplateToStation,
  pushHistory,
  redoHistory,
  undoHistory,
  unpinExerciseTemplateFromStation,
  type EditorHistoryState,
} from '@/lib/gym/editorHistory';
import {
  matchExerciseToStation,
  projectWorkoutsOntoGym,
  type HeatmapMetric,
} from '@/lib/gym/mapper';
import { computeSimsStatus, DEFAULT_LIFTER_APPEARANCE } from '@/lib/gym/motives';
import { findStationStandTile, METERS_PER_TILE } from '@/lib/gym/pathfinding';
import { PRESET_GYMS, UK_REGIONAL_PRESETS } from '@/lib/gym/presets';
import { downloadPrintCardPng } from '@/lib/gym/printExport';
import { buildWorkoutReplay, sampleReplayAt, type AvatarFrameState } from '@/lib/gym/replay';
import {
  DEFAULT_GYM_THEME,
  getAllStations,
  getDefaultLevel,
  getLevelById,
  GYM_SPEC_VERSION,
  parseGymSpecJson,
  serializeGymSpec,
  type GymLevel,
  type GymSpec,
  type StationRotation,
} from '@/lib/gym/schema';
import {
  auditSupersets,
  computeSeriesSpatialSummary,
  computeWorkoutSpatialMetrics,
} from '@/lib/gym/spatialMetrics';
import {
  deleteCustomGym,
  getSavedGymsSnapshot,
  getServerSavedGymsSnapshot,
  saveCustomGym,
  subscribeSavedGyms,
} from '@/lib/gym/storage';
import type {
  HevyRoutine,
  HevyWorkout,
  HevyWorkoutEvent,
  LabSnapshot,
} from '@/lib/hevy/types';
import {
  AtlasIntelligencePanel,
  type TravelogueFootprint,
} from './AtlasIntelligencePanel';
import { DataAcquisitionPanel } from './DataAcquisitionPanel';
import {
  FloorplanEditorPanel,
  type ArchitecturalTool,
} from './FloorplanEditorPanel';
import {
  GymAtlasMap,
  type GymAtlasCongestionSummary,
} from './GymAtlasMap';
import { IsometricGymCanvas, type BuilderTool } from './IsometricGymCanvas';
import {
  ClickPathRoutineBuilderPanel,
  RoutineOptimizerPanel,
  SessionElevationChart,
  StationTelemetryInspector,
} from './SpatialTelemetryPanels';
import { TaxonomyHygienePanel } from './TaxonomyHygienePanel';
import { TopDownGymCanvas } from './TopDownGymCanvas';
import type {
  DesirePathFlowRibbon,
  MuscleTerritoryOverlay,
  StationCongestionOverlay,
  SupersetArc,
  TracingUnderlayConfig,
} from './topdown/renderer';
import type { CongestionBand } from './topdown/topdownPalette';

export type StudioTab = 'plan' | 'replay' | 'build' | 'atlas' | 'taxonomy';
type StudioView = 'plan' | 'cutaway';
type BuildSubTab = 'editor' | 'acquire';

export interface GymWorldInitialParams {
  mode?: StudioTab;
  gymId?: string;
  sharedGym?: GymSpec | null;
  shareError?: string | null;
  workoutId?: string;
  routineId?: string;
  exerciseTemplateId?: string;
}

export interface GymWorldStudioProps {
  initialSnapshot: LabSnapshot;
  initialParams?: GymWorldInitialParams;
}

interface EventsApiResponse {
  ok?: boolean;
  mode?: string;
  simulated?: boolean;
  events?: HevyWorkoutEvent[];
  error?: string;
}

const HEATMAP_METRIC_OPTIONS: ReadonlyArray<{ id: Exclude<HeatmapMetric, 'off'>; label: string }> = [
  { id: 'tonnage', label: 'Tonnage' },
  { id: 'sets', label: 'Sets' },
  { id: 'visits', label: 'Frequency' },
  { id: 'recency', label: 'Recency' },
];

const REPLAY_SPEEDS: readonly number[] = [0.5, 1, 2];

const STUDIO_TABS: ReadonlyArray<{ id: StudioTab; label: string }> = [
  { id: 'plan', label: 'Plan' },
  { id: 'replay', label: 'Replay' },
  { id: 'build', label: 'Build' },
  { id: 'atlas', label: 'Atlas' },
  { id: 'taxonomy', label: 'Hygiene' },
];

function togglePillClass(active: boolean, extra?: string): string {
  return [
    'inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 font-mono text-xs uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    active
      ? 'border-edge-strong bg-accent-primary font-semibold text-content-inverse'
      : 'border-edge-default bg-surface-base text-content-secondary hover:border-edge-strong hover:text-content-primary',
    extra,
  ]
    .filter(Boolean)
    .join(' ');
}

function occupancyToBand(occupancy: number): CongestionBand {
  if (occupancy >= 0.8) return 'peak';
  if (occupancy >= 0.6) return 'busy';
  if (occupancy >= 0.35) return 'moderate';
  return 'quiet';
}

function resolveInitialGym(initialParams?: GymWorldInitialParams): GymSpec {
  if (initialParams?.sharedGym) {
    return initialParams.sharedGym;
  }
  if (initialParams?.gymId) {
    const idLower = initialParams.gymId.toLowerCase();
    const match = PRESET_GYMS.find(
      (g) =>
        g.id.toLowerCase() === idLower ||
        g.id.toLowerCase().replace(/^preset-/, '') === idLower,
    );
    if (match) return match;
  }
  return PRESET_GYMS[0];
}

function resolveInitialStationForExercise(
  gym: GymSpec,
  snapshot: LabSnapshot,
  exerciseTemplateId?: string,
): { levelId: string; stationId: string | null } {
  const defaultLevel = getDefaultLevel(gym);
  if (!exerciseTemplateId) {
    return {
      levelId: defaultLevel.id,
      stationId: defaultLevel.stations[0]?.id ?? null,
    };
  }

  const allEntries = getAllStations(gym);
  const direct = allEntries.find((entry) =>
    entry.station.hevyBinding?.templateIds?.includes(exerciseTemplateId),
  );
  if (direct) {
    return { levelId: direct.level.id, stationId: direct.station.id };
  }

  const templatesById = new Map(snapshot.exerciseTemplates.map((t) => [t.id, t]));
  const template = templatesById.get(exerciseTemplateId);
  const workoutExercise = snapshot.workouts
    .flatMap((w) => w.exercises)
    .find((ex) => ex.exercise_template_id === exerciseTemplateId);

  const syntheticExercise = workoutExercise ?? {
    index: 0,
    title: template?.title ?? exerciseTemplateId,
    exercise_template_id: exerciseTemplateId,
    sets: [],
  };

  const matched = matchExerciseToStation(
    syntheticExercise,
    allEntries.map((entry) => entry.station),
    templatesById,
  );
  if (matched) {
    const entry = allEntries.find((e) => e.station.id === matched.id);
    if (entry) {
      return { levelId: entry.level.id, stationId: entry.station.id };
    }
  }

  return {
    levelId: defaultLevel.id,
    stationId: defaultLevel.stations[0]?.id ?? null,
  };
}

function mergeWorkoutEventsIntoSnapshot(
  prev: LabSnapshot,
  events: readonly HevyWorkoutEvent[],
): { next: LabSnapshot; primaryWorkout: HevyWorkout | null; changed: boolean } {
  let workouts = [...prev.workouts];
  let primaryWorkout: HevyWorkout | null = null;
  let changed = false;

  for (const ev of events) {
    if (ev.type === 'deleted' && ev.id) {
      const beforeLen = workouts.length;
      workouts = workouts.filter((w) => w.id !== ev.id);
      if (workouts.length !== beforeLen) changed = true;
      continue;
    }

    if (ev.type === 'updated' && ev.workout) {
      const incoming = ev.workout;
      const existingIdx = workouts.findIndex((w) => w.id === incoming.id);
      if (existingIdx >= 0) {
        workouts[existingIdx] = incoming;
      } else {
        workouts = [incoming, ...workouts];
      }
      if (!primaryWorkout) primaryWorkout = incoming;
      changed = true;
    }
  }

  if (!changed) {
    return { next: prev, primaryWorkout: null, changed: false };
  }

  workouts.sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
  return {
    next: {
      ...prev,
      syncedAt: new Date().toISOString(),
      workoutCount: Math.max(prev.workoutCount, workouts.length),
      workouts,
    },
    primaryWorkout,
    changed: true,
  };
}

export function GymWorldStudio({ initialSnapshot, initialParams }: GymWorldStudioProps) {
  const { show } = useToast();
  const { level: themeLevel } = useTheme();

  const [snapshot, setSnapshot] = useState<LabSnapshot>(initialSnapshot);
  const customGyms = useSyncExternalStore(
    subscribeSavedGyms,
    getSavedGymsSnapshot,
    getServerSavedGymsSnapshot,
  );

  const sharedGym = initialParams?.sharedGym ?? null;

  const initialBootstrap = useMemo(() => {
    const gym = resolveInitialGym(initialParams);
    const focus = resolveInitialStationForExercise(
      gym,
      initialSnapshot,
      initialParams?.exerciseTemplateId,
    );
    return { gym, focus };
  }, [initialParams, initialSnapshot]);

  // History-tracked GymSpec state
  const [editorHistory, setEditorHistory] = useState<EditorHistoryState<GymSpec>>(() =>
    createEditorHistory(initialBootstrap.gym),
  );
  const activeGym = editorHistory.present;

  // Core studio navigation
  const [activeView, setActiveView] = useState<StudioView>('plan');
  const [activeTab, setActiveTab] = useState<StudioTab>(() => initialParams?.mode ?? 'plan');
  const [buildSubTab, setBuildSubTab] = useState<BuildSubTab>('editor');
  const [activeLevelId, setActiveLevelId] = useState<string>(() => initialBootstrap.focus.levelId);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(
    () => initialBootstrap.focus.stationId,
  );
  const [allFloors, setAllFloors] = useState<boolean>(false);

  // Indoor data-viz overlays
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [heatmapMetric, setHeatmapMetric] = useState<Exclude<HeatmapMetric, 'off'>>('tonnage');
  const [showDesirePaths, setShowDesirePaths] = useState<boolean>(false);
  const [showMuscleMap, setShowMuscleMap] = useState<boolean>(false);
  const [showSupersets, setShowSupersets] = useState<boolean>(false);
  const [showPeakCrunch, setShowPeakCrunch] = useState<boolean>(false);

  // Click-path routine builder state
  const [traceRoutineMode, setTraceRoutineMode] = useState<boolean>(false);
  const [routinePathStationIds, setRoutinePathStationIds] = useState<string[]>([]);

  // Replay & routine selection state
  const [replayWorkoutId, setReplayWorkoutId] = useState<string>(() => {
    if (
      initialParams?.workoutId &&
      initialSnapshot.workouts.some((w) => w.id === initialParams.workoutId)
    ) {
      return initialParams.workoutId;
    }
    return initialSnapshot.workouts[0]?.id ?? '';
  });
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);
  const [replayProgress, setReplayProgress] = useState<number>(0);
  const [replaySpeed, setReplaySpeed] = useState<number>(1);
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(() => {
    if (
      initialParams?.routineId &&
      initialSnapshot.routines.some((r) => r.id === initialParams.routineId)
    ) {
      return initialParams.routineId;
    }
    return initialSnapshot.routines[0]?.id ?? '';
  });

  // Live Post-Workout Pulse & polling
  const [pulsing, setPulsing] = useState<boolean>(false);
  const [livePollEnabled, setLivePollEnabled] = useState<boolean>(false);
  const [exportingPrint, setExportingPrint] = useState<boolean>(false);

  // 3D Cutaway controls
  const [ambientNpcsEnabled, setAmbientNpcsEnabled] = useState<boolean>(true);

  // Floorplan editor & underlay state
  const [architecturalTool, setArchitecturalTool] = useState<ArchitecturalTool>({
    kind: 'inspect',
  });
  const [pendingWallStart, setPendingWallStart] = useState<{
    x: number;
    y: number;
    levelId: string;
  } | null>(null);
  const [underlay, setUnderlay] = useState<TracingUnderlayConfig | null>(null);
  const [calibrationMode, setCalibrationMode] = useState<boolean>(false);
  const [calibrationMeters, setCalibrationMeters] = useState<number>(25);

  // Atlas intelligence state
  const [selectedAmenity, setSelectedAmenity] = useState<string | null>(null);
  const [pinPickMode, setPinPickMode] = useState<boolean>(false);
  const [atlasCompatibilityByGymId, setAtlasCompatibilityByGymId] = useState<
    Record<string, number>
  >({});
  const [atlasTravelogue, setAtlasTravelogue] = useState<TravelogueFootprint | null>(null);
  const [atlasCongestion, setAtlasCongestion] = useState<GymCongestionEstimate | null>(null);

  // GymSpec JSON interchange state
  const [importJson, setImportJson] = useState<string>('');
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const topDownCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastPollIsoRef = useRef<string>(initialSnapshot.syncedAt);

  // Merge shared gym + custom saved gyms + presets (deduped by id)
  const allGyms = useMemo(() => {
    const seen = new Set<string>();
    const list: GymSpec[] = [];
    const pushUnique = (gym: GymSpec) => {
      if (!seen.has(gym.id)) {
        seen.add(gym.id);
        list.push(gym);
      }
    };
    if (sharedGym) pushUnique(sharedGym);
    for (const custom of customGyms) pushUnique(custom);
    for (const preset of PRESET_GYMS) pushUnique(preset);
    for (const ukPreset of UK_REGIONAL_PRESETS) pushUnique(ukPreset);
    return list;
  }, [customGyms, sharedGym]);

  const isActiveGymCustom = useMemo(
    () => customGyms.some((g) => g.id === activeGym.id),
    [activeGym.id, customGyms],
  );

  // Apply mutations through undo/redo history
  const applyGymEdit = useCallback((nextGym: GymSpec) => {
    setEditorHistory((prev) => pushHistory(prev, nextGym));
  }, []);

  const handleUndo = useCallback(() => {
    setEditorHistory((prev) => undoHistory(prev));
    setPendingWallStart(null);
  }, []);

  const handleRedo = useCallback(() => {
    setEditorHistory((prev) => redoHistory(prev));
    setPendingWallStart(null);
  }, []);

  const handleSelectGymById = useCallback(
    (gymId: string) => {
      const found = allGyms.find((g) => g.id === gymId);
      if (!found) return;
      const defaultLvl = getDefaultLevel(found);
      setEditorHistory(createEditorHistory(found));
      setActiveLevelId(defaultLvl.id);
      setSelectedStationId(defaultLvl.stations[0]?.id ?? null);
      setRoutinePathStationIds([]);
      setPendingWallStart(null);
      setReplayProgress(0);
      setReplayPlaying(false);
    },
    [allGyms],
  );

  // Core projections & spatial analytics
  const projection = useMemo(
    () =>
      projectWorkoutsOntoGym({
        gym: activeGym,
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
      }),
    [activeGym, snapshot.exerciseTemplates, snapshot.workouts],
  );

  const simsStatus = useMemo(() => computeSimsStatus(snapshot), [snapshot]);

  const selectedReplayWorkout = useMemo(
    () => snapshot.workouts.find((w) => w.id === replayWorkoutId) ?? snapshot.workouts[0] ?? null,
    [replayWorkoutId, snapshot.workouts],
  );

  const selectedRoutine = useMemo(
    () => snapshot.routines.find((r) => r.id === selectedRoutineId) ?? snapshot.routines[0] ?? null,
    [selectedRoutineId, snapshot.routines],
  );

  const replay = useMemo(() => {
    if (!selectedReplayWorkout) return null;
    return buildWorkoutReplay({
      gym: activeGym,
      workout: selectedReplayWorkout,
      templates: snapshot.exerciseTemplates,
    });
  }, [activeGym, selectedReplayWorkout, snapshot.exerciseTemplates]);

  const selectedWorkoutMetrics = useMemo(() => {
    if (!selectedReplayWorkout) return null;
    return computeWorkoutSpatialMetrics({
      gym: activeGym,
      workout: selectedReplayWorkout,
      templates: snapshot.exerciseTemplates,
    });
  }, [activeGym, selectedReplayWorkout, snapshot.exerciseTemplates]);

  const seriesSpatialSummary = useMemo(() => {
    if (!showDesirePaths) return null;
    return computeSeriesSpatialSummary({
      gym: activeGym,
      workouts: snapshot.workouts,
      templates: snapshot.exerciseTemplates,
    });
  }, [activeGym, showDesirePaths, snapshot.exerciseTemplates, snapshot.workouts]);

  const desirePathRibbons = useMemo<DesirePathFlowRibbon[]>(() => {
    if (!seriesSpatialSummary) return [];
    return seriesSpatialSummary.topTransitions.map((tr) => ({
      fromStationId: tr.fromStationId,
      toStationId: tr.toStationId,
      occurrences: tr.count,
      crossFloor: tr.crossFloor,
    }));
  }, [seriesSpatialSummary]);

  const muscleTerritories = useMemo<MuscleTerritoryOverlay | null>(() => {
    if (!showMuscleMap) return null;
    const templatesById = new Map(snapshot.exerciseTemplates.map((t) => [t.id, t]));
    const result: MuscleTerritoryOverlay = {};

    for (const [stationId, stats] of Object.entries(projection.byStationId)) {
      if (stats.topExercises.length === 0) continue;
      const muscleSetCounts = new Map<string, number>();
      for (const ex of stats.topExercises) {
        const muscle = templatesById.get(ex.templateId)?.primary_muscle_group?.trim();
        if (!muscle) continue;
        muscleSetCounts.set(muscle, (muscleSetCounts.get(muscle) ?? 0) + ex.sets);
      }

      let bestMuscle = '';
      let bestSets = 0;
      for (const [muscle, sets] of muscleSetCounts.entries()) {
        if (sets > bestSets) {
          bestMuscle = muscle;
          bestSets = sets;
        }
      }
      if (bestMuscle && bestSets > 0) {
        result[stationId] = { muscleGroup: bestMuscle, sets: bestSets };
      }
    }

    return result;
  }, [projection.byStationId, showMuscleMap, snapshot.exerciseTemplates]);

  const supersetArcs = useMemo<SupersetArc[]>(() => {
    if (!showSupersets) return [];

    const primaryExercises =
      activeTab === 'replay'
        ? (selectedReplayWorkout?.exercises ?? selectedRoutine?.exercises ?? [])
        : (selectedRoutine?.exercises ?? selectedReplayWorkout?.exercises ?? []);
    const fallbackExercises =
      activeTab === 'replay'
        ? (selectedRoutine?.exercises ?? [])
        : (selectedReplayWorkout?.exercises ?? []);

    const primaryReport = auditSupersets({
      gym: activeGym,
      exercises: primaryExercises,
      templates: snapshot.exerciseTemplates,
    });
    const report =
      primaryReport.pairs.length > 0
        ? primaryReport
        : auditSupersets({
            gym: activeGym,
            exercises: fallbackExercises,
            templates: snapshot.exerciseTemplates,
          });

    return report.pairs.map((pair) => ({
      fromStationId: pair.fromStationId,
      toStationId: pair.toStationId,
      supersetId: pair.supersetId,
      crossFloor: pair.crossFloor,
      walkMeters: pair.estimatedMeters,
    }));
  }, [
    activeGym,
    activeTab,
    selectedReplayWorkout?.exercises,
    selectedRoutine?.exercises,
    showSupersets,
    snapshot.exerciseTemplates,
  ]);

  // Live Peak-Hour Congestion synced with AtlasIntelligencePanel
  const fallbackCongestion = useMemo(
    () =>
      estimateGymCongestion({
        gym: activeGym,
        dayKind: atlasCongestion?.dayKind ?? 'weekday',
        hour: atlasCongestion?.hour ?? 18,
        workout: snapshot.workouts[0],
        templates: snapshot.exerciseTemplates,
      }),
    [
      activeGym,
      atlasCongestion?.dayKind,
      atlasCongestion?.hour,
      snapshot.exerciseTemplates,
      snapshot.workouts,
    ],
  );

  const activeCongestion =
    atlasCongestion && atlasCongestion.gymId === activeGym.id
      ? atlasCongestion
      : fallbackCongestion;

  const stationCongestionOverlay = useMemo<StationCongestionOverlay | null>(() => {
    if (!showPeakCrunch) return null;
    const overlay: StationCongestionOverlay = {};
    for (const [stationId, est] of Object.entries(activeCongestion.byStationId)) {
      overlay[stationId] = {
        occupancyProbability: est.occupancy,
        band: occupancyToBand(est.occupancy),
      };
    }
    return overlay;
  }, [activeCongestion.byStationId, showPeakCrunch]);

  const atlasCongestionByGymId = useMemo<Record<string, GymAtlasCongestionSummary>>(() => {
    if (activeTab !== 'atlas') return {};
    const dayKind = activeCongestion.dayKind;
    const hour = activeCongestion.hour;
    const map: Record<string, GymAtlasCongestionSummary> = {};
    for (const gym of allGyms) {
      const est =
        gym.id === activeCongestion.gymId
          ? activeCongestion
          : estimateGymCongestion({
              gym,
              dayKind,
              hour,
              workout: snapshot.workouts[0],
              templates: snapshot.exerciseTemplates,
            });
      map[gym.id] = {
        overallOccupancy: est.overallLoad,
        band: est.congestionLevel,
      };
    }
    return map;
  }, [activeCongestion, activeTab, allGyms, snapshot.exerciseTemplates, snapshot.workouts]);

  // Snapshot with selectedRoutineId ordered first so AtlasIntelligencePanel pre-selects deep-linked ?routine=
  const atlasSnapshot = useMemo<LabSnapshot>(() => {
    if (!selectedRoutineId || snapshot.routines.length <= 1) return snapshot;
    const idx = snapshot.routines.findIndex((r) => r.id === selectedRoutineId);
    if (idx <= 0) return snapshot;
    const reordered = [
      snapshot.routines[idx],
      ...snapshot.routines.slice(0, idx),
      ...snapshot.routines.slice(idx + 1),
    ];
    return { ...snapshot, routines: reordered };
  }, [selectedRoutineId, snapshot]);

  // Active level & station resolution
  const activeLevel: GymLevel = useMemo(
    () => getLevelById(activeGym, activeLevelId),
    [activeGym, activeLevelId],
  );
  const allStationEntries = useMemo(() => getAllStations(activeGym), [activeGym]);

  const avatarState: AvatarFrameState | null = useMemo(() => {
    if (activeTab === 'build') return null;
    if (activeTab === 'replay' && replay) {
      return sampleReplayAt(replay, replayProgress);
    }
    const preferredStation =
      activeLevel.stations.find((s) => s.id === selectedStationId) ??
      activeLevel.stations[0] ??
      null;
    if (!preferredStation) return null;
    const stand = findStationStandTile(activeLevel, preferredStation);
    return {
      levelId: activeLevel.id,
      x: stand.x,
      y: stand.y,
      mode: 'train',
      activeStationId: preferredStation.id,
      speechBubble: null,
      stepIndex: 0,
      facingLeft: false,
    };
  }, [activeLevel, activeTab, replay, replayProgress, selectedStationId]);

  // Automatically switches floor when replay climbs stairs or elevator
  const effectiveLevelId =
    activeTab === 'replay' && avatarState ? avatarState.levelId : activeLevel.id;

  const replayPathTiles = useMemo(() => {
    if (activeTab !== 'replay' || !replay) return [];
    return replay.steps.flatMap((step) =>
      step.routeFromPrevious.legs
        .filter((leg) => leg.levelId === effectiveLevelId)
        .flatMap((leg) => leg.path),
    );
  }, [activeTab, effectiveLevelId, replay]);

  // Replay animation loop
  useEffect(() => {
    if (!replayPlaying || activeTab !== 'replay') return;
    let frameId = 0;
    let prev = performance.now();

    const step = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      setReplayProgress((current) => {
        const next = current + dt * 0.08 * replaySpeed;
        if (next >= 1) {
          setReplayPlaying(false);
          return 1;
        }
        return next;
      });
      frameId = window.requestAnimationFrame(step);
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [activeTab, replayPlaying, replaySpeed]);

  // Live Post-Workout Pulse handler
  const triggerWorkoutPulse = useCallback(
    async (options: { simulateIfDemo: boolean; quietIfEmpty?: boolean }) => {
      setPulsing(true);
      try {
        const isDemo = snapshot.mode === 'demo';
        const url =
          options.simulateIfDemo && isDemo
            ? '/api/hevy/events?simulate=1'
            : `/api/hevy/events?since=${encodeURIComponent(lastPollIsoRef.current)}`;

        const res = await fetch(url, { cache: 'no-store' });
        const payload = (await res.json()) as EventsApiResponse;
        if (!res.ok || !payload.ok) {
          if (!options.quietIfEmpty) {
            show({
              title: 'Hevy event pulse failed',
              description: payload.error ?? `HTTP ${res.status}`,
              intent: 'warning',
            });
          }
          return;
        }

        const events = payload.events ?? [];
        lastPollIsoRef.current = new Date().toISOString();

        if (events.length === 0) {
          if (!options.quietIfEmpty) {
            show({
              title: 'Up to date with Hevy',
              description: 'No newer workout events since the last check.',
              intent: 'info',
            });
          }
          return;
        }

        setSnapshot((prev) => mergeWorkoutEventsIntoSnapshot(prev, events).next);

        const freshWorkout =
          events.find((e) => e.type === 'updated' && e.workout)?.workout ?? null;
        const hasDeletedEvent = events.some((e) => e.type === 'deleted' && Boolean(e.id));

        if (freshWorkout) {
          setReplayWorkoutId(freshWorkout.id);
          setReplayProgress(0.15);
          setReplayPlaying(true);
          setActiveTab('replay');
          setShowHeatmap(true);
          setHeatmapMetric('recency');
          show({
            title: payload.simulated
              ? 'Simulated post-workout pulse'
              : 'Live workout synced from Hevy',
            description: `${freshWorkout.title} (${freshWorkout.exercises.length} exercises) loaded into Replay & Recency heatmap.`,
            intent: 'success',
          });
        } else if (hasDeletedEvent && !options.quietIfEmpty) {
          show({
            title: 'Hevy workout log updated',
            description: `Applied ${events.length} event${events.length === 1 ? '' : 's'} to the studio.`,
            intent: 'info',
          });
        }
      } catch (err) {
        if (!options.quietIfEmpty) {
          show({
            title: 'Could not reach /api/hevy/events',
            description: err instanceof Error ? err.message : 'Network error.',
            intent: 'danger',
          });
        }
      } finally {
        setPulsing(false);
      }
    },
    [show, snapshot.mode],
  );

  // Periodic live event polling when Live Poll toggle is ON
  useEffect(() => {
    if (!livePollEnabled) return;
    const pollOnce = () => {
      void triggerWorkoutPulse({ simulateIfDemo: false, quietIfEmpty: true });
    };
    const timer = window.setInterval(pollOnce, 20_000);
    return () => window.clearInterval(timer);
  }, [livePollEnabled, triggerWorkoutPulse]);

  // Global keyboard shortcuts: Ctrl+Z / Ctrl+Shift+Z, R rotate, 1-4 floors, Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (key === 'escape') {
        setPendingWallStart(null);
        setCalibrationMode(false);
        return;
      }

      if (key === 'r' && activeTab === 'build' && buildSubTab === 'editor') {
        setArchitecturalTool((tool) =>
          tool.kind === 'station'
            ? { ...tool, rotation: ((tool.rotation + 1) % 4) as StationRotation }
            : tool,
        );
        return;
      }

      if (!event.metaKey && !event.ctrlKey && !event.altKey && ['1', '2', '3', '4'].includes(key)) {
        const floorIndex = Number.parseInt(key, 10) - 1;
        const targetLevel = activeGym.levels[floorIndex];
        if (targetLevel) {
          setActiveLevelId(targetLevel.id);
          setSelectedStationId(targetLevel.stations[0]?.id ?? null);
          setPendingWallStart(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeGym.levels, activeTab, buildSubTab, handleRedo, handleUndo]);

  // 2x Architectural Print Card export
  const handleExportPrintCard = async () => {
    if (exportingPrint) return;
    setExportingPrint(true);
    try {
      const { filename } = await downloadPrintCardPng({
        gym: activeGym,
        levelId: effectiveLevelId,
        workout: selectedReplayWorkout ?? undefined,
        templates: snapshot.exerciseTemplates,
        spatialMetrics: selectedWorkoutMetrics ?? undefined,
        themeMode: themeLevel,
        scale: 2,
        snapshotCanvas:
          activeView === 'plan' ? (topDownCanvasRef.current ?? undefined) : undefined,
      });
      show({
        title: 'Exported 2× Architectural Print Card',
        description: `Downloaded ${filename}`,
        intent: 'success',
      });
    } catch (err) {
      show({
        title: 'Print export failed',
        description: err instanceof Error ? err.message : 'Canvas export error.',
        intent: 'danger',
      });
    } finally {
      setExportingPrint(false);
    }
  };

  // Pin / unpin templates through editorHistory
  const handlePinTemplate = useCallback(
    (stationId: string, templateId: string) => {
      applyGymEdit(pinExerciseTemplateToStation(activeGym, stationId, templateId));
    },
    [activeGym, applyGymEdit],
  );

  const handleUnpinTemplate = useCallback(
    (stationId: string, templateId: string) => {
      applyGymEdit(unpinExerciseTemplateFromStation(activeGym, stationId, templateId));
    },
    [activeGym, applyGymEdit],
  );

  // Routine mutations updating local snapshot immediately
  const handleRoutineCreated = useCallback((routine: HevyRoutine) => {
    setSnapshot((prev) => ({
      ...prev,
      routines: [routine, ...prev.routines.filter((r) => r.id !== routine.id)],
    }));
    setSelectedRoutineId(routine.id);
  }, []);

  const handleRoutineUpdated = useCallback((updatedRoutine: HevyRoutine) => {
    setSnapshot((prev) => ({
      ...prev,
      routines: prev.routines.some((r) => r.id === updatedRoutine.id)
        ? prev.routines.map((r) => (r.id === updatedRoutine.id ? updatedRoutine : r))
        : [updatedRoutine, ...prev.routines],
    }));
    setSelectedRoutineId(updatedRoutine.id);
  }, []);

  // TopDownGymCanvas tile & station interactions
  const handleTopDownTileClick = useCallback(
    (tile: { x: number; y: number; levelId: string }) => {
      if (activeTab !== 'build' || buildSubTab !== 'editor') return;

      // 1. 2-Point Metric Scale Calibration on Tracing Underlay
      if (calibrationMode && underlay?.image) {
        const pt = { x: tile.x + 0.5, y: tile.y + 0.5 };
        const existing = underlay.calibrationPoints ?? [];
        if (existing.length === 0 || existing.length >= 2) {
          setUnderlay({
            ...underlay,
            calibrationPoints: [pt],
            calibrationMeters,
          });
          show({
            title: 'Calibration point 1/2 placed',
            description: `Click the second landmark ${calibrationMeters}m away on the floorplan.`,
            intent: 'info',
          });
          return;
        }

        const p1 = existing[0];
        const distTiles = Math.hypot(pt.x - p1.x, pt.y - p1.y);
        if (distTiles < 0.1) {
          show({
            title: 'Select a distinct second point',
            description: 'Click a landmark separated from point 1 to calibrate metric scale.',
            intent: 'warning',
          });
          return;
        }

        const desiredTiles = calibrationMeters / METERS_PER_TILE;
        const nextScale = Math.max(
          0.5,
          Math.min(2.5, Math.round(underlay.scale * (desiredTiles / distTiles) * 100) / 100),
        );
        setUnderlay({
          ...underlay,
          scale: nextScale,
          calibrationPoints: [p1, pt],
          calibrationMeters,
        });
        setCalibrationMode(false);
        show({
          title: `Underlay calibrated to ${nextScale.toFixed(2)}×`,
          description: `Matched ${calibrationMeters}m reference across ${desiredTiles.toFixed(1)} tiles (${METERS_PER_TILE}m/tile).`,
          intent: 'success',
        });
        return;
      }

      if (architecturalTool.kind === 'inspect') return;

      if (architecturalTool.kind === 'station') {
        const def = STATION_BY_KIND[architecturalTool.stationKind];
        const newId = `${architecturalTool.stationKind}-${tile.x}-${tile.y}-${Date.now().toString(36).slice(-4)}`;
        const nextGym: GymSpec = {
          ...activeGym,
          levels: activeGym.levels.map((lvl) => {
            if (lvl.id !== tile.levelId) return lvl;
            const remaining = lvl.stations.filter((s) => !(s.x === tile.x && s.y === tile.y));
            return {
              ...lvl,
              stations: [
                ...remaining,
                {
                  id: newId,
                  kind: architecturalTool.stationKind,
                  x: tile.x,
                  y: tile.y,
                  rotation: architecturalTool.rotation,
                  variant: architecturalTool.variant,
                  label: def.name,
                },
              ],
            };
          }),
          updatedAt: new Date().toISOString(),
        };
        applyGymEdit(nextGym);
        setSelectedStationId(newId);
        return;
      }

      if (architecturalTool.kind === 'floor') {
        const nextGym: GymSpec = {
          ...activeGym,
          levels: activeGym.levels.map((lvl) => {
            if (lvl.id !== tile.levelId) return lvl;
            const filtered = lvl.floors.filter((f) => !(f.x === tile.x && f.y === tile.y));
            if (architecturalTool.floorKind !== lvl.grid.defaultFloor) {
              filtered.push({ x: tile.x, y: tile.y, kind: architecturalTool.floorKind });
            }
            return { ...lvl, floors: filtered };
          }),
          updatedAt: new Date().toISOString(),
        };
        applyGymEdit(nextGym);
        return;
      }

      if (architecturalTool.kind === 'wall') {
        if (!pendingWallStart || pendingWallStart.levelId !== tile.levelId) {
          setPendingWallStart(tile);
          return;
        }
        const level = getLevelById(activeGym, tile.levelId);
        const x1 = pendingWallStart.x;
        const y1 = pendingWallStart.y;
        const x2 =
          tile.x === x1 && tile.y === y1 ? Math.min(level.grid.width, x1 + 1) : tile.x;
        const y2 = tile.y;
        const nextGym = addWallToLevel(activeGym, tile.levelId, {
          x1,
          y1,
          x2,
          y2,
          kind: architecturalTool.wallKind,
        });
        applyGymEdit(nextGym);
        setPendingWallStart(null);
        return;
      }

      if (architecturalTool.kind === 'door') {
        const nextGym = addDoorToLevel(activeGym, tile.levelId, {
          x: tile.x,
          y: tile.y,
          orientation: architecturalTool.orientation,
          kind: architecturalTool.doorKind,
        });
        applyGymEdit(nextGym);
        return;
      }

      if (architecturalTool.kind === 'connector') {
        if (activeGym.levels.length < 2) {
          show({
            title: 'Add a second floor first',
            description: 'Use Add B1 / L1 / L2 above before placing vertical connectors.',
            intent: 'warning',
          });
          return;
        }
        const currentLvl = getLevelById(activeGym, tile.levelId);
        const targetLvl = [...activeGym.levels]
          .filter((l) => l.id !== currentLvl.id)
          .sort(
            (a, b) =>
              Math.abs(a.elevation - currentLvl.elevation) -
              Math.abs(b.elevation - currentLvl.elevation),
          )[0];
        if (!targetLvl) return;
        const nextGym = addConnectorToLevel(activeGym, tile.levelId, {
          kind: architecturalTool.connectorKind,
          x: tile.x,
          y: tile.y,
          connectsLevels: [targetLvl.id],
          label: architecturalTool.connectorKind === 'elevator' ? 'Lift' : 'Stair',
        });
        applyGymEdit(nextGym);
      }
    },
    [
      activeGym,
      activeTab,
      applyGymEdit,
      architecturalTool,
      buildSubTab,
      calibrationMeters,
      calibrationMode,
      pendingWallStart,
      show,
      underlay,
    ],
  );

  const handleTopDownSelectStation = useCallback(
    (stationId: string | null, levelId?: string) => {
      // Do not clobber newly placed stations or wall drafting while an active CAD tool is armed
      if (
        activeTab === 'build' &&
        buildSubTab === 'editor' &&
        (calibrationMode || architecturalTool.kind !== 'inspect')
      ) {
        return;
      }

      if (levelId && levelId !== activeLevelId) {
        setActiveLevelId(levelId);
      }
      setSelectedStationId(stationId);

      if (activeTab === 'plan' && traceRoutineMode && stationId) {
        setRoutinePathStationIds((prev) => [...prev, stationId]);
      }
    },
    [
      activeLevelId,
      activeTab,
      architecturalTool.kind,
      buildSubTab,
      calibrationMode,
      traceRoutineMode,
    ],
  );

  const cutawayBuilderTool: BuilderTool = useMemo(() => {
    if (architecturalTool.kind === 'station') {
      return {
        kind: 'station',
        stationKind: architecturalTool.stationKind,
        rotation: architecturalTool.rotation,
        variant: architecturalTool.variant,
      };
    }
    if (architecturalTool.kind === 'floor') {
      return { kind: 'floor', floorKind: architecturalTool.floorKind };
    }
    return { kind: 'select' };
  }, [architecturalTool]);

  const handleCutawayTileAction = useCallback(
    (x: number, y: number) => {
      handleTopDownTileClick({ x, y, levelId: effectiveLevelId });
    },
    [effectiveLevelId, handleTopDownTileClick],
  );

  const handleRemoveSelectedStation = useCallback(() => {
    if (!selectedStationId) return;
    const nextGym: GymSpec = {
      ...activeGym,
      levels: activeGym.levels.map((lvl) => ({
        ...lvl,
        stations: lvl.stations.filter((s) => s.id !== selectedStationId),
      })),
      updatedAt: new Date().toISOString(),
    };
    applyGymEdit(nextGym);
    setSelectedStationId(null);
    show({ title: 'Removed station from floorplan', intent: 'info' });
  }, [activeGym, applyGymEdit, selectedStationId, show]);

  const handleSaveCustomGym = () => {
    saveCustomGym(activeGym);
    show({
      title: 'Saved custom gym locally',
      description: `"${activeGym.name}" is pinned in your local Atlas.`,
      intent: 'success',
    });
  };

  const handleDeleteCurrentCustomGym = () => {
    if (!isActiveGymCustom) return;
    const deletedName = activeGym.name;
    deleteCustomGym(activeGym.id);
    const fallback = PRESET_GYMS[0];
    setEditorHistory(createEditorHistory(fallback));
    setActiveLevelId(getDefaultLevel(fallback).id);
    setSelectedStationId(getDefaultLevel(fallback).stations[0]?.id ?? null);
    show({
      title: `Deleted "${deletedName}"`,
      description: `Switched back to ${fallback.name}.`,
      intent: 'info',
    });
  };

  const handleNewBlankGym = () => {
    const now = new Date().toISOString();
    const fresh: GymSpec = {
      schemaVersion: GYM_SPEC_VERSION,
      id: `custom-gym-${Date.now().toString(36)}`,
      name: 'Custom Gym Plan',
      description: 'Blank architectural floorplan ready for stations and Hevy bindings.',
      author: snapshot.user.username ?? snapshot.user.name,
      createdAt: now,
      updatedAt: now,
      theme: { ...DEFAULT_GYM_THEME },
      location: { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
      levels: [
        {
          id: 'gf',
          code: 'GF',
          name: 'Main Floor',
          elevation: 0,
          grid: { width: 12, height: 9, defaultFloor: 'rubber' },
          floors: [],
          stations: [],
        },
      ],
    };
    applyGymEdit(fresh);
    setActiveLevelId('gf');
    setSelectedStationId(null);
    setBuildSubTab('editor');
  };

  const handlePickAtlasCoordinates = useCallback(
    (lat: number, lng: number) => {
      const nextGym: GymSpec = {
        ...activeGym,
        location: {
          city: activeGym.location?.city ?? 'Custom Pin',
          country: activeGym.location?.country ?? 'Atlas',
          brand: activeGym.location?.brand,
          lat,
          lng,
        },
        updatedAt: new Date().toISOString(),
      };
      applyGymEdit(nextGym);
      setPinPickMode(false);
      show({
        title: 'Updated gym map coordinates',
        description: `${activeGym.name} pinned at ${lat}, ${lng}.`,
        intent: 'success',
      });
    },
    [activeGym, applyGymEdit, show],
  );

  const handleApplyMicroContribution = useCallback(
    (contribution: MicroContributionPrompt) => {
      switch (contribution.gateId) {
        case 'hasGeoLocation':
          setActiveTab('atlas');
          setPinPickMode(true);
          break;
        case 'hasExplicitHevyBindings':
          setActiveTab('plan');
          break;
        case 'hasArchitecturalEnvelope':
          setActiveTab('build');
          setBuildSubTab('editor');
          setArchitecturalTool({ kind: 'wall', wallKind: 'solid' });
          break;
        case 'hasEquipmentCoverage':
          setActiveTab('build');
          setBuildSubTab('editor');
          setArchitecturalTool({
            kind: 'station',
            stationKind: 'power_rack',
            rotation: 0,
            variant: 'standard',
          });
          break;
        case 'hasAmenitiesAndContext': {
          const nextAmenities = Array.from(
            new Set([...(activeGym.amenities ?? []), 'Free Weights', 'Cardio Deck']),
          );
          applyGymEdit({
            ...activeGym,
            amenities: nextAmenities,
            updatedAt: new Date().toISOString(),
          });
          break;
        }
      }
      show({
        title: contribution.title,
        description: `${contribution.description} (+${contribution.impactPoints} pts)`,
        intent: 'info',
      });
    },
    [activeGym, applyGymEdit, show],
  );

  const handleDownloadSpecJson = () => {
    const blob = new Blob([serializeGymSpec(activeGym)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeGym.id}.gym.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySpecJson = async () => {
    try {
      await navigator.clipboard.writeText(serializeGymSpec(activeGym));
      show({ title: 'Copied GymSpec 0.1-beta JSON', intent: 'success' });
    } catch {
      show({ title: 'Clipboard access blocked', intent: 'warning' });
    }
  };

  const handleImportSpecJson = (raw: string) => {
    const parsed = parseGymSpecJson(raw);
    if (!parsed.ok) {
      setImportErrors(parsed.errors);
      show({ title: 'Invalid .gym.json payload', intent: 'danger' });
      return;
    }
    const defaultLvl = getDefaultLevel(parsed.gym);
    setImportErrors([]);
    applyGymEdit(parsed.gym);
    setActiveLevelId(defaultLvl.id);
    setSelectedStationId(defaultLvl.stations[0]?.id ?? null);
    saveCustomGym(parsed.gym);
    show({
      title: `Imported "${parsed.gym.name}"`,
      description: `${getAllStations(parsed.gym).length} stations across ${parsed.gym.levels.length}F.`,
      intent: 'success',
    });
  };

  const selectedEntry =
    allStationEntries.find((entry) => entry.station.id === selectedStationId) ?? null;
  const selectedStation = selectedEntry?.station ?? null;
  const selectedStats = selectedStation ? projection.byStationId[selectedStation.id] : undefined;
  const activeTheme = activeGym.theme ?? DEFAULT_GYM_THEME;
  const hasViewportContext = Boolean(
    pendingWallStart ||
      (calibrationMode && underlay?.image) ||
      (traceRoutineMode && activeTab === 'plan') ||
      activeView === 'cutaway',
  );

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % STUDIO_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + STUDIO_TABS.length) % STUDIO_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = STUDIO_TABS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = STUDIO_TABS[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`studio-tab-${nextTab.id}`)?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Unified Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-raised p-2.5 font-mono text-xs">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <label htmlFor="studio-gym-select" className="sr-only">
            Club
          </label>
          <select
            id="studio-gym-select"
            value={activeGym.id}
            onChange={(e) => handleSelectGymById(e.target.value)}
            className="w-full min-w-0 max-w-full border-2 border-edge-strong bg-surface-base px-2.5 py-1 font-mono text-xs font-bold text-content-primary sm:w-auto sm:min-w-[220px]"
          >
            {allGyms.map((gym) => (
              <option key={gym.id} value={gym.id}>
                {gym.name}
                {gym.location ? ` · ${gym.location.city}` : ''}
                {gym.levels.length > 1 ? ` (${gym.levels.length}F)` : ''}
              </option>
            ))}
          </select>

          {activeGym.levels.length > 1 && (
            <div
              role="group"
              aria-label="Floor switcher"
              className="flex flex-wrap items-center gap-1"
            >
              {activeGym.levels.map((lvl) => {
                const isCurrent = lvl.id === effectiveLevelId;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    aria-pressed={isCurrent}
                    className={togglePillClass(isCurrent)}
                    onClick={() => {
                      setReplayPlaying(false);
                      setActiveLevelId(lvl.id);
                      setSelectedStationId(lvl.stations[0]?.id ?? null);
                      setAllFloors(false);
                    }}
                  >
                    {lvl.code} ({lvl.stations.length})
                  </button>
                );
              })}
            </div>
          )}

          <div
            role="group"
            aria-label="Viewport mode"
            className="flex items-center gap-1 border-l border-edge-subtle pl-2"
          >
            <button
              type="button"
              aria-pressed={activeView === 'plan'}
              className={togglePillClass(activeView === 'plan')}
              onClick={() => setActiveView('plan')}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Plan</span>
            </button>
            <button
              type="button"
              aria-pressed={activeView === 'cutaway'}
              className={togglePillClass(activeView === 'cutaway')}
              onClick={() => setActiveView('cutaway')}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              <span>3D</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="primary"
            pending={pulsing}
            onClick={() => void triggerWorkoutPulse({ simulateIfDemo: true })}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pulse</span>
          </Button>
          <button
            type="button"
            aria-pressed={livePollEnabled}
            className={togglePillClass(livePollEnabled)}
            onClick={() => setLivePollEnabled((v) => !v)}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{livePollEnabled ? 'Live: On' : 'Live Poll'}</span>
          </button>
          <button
            type="button"
            disabled={exportingPrint}
            className={togglePillClass(false)}
            onClick={() => void handleExportPrintCard()}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{exportingPrint ? 'Exporting…' : 'Print Card'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Flagship Viewport */}
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4 lg:col-span-7 lg:self-start">
          {hasViewportContext && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-raised px-2.5 py-1.5 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {pendingWallStart && (
                  <div className="flex items-center gap-2 border border-edge-strong bg-surface-sunken px-2 py-0.5 text-accent-primary">
                    <span>
                      WALL START [{pendingWallStart.x}, {pendingWallStart.y}] → CLICK END
                    </span>
                    <InlineAction tone="quiet" onClick={() => setPendingWallStart(null)}>
                      cancel
                    </InlineAction>
                  </div>
                )}
                {calibrationMode && underlay?.image && (
                  <Badge accent="warning">
                    CALIBRATE: CLICK {(underlay.calibrationPoints?.length ?? 0) + 1}/2
                  </Badge>
                )}
                {traceRoutineMode && activeTab === 'plan' && (
                  <Badge accent="primary">TRACING ROUTE ({routinePathStationIds.length})</Badge>
                )}
              </div>
              {activeView === 'cutaway' && (
                <button
                  type="button"
                  aria-pressed={ambientNpcsEnabled}
                  className={togglePillClass(ambientNpcsEnabled)}
                  onClick={() => setAmbientNpcsEnabled((v) => !v)}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{ambientNpcsEnabled ? 'NPCs: On' : 'NPCs: Off'}</span>
                </button>
              )}
            </div>
          )}

          {activeView === 'plan' ? (
            <>
              <TopDownGymCanvas
                ref={topDownCanvasRef}
                gym={activeGym}
                levelId={effectiveLevelId}
                allFloors={allFloors}
                onAllFloorsChange={setAllFloors}
                projection={projection}
                heatmapMetric={heatmapMetric}
                showHeatmap={showHeatmap}
                replay={activeTab === 'replay' ? replay : null}
                replayProgress={activeTab === 'replay' ? replayProgress : undefined}
                selectedStationId={
                  activeTab === 'replay'
                    ? (avatarState?.activeStationId ?? selectedStationId)
                    : selectedStationId
                }
                onSelectStation={handleTopDownSelectStation}
                onSelectLevel={(lvlId) => setActiveLevelId(lvlId)}
                onTileClick={handleTopDownTileClick}
                routinePathStationIds={routinePathStationIds}
                supersetArcs={showSupersets ? supersetArcs : undefined}
                congestion={showPeakCrunch ? stationCongestionOverlay : null}
                flowRibbons={showDesirePaths ? desirePathRibbons : undefined}
                muscleTerritories={showMuscleMap ? muscleTerritories : null}
                showMuscleTerritories={showMuscleMap}
                underlay={underlay}
              />

              {/* Indoor Map Data-Viz Layer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-raised p-2 font-mono text-xs">
                <div role="group" aria-label="Plan data layers" className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={showHeatmap}
                    className={togglePillClass(showHeatmap)}
                    onClick={() => setShowHeatmap((v) => !v)}
                  >
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Heatmap</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={showDesirePaths}
                    className={togglePillClass(showDesirePaths)}
                    onClick={() => setShowDesirePaths((v) => !v)}
                  >
                    <Route className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Desire Paths</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={showMuscleMap}
                    className={togglePillClass(showMuscleMap)}
                    onClick={() => setShowMuscleMap((v) => !v)}
                  >
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Muscle Map</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={showSupersets}
                    className={togglePillClass(showSupersets)}
                    onClick={() => setShowSupersets((v) => !v)}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Supersets</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={showPeakCrunch}
                    className={togglePillClass(showPeakCrunch)}
                    onClick={() => setShowPeakCrunch((v) => !v)}
                  >
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Peak Crunch ({String(activeCongestion.hour).padStart(2, '0')}:00)
                    </span>
                  </button>
                </div>

                {showHeatmap && (
                  <div
                    role="group"
                    aria-label="Heatmap metric"
                    className="flex flex-wrap items-center gap-1 border-l border-edge-subtle pl-2"
                  >
                    {HEATMAP_METRIC_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={heatmapMetric === opt.id}
                        onClick={() => setHeatmapMetric(opt.id)}
                        className={togglePillClass(heatmapMetric === opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <IsometricGymCanvas
              gym={activeGym}
              activeLevelId={effectiveLevelId}
              projection={projection}
              heatmapMetric={
                activeTab === 'replay' ? 'visits' : showHeatmap ? heatmapMetric : 'off'
              }
              selectedStationId={
                activeTab === 'replay'
                  ? (avatarState?.activeStationId ?? selectedStationId)
                  : selectedStationId
              }
              onSelectStation={(stId) => setSelectedStationId(stId)}
              builderMode={activeTab === 'build' && buildSubTab === 'editor'}
              builderTool={cutawayBuilderTool}
              onTileAction={handleCutawayTileAction}
              avatarState={avatarState}
              playerAppearance={DEFAULT_LIFTER_APPEARANCE}
              plumbobMood={simsStatus.plumbobMood}
              ambientNpcsEnabled={ambientNpcsEnabled}
              highlightPath={replayPathTiles}
              livePulseEnabled={livePollEnabled}
            />
          )}
        </div>

        {/* Right 5-Tab Workspace */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <div className="flex flex-col">
            <div
              role="tablist"
              aria-label="Gym Studio Workspaces"
              className="flex flex-wrap gap-1 border-b-2 border-edge-strong pb-2"
            >
              {STUDIO_TABS.map((tab, idx) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`studio-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={`studio-panel-${tab.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={togglePillClass(isSelected, 'flex-1 justify-center py-1.5')}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* 1. Plan */}
            {activeTab === 'plan' && (
              <div
                id="studio-panel-plan"
                role="tabpanel"
                aria-labelledby="studio-tab-plan"
                className="pt-4"
              >
                <div className="flex flex-col gap-4">
                  <StationTelemetryInspector
                    gym={activeGym}
                    station={selectedStation}
                    level={selectedEntry?.level ?? activeLevel}
                    stats={selectedStats}
                    workouts={snapshot.workouts}
                    templates={snapshot.exerciseTemplates}
                    onPinTemplate={handlePinTemplate}
                    onUnpinTemplate={handleUnpinTemplate}
                  />

                  <div className="border-2 border-edge-strong bg-surface-raised px-3 py-2.5">
                    <Switch
                      label="Click stations on plan to trace a routine"
                      helperText="Appends numbered badges 1 → 2 → 3 directly onto the architectural plan."
                      checked={traceRoutineMode}
                      onCheckedChange={setTraceRoutineMode}
                    />
                  </div>

                  <ClickPathRoutineBuilderPanel
                    gym={activeGym}
                    stationPathIds={routinePathStationIds}
                    templates={snapshot.exerciseTemplates}
                    onRemoveStationAt={(idx) =>
                      setRoutinePathStationIds((prev) => prev.filter((_, i) => i !== idx))
                    }
                    onClearPath={() => setRoutinePathStationIds([])}
                    onRoutineCreated={handleRoutineCreated}
                  />
                </div>
              </div>
            )}

            {/* 2. Replay */}
            {activeTab === 'replay' && (
              <div
                id="studio-panel-replay"
                role="tabpanel"
                aria-labelledby="studio-tab-replay"
                className="pt-4"
              >
                <div className="flex flex-col gap-4">
                  <Card
                    variant="panel"
                    accent="info"
                    badge="MULTI-FLOOR A* REPLAY"
                    title="Session Playback"
                    description="Auto-switches floors across stairs and elevators in exact workout sequence."
                  >
                    <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="replay-workout-select"
                          className="font-bold uppercase text-content-muted"
                        >
                          Workout Log
                        </label>
                        <select
                          id="replay-workout-select"
                          value={selectedReplayWorkout?.id ?? ''}
                          onChange={(e) => {
                            setReplayWorkoutId(e.target.value);
                            setReplayProgress(0);
                            setReplayPlaying(false);
                          }}
                          className="w-full min-w-0 max-w-full border-2 border-edge-strong bg-surface-base px-2 py-2 font-mono text-xs text-content-primary"
                        >
                          {snapshot.workouts.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.start_time.slice(0, 10)} · {w.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              if (replayProgress >= 1) setReplayProgress(0);
                              setReplayPlaying((p) => !p);
                            }}
                          >
                            {replayPlaying ? (
                              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{replayPlaying ? 'Pause' : 'Play'}</span>
                          </Button>

                          <div role="group" aria-label="Replay speed" className="flex items-center gap-1">
                            {REPLAY_SPEEDS.map((spd) => (
                              <button
                                key={spd}
                                type="button"
                                aria-pressed={replaySpeed === spd}
                                className={togglePillClass(replaySpeed === spd)}
                                onClick={() => setReplaySpeed(spd)}
                              >
                                {spd}×
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          className={togglePillClass(false)}
                          onClick={() =>
                            setActiveView((v) => (v === 'cutaway' ? 'plan' : 'cutaway'))
                          }
                        >
                          <Box className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {activeView === 'cutaway' ? 'Back to Plan' : 'View in 3D'}
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="replay-timeline-scrubber"
                          className="flex justify-between text-content-muted"
                        >
                          <span>
                            TIMELINE{' '}
                            {avatarState
                              ? `· ${getLevelById(activeGym, avatarState.levelId).code}`
                              : ''}
                          </span>
                          <span>{Math.round(replayProgress * 100)}%</span>
                        </label>
                        <input
                          id="replay-timeline-scrubber"
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(replayProgress * 100)}
                          onChange={(e) => {
                            setReplayPlaying(false);
                            setReplayProgress(Number(e.target.value) / 100);
                          }}
                          className="w-full accent-accent-primary"
                        />
                      </div>
                    </div>
                  </Card>

                  {selectedWorkoutMetrics && (
                    <SessionElevationChart
                      metrics={selectedWorkoutMetrics}
                      gym={activeGym}
                      onSelectStation={(stId, lvlId) => {
                        setReplayPlaying(false);
                        setActiveLevelId(lvlId);
                        setSelectedStationId(stId);
                      }}
                    />
                  )}

                  <RoutineOptimizerPanel
                    gym={activeGym}
                    routines={snapshot.routines}
                    templates={snapshot.exerciseTemplates}
                    selectedRoutineId={selectedRoutine?.id}
                    onSelectRoutine={setSelectedRoutineId}
                    onRoutinePushed={handleRoutineUpdated}
                  />
                </div>
              </div>
            )}

            {/* 3. Build */}
            {activeTab === 'build' && (
              <div
                id="studio-panel-build"
                role="tabpanel"
                aria-labelledby="studio-tab-build"
                className="pt-4"
              >
                <div className="flex flex-col gap-4">
                  <div
                    role="group"
                    aria-label="Build workspace mode"
                    className="grid grid-cols-2 gap-1.5 border-2 border-edge-strong bg-surface-raised p-2"
                  >
                    <button
                      type="button"
                      aria-pressed={buildSubTab === 'editor'}
                      className={togglePillClass(buildSubTab === 'editor', 'justify-center py-1.5')}
                      onClick={() => setBuildSubTab('editor')}
                    >
                      <Hammer className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Floorplan Editor</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={buildSubTab === 'acquire'}
                      className={togglePillClass(buildSubTab === 'acquire', 'justify-center py-1.5')}
                      onClick={() => setBuildSubTab('acquire')}
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Acquire &amp; Import</span>
                    </button>
                  </div>

                  {buildSubTab === 'editor' ? (
                    <>
                      <Card
                        variant="panel"
                        accent="quiet"
                        badge="CLUB STORAGE"
                        title="Club Identity & Persistence"
                      >
                        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
                          <div className="flex flex-col gap-1">
                            <label
                              htmlFor="editor-gym-name"
                              className="font-bold uppercase text-content-muted"
                            >
                              Gym Name
                            </label>
                            <input
                              id="editor-gym-name"
                              type="text"
                              value={activeGym.name}
                              onChange={(e) =>
                                applyGymEdit({
                                  ...activeGym,
                                  name: e.target.value,
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              className="border-2 border-edge-strong bg-surface-base px-2.5 py-1.5 font-mono text-xs text-content-primary"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={handleSaveCustomGym}
                            >
                              <Save className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Save Custom Gym</span>
                            </Button>
                            <button
                              type="button"
                              className={togglePillClass(false)}
                              onClick={handleNewBlankGym}
                            >
                              New Blank
                            </button>
                            {selectedStation && (
                              <button
                                type="button"
                                className={togglePillClass(false)}
                                onClick={handleRemoveSelectedStation}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Remove Station</span>
                              </button>
                            )}
                            {isActiveGymCustom && (
                              <button
                                type="button"
                                className={togglePillClass(false)}
                                onClick={handleDeleteCurrentCustomGym}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Delete Saved</span>
                              </button>
                            )}
                          </div>

                          {activeView === 'cutaway' && (
                            <div className="flex flex-col gap-2.5 border-t border-edge-subtle pt-3">
                              <span className="font-bold uppercase text-content-muted">
                                3D Cutaway Atmosphere
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {WALL_STYLE_CATALOG.map((wall) => (
                                  <button
                                    key={wall.id}
                                    type="button"
                                    aria-pressed={activeTheme.wallStyle === wall.id}
                                    onClick={() =>
                                      applyGymEdit({
                                        ...activeGym,
                                        theme: { ...activeTheme, wallStyle: wall.id },
                                        updatedAt: new Date().toISOString(),
                                      })
                                    }
                                    className={togglePillClass(activeTheme.wallStyle === wall.id)}
                                  >
                                    {wall.name}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {LIGHTING_MOOD_CATALOG.map((mood) => (
                                  <button
                                    key={mood.id}
                                    type="button"
                                    aria-pressed={activeTheme.lighting === mood.id}
                                    onClick={() =>
                                      applyGymEdit({
                                        ...activeGym,
                                        theme: { ...activeTheme, lighting: mood.id },
                                        updatedAt: new Date().toISOString(),
                                      })
                                    }
                                    className={togglePillClass(activeTheme.lighting === mood.id)}
                                  >
                                    {mood.name}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {GYM_ACCENT_CATALOG.map((acc) => (
                                  <button
                                    key={acc.id}
                                    type="button"
                                    aria-pressed={activeTheme.accent === acc.id}
                                    onClick={() =>
                                      applyGymEdit({
                                        ...activeGym,
                                        theme: { ...activeTheme, accent: acc.id },
                                        updatedAt: new Date().toISOString(),
                                      })
                                    }
                                    className={togglePillClass(activeTheme.accent === acc.id)}
                                  >
                                    {acc.name}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {SURROUNDING_STYLE_CATALOG.map((ext) => (
                                  <button
                                    key={ext.id}
                                    type="button"
                                    aria-pressed={
                                      (activeTheme.surroundings ?? 'retail_carpark') === ext.id
                                    }
                                    onClick={() =>
                                      applyGymEdit({
                                        ...activeGym,
                                        theme: { ...activeTheme, surroundings: ext.id },
                                        updatedAt: new Date().toISOString(),
                                      })
                                    }
                                    className={togglePillClass(
                                      (activeTheme.surroundings ?? 'retail_carpark') === ext.id,
                                    )}
                                  >
                                    {ext.name}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </Card>

                      <FloorplanEditorPanel
                        gym={activeGym}
                        activeLevelId={activeLevel.id}
                        onSelectLevel={(lvlId) => {
                          setActiveLevelId(lvlId);
                          setPendingWallStart(null);
                        }}
                        onApplyGym={applyGymEdit}
                        canUndo={canUndo(editorHistory)}
                        canRedo={canRedo(editorHistory)}
                        onUndo={handleUndo}
                        onRedo={handleRedo}
                        tool={architecturalTool}
                        onToolChange={(nextTool) => {
                          setArchitecturalTool(nextTool);
                          setPendingWallStart(null);
                        }}
                        workouts={snapshot.workouts}
                        templates={snapshot.exerciseTemplates}
                        underlay={underlay}
                        onUnderlayChange={setUnderlay}
                        calibrationMode={calibrationMode}
                        onCalibrationModeChange={setCalibrationMode}
                        calibrationReferenceMeters={calibrationMeters}
                        onCalibrationReferenceMetersChange={setCalibrationMeters}
                      />
                    </>
                  ) : (
                    <DataAcquisitionPanel
                      activeGym={activeGym}
                      workouts={snapshot.workouts}
                      templates={snapshot.exerciseTemplates}
                      onImportGym={(imported) => {
                        const defaultLvl = getDefaultLevel(imported);
                        applyGymEdit(imported);
                        setActiveLevelId(defaultLvl.id);
                        setSelectedStationId(defaultLvl.stations[0]?.id ?? null);
                      }}
                      onApplyMicroContribution={handleApplyMicroContribution}
                    />
                  )}
                </div>
              </div>
            )}

            {/* 4. Atlas */}
            {activeTab === 'atlas' && (
              <div
                id="studio-panel-atlas"
                role="tabpanel"
                aria-labelledby="studio-tab-atlas"
                className="pt-4"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                      <span className="font-bold uppercase text-content-muted">
                        Community Gym Atlas Map
                      </span>
                      <button
                        type="button"
                        aria-pressed={pinPickMode}
                        className={togglePillClass(pinPickMode)}
                        onClick={() => setPinPickMode((v) => !v)}
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{pinPickMode ? 'Click Map to Pin' : 'Repin Club'}</span>
                      </button>
                    </div>

                    <GymAtlasMap
                      gyms={allGyms}
                      selectedGymId={activeGym.id}
                      onSelectGym={handleSelectGymById}
                      pinPickMode={pinPickMode}
                      onPickCoordinates={handlePickAtlasCoordinates}
                      compatibilityByGymId={atlasCompatibilityByGymId}
                      travelArcs={atlasTravelogue?.arcs}
                      congestionByGymId={atlasCongestionByGymId}
                      selectedAmenity={selectedAmenity}
                    />
                  </div>

                  <AtlasIntelligencePanel
                    gyms={allGyms}
                    activeGym={activeGym}
                    snapshot={atlasSnapshot}
                    onSelectGym={handleSelectGymById}
                    selectedAmenity={selectedAmenity}
                    onSelectAmenity={setSelectedAmenity}
                    onCongestionChange={(estimate) => {
                      setAtlasCongestion(estimate);
                    }}
                    onRoutinePushed={handleRoutineCreated}
                    onCompatibilityMapChange={setAtlasCompatibilityByGymId}
                    onTravelogueChange={setAtlasTravelogue}
                  />
                </div>
              </div>
            )}

            {/* 5. Hygiene */}
            {activeTab === 'taxonomy' && (
              <div
                id="studio-panel-taxonomy"
                role="tabpanel"
                aria-labelledby="studio-tab-taxonomy"
                className="pt-4"
              >
                <div className="flex flex-col gap-4">
                  <TaxonomyHygienePanel
                    workouts={snapshot.workouts}
                    templates={snapshot.exerciseTemplates}
                    gym={activeGym}
                    allGyms={allGyms}
                    selectedStation={selectedStation}
                    onPinTemplateToStation={(templateId, stationId) =>
                      handlePinTemplate(stationId, templateId)
                    }
                    onSelectStation={(stId, lvlId) => {
                      setActiveLevelId(lvlId);
                      setSelectedStationId(stId);
                    }}
                  />

                  <Card
                    variant="panel"
                    accent="primary"
                    badge={`GYMSPEC ${GYM_SPEC_VERSION.toUpperCase()}`}
                    title=".gym.json Interchange"
                    description="Export, copy, download, or import multi-floor club specs."
                  >
                    <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={handleDownloadSpecJson}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download</span>
                        </Button>
                        <button
                          type="button"
                          className={togglePillClass(false)}
                          onClick={() => void handleCopySpecJson()}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy JSON</span>
                        </button>
                        <button
                          type="button"
                          className={togglePillClass(false)}
                          onClick={() => jsonFileInputRef.current?.click()}
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Upload File</span>
                        </button>
                        <input
                          ref={jsonFileInputRef}
                          type="file"
                          accept=".json,.gym.json,application/json"
                          aria-label="Upload GymSpec JSON file"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const text = await file.text();
                            handleImportSpecJson(text);
                            e.target.value = '';
                          }}
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="gymspec-import-json"
                          className="font-bold uppercase text-content-muted"
                        >
                          Paste .gym.json
                        </label>
                        <textarea
                          id="gymspec-import-json"
                          rows={4}
                          value={importJson}
                          onChange={(e) => setImportJson(e.target.value)}
                          placeholder='{"schemaVersion":"0.1-beta", ...}'
                          className="w-full border-2 border-edge-strong bg-surface-sunken p-2 font-mono text-xs text-content-primary"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={!importJson.trim()}
                            className={togglePillClass(false)}
                            onClick={() => handleImportSpecJson(importJson)}
                          >
                            Validate &amp; Import
                          </button>
                          <span className="text-content-muted">
                            {activeGym.levels.length}F · {allStationEntries.length} stations
                          </span>
                        </div>
                        {importErrors.length > 0 && (
                          <ul className="list-disc pl-4 text-intent-danger">
                            {importErrors.map((err) => (
                              <li key={err}>{err}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </Card>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
