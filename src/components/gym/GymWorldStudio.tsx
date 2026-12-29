'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Badge,
  Button,
  Card,
  NoteBlock,
  StatCard,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  Copy,
  Download,
  Flame,
  Hammer,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { FLOOR_CATALOG, STATION_BY_KIND, STATION_CATALOG } from '@/lib/gym/catalog';
import { projectWorkoutsOntoGym, type HeatmapMetric } from '@/lib/gym/mapper';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { buildWorkoutReplay, sampleReplayAt } from '@/lib/gym/replay';
import {
  GYM_SPEC_VERSION,
  parseGymSpecJson,
  serializeGymSpec,
  type FloorKind,
  type GymSpec,
  type StationKind,
  type StationRotation,
} from '@/lib/gym/schema';
import {
  deleteCustomGym,
  getSavedGymsSnapshot,
  getServerSavedGymsSnapshot,
  saveCustomGym,
  subscribeSavedGyms,
} from '@/lib/gym/storage';
import type { LabSnapshot } from '@/lib/hevy/types';
import { GymAtlasMap } from './GymAtlasMap';
import { IsometricGymCanvas, type BuilderTool } from './IsometricGymCanvas';

export interface GymWorldStudioProps {
  initialSnapshot: LabSnapshot;
}

const ROTATION_LABELS: Record<StationRotation, string> = {
  0: 'S',
  1: 'E',
  2: 'N',
  3: 'W',
};

function formatRelativeTime(iso: string | null, nowMs: number): string {
  if (!iso) return 'Never used';
  const diffSec = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

export function GymWorldStudio({ initialSnapshot }: GymWorldStudioProps) {
  const { show } = useToast();
  const [snapshot, setSnapshot] = useState<LabSnapshot>(initialSnapshot);
  const customGyms = useSyncExternalStore(
    subscribeSavedGyms,
    getSavedGymsSnapshot,
    getServerSavedGymsSnapshot,
  );
  const [activeGym, setActiveGym] = useState<GymSpec>(PRESET_GYMS[0]);
  const [activeTab, setActiveTab] = useState<string>('heatmap');
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetric>('tonnage');
  const [selectedStationId, setSelectedStationId] = useState<string | null>(
    PRESET_GYMS[0].stations[0]?.id ?? null,
  );
  const [livePollEnabled, setLivePollEnabled] = useState<boolean>(false);
  const [lastPollLabel, setLastPollLabel] = useState<string>(initialSnapshot.syncedAt.slice(11, 19));

  // Builder state
  const [builderTool, setBuilderTool] = useState<BuilderTool>({
    kind: 'station',
    stationKind: 'power_rack',
    rotation: 0,
  });
  const [pinPickMode, setPinPickMode] = useState<boolean>(false);

  // Replay state
  const [replayWorkoutId, setReplayWorkoutId] = useState<string>(
    initialSnapshot.workouts[0]?.id ?? '',
  );
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);
  const [replayProgress, setReplayProgress] = useState<number>(0);
  const [replaySpeed, setReplaySpeed] = useState<number>(1);

  // Interchange state
  const [importJson, setImportJson] = useState<string>('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allGyms = useMemo(() => {
    const customIds = new Set(customGyms.map((g) => g.id));
    return [...customGyms, ...PRESET_GYMS.filter((p) => !customIds.has(p.id))];
  }, [customGyms]);

  // Project live or demo Hevy workouts onto the active gym
  const projection = useMemo(
    () =>
      projectWorkoutsOntoGym({
        gym: activeGym,
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
      }),
    [activeGym, snapshot.exerciseTemplates, snapshot.workouts],
  );

  // Unique exercises present in the loaded snapshot (for 1-click station binding)
  const snapshotExercises = useMemo(() => {
    const seen = new Map<string, string>();
    for (const workout of snapshot.workouts) {
      for (const exercise of workout.exercises) {
        if (!seen.has(exercise.exercise_template_id)) {
          seen.set(exercise.exercise_template_id, exercise.title);
        }
      }
    }
    return Array.from(seen.entries())
      .map(([templateId, title]) => ({ templateId, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [snapshot.workouts]);

  // Replay computation
  const selectedReplayWorkout = useMemo(
    () => snapshot.workouts.find((w) => w.id === replayWorkoutId) ?? snapshot.workouts[0] ?? null,
    [replayWorkoutId, snapshot.workouts],
  );

  const replay = useMemo(() => {
    if (!selectedReplayWorkout) return null;
    return buildWorkoutReplay({
      gym: activeGym,
      workout: selectedReplayWorkout,
      templates: snapshot.exerciseTemplates,
    });
  }, [activeGym, selectedReplayWorkout, snapshot.exerciseTemplates]);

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

  // Optional live polling against /api/hevy/snapshot (every 20s)
  useEffect(() => {
    if (!livePollEnabled) return;
    const poll = async () => {
      try {
        const res = await fetch('/api/hevy/snapshot?limit=30', { cache: 'no-store' });
        if (!res.ok) return;
        const fresh = (await res.json()) as LabSnapshot;
        setSnapshot(fresh);
        setLastPollLabel(new Date().toISOString().slice(11, 19));
      } catch {
        // Ignore transient network errors during polling.
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 20_000);
    return () => window.clearInterval(timer);
  }, [livePollEnabled]);

  // Keyboard shortcut: press R in builder mode to rotate station preview
  useEffect(() => {
    if (activeTab !== 'builder') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'r') return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      setBuilderTool((tool) =>
        tool.kind === 'station'
          ? { ...tool, rotation: ((tool.rotation + 1) % 4) as StationRotation }
          : tool,
      );
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab]);

  const avatarState = useMemo(() => {
    if (activeTab !== 'replay' || !replay) return null;
    return sampleReplayAt(replay, replayProgress);
  }, [activeTab, replay, replayProgress]);

  const replayPathTiles = useMemo(() => {
    if (activeTab !== 'replay' || !replay) return [];
    return replay.steps.flatMap((step) => step.pathFromPrevious);
  }, [activeTab, replay]);

  const handleSelectGymById = useCallback(
    (gymId: string) => {
      const found = allGyms.find((g) => g.id === gymId);
      if (!found) return;
      setActiveGym(found);
      setSelectedStationId(found.stations[0]?.id ?? null);
      setReplayProgress(0);
      setReplayPlaying(false);
    },
    [allGyms],
  );

  const handleTileAction = (x: number, y: number) => {
    if (builderTool.kind === 'floor') {
      setActiveGym((prev) => {
        const filtered = prev.floors.filter((f) => !(f.x === x && f.y === y));
        if (builderTool.floorKind !== prev.grid.defaultFloor) {
          filtered.push({ x, y, kind: builderTool.floorKind });
        }
        return { ...prev, floors: filtered, updatedAt: new Date().toISOString() };
      });
      return;
    }

    if (builderTool.kind === 'erase') {
      setActiveGym((prev) => ({
        ...prev,
        stations: prev.stations.filter((s) => !(s.x === x && s.y === y)),
        updatedAt: new Date().toISOString(),
      }));
      return;
    }

    if (builderTool.kind === 'station') {
      const def = STATION_BY_KIND[builderTool.stationKind];
      const newId = `${builderTool.stationKind}-${x}-${y}-${Date.now().toString(36).slice(-4)}`;
      setActiveGym((prev) => {
        const remaining = prev.stations.filter((s) => !(s.x === x && s.y === y));
        return {
          ...prev,
          stations: [
            ...remaining,
            {
              id: newId,
              kind: builderTool.stationKind,
              x,
              y,
              rotation: builderTool.rotation,
              label: def.name,
            },
          ],
          updatedAt: new Date().toISOString(),
        };
      });
      setSelectedStationId(newId);
    }
  };

  const handleBindExerciseToStation = (stationId: string, templateId: string) => {
    if (!templateId) return;
    setActiveGym((prev) => ({
      ...prev,
      stations: prev.stations.map((station) => {
        const existingIds = (station.hevyBinding?.templateIds ?? []).filter((id) => id !== templateId);
        if (station.id === stationId) {
          return {
            ...station,
            hevyBinding: {
              ...station.hevyBinding,
              templateIds: [...existingIds, templateId],
            },
          };
        }
        if (existingIds.length !== (station.hevyBinding?.templateIds?.length ?? 0)) {
          return {
            ...station,
            hevyBinding: {
              ...station.hevyBinding,
              templateIds: existingIds.length > 0 ? existingIds : undefined,
            },
          };
        }
        return station;
      }),
      updatedAt: new Date().toISOString(),
    }));
    show({
      title: 'Station binding updated',
      description: 'Re-projected Hevy workouts onto your floorplan.',
      intent: 'success',
    });
  };

  const handleSaveGym = () => {
    saveCustomGym(activeGym);
    show({
      title: 'Gym saved locally',
      description: `"${activeGym.name}" is now pinned in your local Atlas.`,
      intent: 'success',
    });
  };

  const handleNewBlankGym = () => {
    const now = new Date().toISOString();
    const fresh: GymSpec = {
      schemaVersion: GYM_SPEC_VERSION,
      id: `custom-gym-${Date.now().toString(36)}`,
      name: 'My Custom Gym',
      description: 'Custom Habbo floorplan ready for Hevy station bindings.',
      author: snapshot.user.username ?? snapshot.user.name,
      createdAt: now,
      updatedAt: now,
      location: { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
      grid: { width: 10, height: 8, defaultFloor: 'rubber' },
      floors: [],
      stations: [],
    };
    setActiveGym(fresh);
    setSelectedStationId(null);
    setActiveTab('builder');
  };

  const handleDownloadJson = () => {
    const blob = new Blob([serializeGymSpec(activeGym)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeGym.id}.gym.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializeGymSpec(activeGym));
      show({ title: 'Copied .gym.json to clipboard', intent: 'info' });
    } catch {
      show({ title: 'Clipboard access blocked', intent: 'warning' });
    }
  };

  const handleImportJsonText = (raw: string) => {
    const parsed = parseGymSpecJson(raw);
    if (!parsed.ok) {
      setImportErrors(parsed.errors);
      show({ title: 'Invalid .gym.json file', intent: 'danger' });
      return;
    }
    setImportErrors([]);
    setActiveGym(parsed.gym);
    setSelectedStationId(parsed.gym.stations[0]?.id ?? null);
    saveCustomGym(parsed.gym);
    show({
      title: `Imported "${parsed.gym.name}"`,
      description: `${parsed.gym.stations.length} stations loaded and mapped to Hevy.`,
      intent: 'success',
    });
  };

  const selectedStation =
    activeGym.stations.find((s) => s.id === selectedStationId) ?? null;
  const selectedStats = selectedStation
    ? projection.byStationId[selectedStation.id]
    : undefined;

  const hottestStation = useMemo(() => {
    let bestName = 'None yet';
    let bestTonnage = 0;
    for (const station of activeGym.stations) {
      const stats = projection.byStationId[station.id];
      if (stats && stats.tonnageKg > bestTonnage) {
        bestTonnage = stats.tonnageKg;
        bestName = station.label ?? STATION_BY_KIND[station.kind].name;
      }
    }
    return { name: bestName, tonnage: bestTonnage };
  }, [activeGym.stations, projection.byStationId]);

  const coveragePct =
    projection.totalExerciseEntries > 0
      ? Math.round((projection.matchedExercisesCount / projection.totalExerciseEntries) * 100)
      : 0;

  const referenceNowMs = useMemo(() => Date.parse(snapshot.syncedAt) || 0, [snapshot.syncedAt]);

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Gym World Summary" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Active Gym"
          value={activeGym.name}
          subtitle={
            activeGym.location
              ? `${activeGym.location.city}, ${activeGym.location.country}`
              : `${activeGym.grid.width}×${activeGym.grid.height} floorplan`
          }
          icon={MapPin}
          accent="primary"
        />
        <StatCard
          title="Hevy Coverage"
          value={`${coveragePct}%`}
          subtitle={`${projection.matchedExercisesCount}/${projection.totalExerciseEntries} exercise logs mapped`}
          icon={Flame}
          accent="success"
        />
        <StatCard
          title="Hottest Station"
          value={hottestStation.name}
          subtitle={`${hottestStation.tonnage.toLocaleString('en-US')} kg lifted here`}
          icon={Hammer}
          accent="secondary"
        />
        <StatCard
          title="Sync Pulse"
          value={livePollEnabled ? 'LIVE 20S' : snapshot.mode.toUpperCase()}
          subtitle={`Snapshot @ ${lastPollLabel} UTC`}
          icon={Radio}
          accent={livePollEnabled ? 'info' : 'quiet'}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <IsometricGymCanvas
            gym={activeGym}
            projection={projection}
            heatmapMetric={activeTab === 'replay' ? 'visits' : heatmapMetric}
            selectedStationId={avatarState?.activeStationId ?? selectedStationId}
            onSelectStation={setSelectedStationId}
            builderMode={activeTab === 'builder'}
            builderTool={builderTool}
            onTileAction={handleTileAction}
            avatarState={avatarState}
            highlightPath={replayPathTiles}
            livePulseEnabled={livePollEnabled}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-edge-strong bg-surface-raised px-4 py-3 font-mono text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold uppercase text-content-muted">HEATMAP:</span>
              {(['off', 'visits', 'tonnage', 'sets', 'recency'] as const).map((metric) => (
                <Button
                  key={metric}
                  type="button"
                  size="sm"
                  variant={heatmapMetric === metric ? 'primary' : 'secondary'}
                  onClick={() => setHeatmapMetric(metric)}
                >
                  {metric.toUpperCase()}
                </Button>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              variant={livePollEnabled ? 'primary' : 'inverse'}
              onClick={() => setLivePollEnabled((v) => !v)}
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              <span>{livePollEnabled ? 'LIVE POLL: ON' : 'LIVE POLL: OFF'}</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-4 xl:col-span-4">
          <Tabs value={activeTab} onValueChange={setActiveTab} variant="merged" font="mono">
            <TabsList label="Gym Studio Modes">
              <TabsTab value="heatmap">Inspect</TabsTab>
              <TabsTab value="replay">Replay</TabsTab>
              <TabsTab value="builder">Build</TabsTab>
              <TabsTab value="atlas">Atlas</TabsTab>
            </TabsList>

            <TabsPanel value="heatmap" className="pt-4">
              <div className="flex flex-col gap-4">
                {selectedStation ? (
                  <Card
                    variant="panel"
                    accent="primary"
                    badge={STATION_BY_KIND[selectedStation.kind].shortLabel}
                    title={selectedStation.label ?? STATION_BY_KIND[selectedStation.kind].name}
                    description={`Tile [${selectedStation.x}, ${selectedStation.y}] · Facing ${ROTATION_LABELS[selectedStation.rotation]}`}
                  >
                    <div className="mt-4 flex flex-col gap-3 font-mono text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="border border-edge-default bg-surface-raised p-2">
                          <div className="text-content-muted">VISITS</div>
                          <div className="text-base font-bold text-content-primary">
                            {selectedStats?.visits ?? 0}
                          </div>
                        </div>
                        <div className="border border-edge-default bg-surface-raised p-2">
                          <div className="text-content-muted">TONNAGE</div>
                          <div className="text-base font-bold text-content-primary">
                            {(selectedStats?.tonnageKg ?? 0).toLocaleString('en-US')} kg
                          </div>
                        </div>
                        <div className="border border-edge-default bg-surface-raised p-2">
                          <div className="text-content-muted">WORKING SETS</div>
                          <div className="text-base font-bold text-content-primary">
                            {selectedStats?.workingSets ?? 0}
                          </div>
                        </div>
                        <div className="border border-edge-default bg-surface-raised p-2">
                          <div className="text-content-muted">LAST HIT</div>
                          <div className="text-sm font-bold text-content-primary">
                            {formatRelativeTime(selectedStats?.lastUsedAt ?? null, referenceNowMs)}
                          </div>
                        </div>
                      </div>

                      {selectedStats && selectedStats.topExercises.length > 0 && (
                        <div>
                          <div className="mb-1 font-bold uppercase text-content-muted">
                            Mapped Hevy Exercises
                          </div>
                          <ul className="flex flex-col gap-1">
                            {selectedStats.topExercises.slice(0, 5).map((ex) => (
                              <li
                                key={ex.templateId}
                                className="flex items-center justify-between border-b border-dashed border-edge-subtle pb-1"
                              >
                                <span className="truncate text-content-primary">{ex.title}</span>
                                <span className="text-content-muted">{ex.sets} sets</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {STATION_BY_KIND[selectedStation.kind].isEquipment && (
                        <div className="flex flex-col gap-1.5 border-t border-edge-subtle pt-3">
                          <label
                            htmlFor="bind-exercise-select"
                            className="font-bold uppercase text-content-muted"
                          >
                            Pin a Hevy Exercise Here
                          </label>
                          <select
                            id="bind-exercise-select"
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) {
                                handleBindExerciseToStation(selectedStation.id, e.target.value);
                                e.target.value = '';
                              }
                            }}
                            className="border-2 border-edge-strong bg-surface-base px-2 py-2 font-mono text-xs text-content-primary"
                          >
                            <option value="">Select exercise from Hevy…</option>
                            {snapshotExercises.map((ex) => (
                              <option key={ex.templateId} value={ex.templateId}>
                                {ex.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </Card>
                ) : (
                  <NoteBlock type="note" title="CLICK ANY STATION">
                    Click a rack, bench, cable stack, or mat on the isometric canvas to inspect its
                    Hevy tonnage, recency pulse, and exercise bindings.
                  </NoteBlock>
                )}

                {projection.unmappedExercises.length > 0 && (
                  <Card
                    variant="panel"
                    weight="quiet"
                    accent="warning"
                    badge={`${projection.unmappedExercises.length} UNMAPPED`}
                    title="Exercises Missing Equipment"
                    description="Place matching equipment in Build mode or pin them to any station above."
                  >
                    <ul className="mt-3 flex flex-col gap-1 font-mono text-xs text-content-secondary">
                      {projection.unmappedExercises.slice(0, 6).map((ex) => (
                        <li key={ex.templateId} className="flex justify-between gap-2">
                          <span className="truncate">{ex.title}</span>
                          <span className="text-content-muted">{ex.occurrences}×</span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </div>
            </TabsPanel>

            <TabsPanel value="replay" className="pt-4">
              <Card
                variant="panel"
                accent="info"
                badge="A* FLOORPATH REPLAY"
                title="Session Walk-Through"
                description="Watch your Habbo lifter navigate around equipment in exact workout exercise order."
              >
                <div className="mt-4 flex flex-col gap-4 font-mono text-xs">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="replay-workout" className="font-bold uppercase text-content-muted">
                      Workout Log
                    </label>
                    <select
                      id="replay-workout"
                      value={selectedReplayWorkout?.id ?? ''}
                      onChange={(e) => {
                        setReplayWorkoutId(e.target.value);
                        setReplayProgress(0);
                        setReplayPlaying(false);
                      }}
                      className="border-2 border-edge-strong bg-surface-base px-2 py-2 font-mono text-xs text-content-primary"
                    >
                      {snapshot.workouts.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.start_time.slice(0, 10)} · {w.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        if (replayProgress >= 1) setReplayProgress(0);
                        setReplayPlaying((p) => !p);
                      }}
                    >
                      {replayPlaying ? (
                        <Pause className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{replayPlaying ? 'PAUSE' : 'PLAY'}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setReplaySpeed((s) => (s === 1 ? 2 : 1))}
                    >
                      {replaySpeed}X SPEED
                    </Button>
                    {replay && (
                      <Badge accent="info">~{replay.estimatedMetersWalked}M WALKED</Badge>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="replay-scrubber" className="flex justify-between text-content-muted">
                      <span>TIMELINE</span>
                      <span>{Math.round(replayProgress * 100)}%</span>
                    </label>
                    <input
                      id="replay-scrubber"
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(replayProgress * 100)}
                      onChange={(e) => {
                        setReplayPlaying(false);
                        setReplayProgress(Number(e.target.value) / 100);
                      }}
                      className="w-full"
                    />
                  </div>

                  {replay && replay.steps.length > 0 ? (
                    <ol className="flex flex-col gap-1.5 border-t border-edge-subtle pt-3">
                      {replay.steps.map((step) => {
                        const isCurrent = avatarState?.stepIndex === step.index;
                        return (
                          <li
                            key={`${step.station.id}-${step.index}`}
                            className={`border px-2 py-1.5 ${
                              isCurrent
                                ? 'border-edge-strong bg-accent-primary text-content-inverse font-bold'
                                : 'border-edge-subtle bg-surface-raised text-content-secondary'
                            }`}
                          >
                            {step.index + 1}. {step.summaryText}
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="text-content-muted">
                      No exercises in this workout matched stations in the active gym.
                    </p>
                  )}
                </div>
              </Card>
            </TabsPanel>

            <TabsPanel value="builder" className="pt-4">
              <Card
                variant="panel"
                accent="secondary"
                badge="HABBO ROOM EDITOR"
                title="Floorplan Builder"
                description="Click tiles on the canvas to place equipment, paint floor zones, or erase. Press R to rotate."
              >
                <div className="mt-4 flex flex-col gap-4 font-mono text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={builderTool.kind === 'station' ? 'primary' : 'secondary'}
                      onClick={() =>
                        setBuilderTool({
                          kind: 'station',
                          stationKind:
                            builderTool.kind === 'station' ? builderTool.stationKind : 'power_rack',
                          rotation: builderTool.kind === 'station' ? builderTool.rotation : 0,
                        })
                      }
                    >
                      STATIONS
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={builderTool.kind === 'floor' ? 'primary' : 'secondary'}
                      onClick={() => setBuilderTool({ kind: 'floor', floorKind: 'turf' })}
                    >
                      FLOORS
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={builderTool.kind === 'erase' ? 'tertiary' : 'secondary'}
                      onClick={() => setBuilderTool({ kind: 'erase' })}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ERASE</span>
                    </Button>
                    {builderTool.kind === 'station' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="inverse"
                        onClick={() =>
                          setBuilderTool({
                            ...builderTool,
                            rotation: ((builderTool.rotation + 1) % 4) as StationRotation,
                          })
                        }
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ROT: {ROTATION_LABELS[builderTool.rotation]}</span>
                      </Button>
                    )}
                  </div>

                  {builderTool.kind === 'station' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      {STATION_CATALOG.map((item) => {
                        const active = builderTool.stationKind === item.kind;
                        return (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() =>
                              setBuilderTool({
                                kind: 'station',
                                stationKind: item.kind as StationKind,
                                rotation: builderTool.rotation,
                              })
                            }
                            className={`border-2 px-2 py-1.5 text-left uppercase ${
                              active
                                ? 'border-edge-strong bg-accent-primary text-content-inverse font-bold'
                                : 'border-edge-subtle bg-surface-raised text-content-primary hover:border-edge-strong'
                            }`}
                          >
                            {item.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {builderTool.kind === 'floor' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      {FLOOR_CATALOG.map((floor) => {
                        const active = builderTool.floorKind === floor.kind;
                        return (
                          <button
                            key={floor.kind}
                            type="button"
                            onClick={() =>
                              setBuilderTool({
                                kind: 'floor',
                                floorKind: floor.kind as FloorKind,
                              })
                            }
                            className={`border-2 px-2 py-1.5 text-left uppercase ${
                              active
                                ? 'border-edge-strong bg-accent-primary text-content-inverse font-bold'
                                : 'border-edge-subtle bg-surface-raised text-content-primary hover:border-edge-strong'
                            }`}
                          >
                            {floor.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
                    <label htmlFor="gym-name-input" className="font-bold uppercase text-content-muted">
                      Gym Name
                    </label>
                    <input
                      id="gym-name-input"
                      type="text"
                      value={activeGym.name}
                      onChange={(e) =>
                        setActiveGym((prev) => ({ ...prev, name: e.target.value }))
                      }
                      className="border-2 border-edge-strong bg-surface-base px-2 py-1.5 font-mono text-xs text-content-primary"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-content-muted">
                        <span>WIDTH ({activeGym.grid.width})</span>
                        <input
                          type="range"
                          min={6}
                          max={16}
                          value={activeGym.grid.width}
                          onChange={(e) => {
                            const width = Number(e.target.value);
                            setActiveGym((prev) => ({
                              ...prev,
                              grid: { ...prev.grid, width },
                              stations: prev.stations.filter((s) => s.x < width),
                              floors: prev.floors.filter((f) => f.x < width),
                            }));
                          }}
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-content-muted">
                        <span>HEIGHT ({activeGym.grid.height})</span>
                        <input
                          type="range"
                          min={6}
                          max={16}
                          value={activeGym.grid.height}
                          onChange={(e) => {
                            const height = Number(e.target.value);
                            setActiveGym((prev) => ({
                              ...prev,
                              grid: { ...prev.grid, height },
                              stations: prev.stations.filter((s) => s.y < height),
                              floors: prev.floors.filter((f) => f.y < height),
                            }));
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="primary" size="sm" onClick={handleSaveGym}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>SAVE GYM</span>
                    </Button>
                    <Button type="button" variant="secondary" size="sm" onClick={handleNewBlankGym}>
                      NEW BLANK
                    </Button>
                  </div>
                </div>
              </Card>
            </TabsPanel>

            <TabsPanel value="atlas" className="pt-4">
              <div className="flex flex-col gap-4">
                <Card
                  variant="panel"
                  accent="primary"
                  badge="GYMSPEC V1 · .GYM.JSON"
                  title="Interchange Import / Export"
                  description="Portable JSON format for sharing, remixing, and submitting gyms to the Community Atlas."
                >
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" variant="primary" size="sm" onClick={handleDownloadJson}>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>EXPORT .GYM.JSON</span>
                    </Button>
                    <Button type="button" variant="secondary" size="sm" onClick={handleCopyJson}>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>COPY JSON</span>
                    </Button>
                    <Button
                      type="button"
                      variant="inverse"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>UPLOAD FILE</span>
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.gym.json,application/json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        handleImportJsonText(text);
                        e.target.value = '';
                      }}
                    />
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    <label
                      htmlFor="paste-gym-json"
                      className="font-mono text-xs font-bold uppercase text-content-muted"
                    >
                      Or Paste .gym.json
                    </label>
                    <textarea
                      id="paste-gym-json"
                      rows={4}
                      value={importJson}
                      onChange={(e) => setImportJson(e.target.value)}
                      placeholder='{"schemaVersion": "hevy-gym/v1", ...}'
                      className="w-full border-2 border-edge-strong bg-surface-raised p-2 font-mono text-xs text-content-primary"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleImportJsonText(importJson)}
                    >
                      VALIDATE &amp; IMPORT
                    </Button>
                    {importErrors.length > 0 && (
                      <ul className="list-disc pl-4 font-mono text-xs text-intent-danger">
                        {importErrors.map((err) => (
                          <li key={err}>{err}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>

                <Card
                  variant="panel"
                  weight="quiet"
                  accent="info"
                  badge={`${allGyms.length} GYMS`}
                  title="Directory"
                >
                  <ul className="mt-2 flex flex-col gap-2 font-mono text-xs">
                    {allGyms.map((gym) => {
                      const isActive = gym.id === activeGym.id;
                      const isCustom = customGyms.some((c) => c.id === gym.id);
                      return (
                        <li
                          key={gym.id}
                          className="flex items-center justify-between gap-2 border-b border-dashed border-edge-subtle pb-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectGymById(gym.id)}
                            className={`truncate text-left ${
                              isActive
                                ? 'font-bold text-accent-primary underline underline-offset-4'
                                : 'text-content-primary hover:text-accent-primary'
                            }`}
                          >
                            {gym.name}
                            {gym.location ? ` (${gym.location.city})` : ''}
                          </button>
                          <div className="flex items-center gap-1.5">
                            {isCustom && (
                              <button
                                type="button"
                                aria-label={`Delete ${gym.name}`}
                                onClick={() => deleteCustomGym(gym.id)}
                                className="text-intent-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              </div>
            </TabsPanel>
          </Tabs>
        </div>
      </div>

      <section aria-label="Community Gym Atlas Map" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold uppercase tracking-wider text-content-primary">
              [ Community Gym Atlas ]
            </h2>
            <p className="font-mono text-xs text-content-muted">
              Click any map pin to load its Habbo floorplan and project your Hevy workouts onto it.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={pinPickMode ? 'primary' : 'secondary'}
            onClick={() => setPinPickMode((v) => !v)}
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>{pinPickMode ? 'CLICK MAP TO SET GYM PIN…' : 'RE-PIN ACTIVE GYM ON MAP'}</span>
          </Button>
        </div>

        <GymAtlasMap
          gyms={allGyms}
          activeGymId={activeGym.id}
          onSelectGym={handleSelectGymById}
          pinPickMode={pinPickMode}
          onPickCoordinates={(lat, lng) => {
            setActiveGym((prev) => ({
              ...prev,
              location: {
                city: prev.location?.city ?? 'Custom Pin',
                country: prev.location?.country ?? 'Atlas',
                brand: prev.location?.brand,
                lat,
                lng,
              },
              updatedAt: new Date().toISOString(),
            }));
            setPinPickMode(false);
            show({
              title: 'Gym map pin updated',
              description: `Pinned "${activeGym.name}" to ${lat}, ${lng}. Click Save Gym in Build mode to persist.`,
              intent: 'success',
            });
          }}
        />
      </section>
    </div>
  );
}
