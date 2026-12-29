'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  Input,
  Progress,
  Select,
  SeverityBadge,
  Switch,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  ArrowDownRight,
  ArrowUpRight,
  Footprints,
  Pin,
  Route,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { FLOOR_BY_KIND, STATION_BY_KIND } from '@/lib/gym/catalog';
import type { StationHeatStats } from '@/lib/gym/mapper';
import {
  buildRoutineFromStationPath,
  optimizeRoutineOrderForGym,
} from '@/lib/gym/routineOptimizer';
import type { GymLevel, GymSpec, GymStation, StationRotation } from '@/lib/gym/schema';
import {
  auditSupersets,
  type SupersetRiskLevel,
  type WorkoutSpatialMetrics,
} from '@/lib/gym/spatialMetrics';
import { computeExerciseProgress } from '@/lib/hevy/exercise-stats';
import type {
  HevyExerciseTemplate,
  HevyRoutine,
  HevyWorkout,
} from '@/lib/hevy/types';

const ROTATION_LABELS: Record<StationRotation, string> = {
  0: 'S',
  1: 'E',
  2: 'N',
  3: 'W',
};

interface RoutinePushResponse {
  ok: boolean;
  persistedToHevy?: boolean;
  simulated?: boolean;
  routine?: HevyRoutine;
  error?: string;
}

export interface SessionElevationChartProps {
  metrics: WorkoutSpatialMetrics;
  gym: GymSpec;
  onSelectStation?: (stationId: string, levelId: string) => void;
  className?: string;
}

export function SessionElevationChart({
  metrics,
  gym,
  onSelectStation,
  className,
}: SessionElevationChartProps) {
  const sortedLevels = useMemo(
    () => [...gym.levels].sort((a, b) => a.elevation - b.elevation),
    [gym.levels],
  );

  const elevationByLevelId = useMemo(
    () => new Map(sortedLevels.map((lvl) => [lvl.id, lvl.elevation])),
    [sortedLevels],
  );

  const { minElev, maxElev } = useMemo(() => {
    const elevations = sortedLevels.map((l) => l.elevation);
    const min = elevations.length > 0 ? Math.min(...elevations) : 0;
    const max = elevations.length > 0 ? Math.max(...elevations) : 0;
    return {
      minElev: min,
      maxElev: max === min ? min + 1 : max,
    };
  }, [sortedLevels]);

  const svgWidth = 520;
  const svgHeight = 168;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const yForElevation = useCallback(
    (elev: number): number => {
      if (sortedLevels.length <= 1) {
        return padTop + plotH * 0.5;
      }
      const norm = (elev - minElev) / (maxElev - minElev);
      return padTop + (1 - norm) * plotH;
    },
    [maxElev, minElev, padTop, plotH, sortedLevels.length],
  );

  const stepPoints = useMemo(() => {
    const count = metrics.steps.length;
    return metrics.steps.map((step, i) => {
      const x =
        count <= 1
          ? padLeft + plotW / 2
          : padLeft + (i / (count - 1)) * plotW;
      const elev = elevationByLevelId.get(step.levelId) ?? 0;
      const y = yForElevation(elev);
      return { step, x, y, elev };
    });
  }, [elevationByLevelId, metrics.steps, padLeft, plotW, yForElevation]);

  // Build sharp orthogonal step-profile path (horizontal dwell plateau -> vertical stair step)
  const { linePath, areaPath } = useMemo(() => {
    if (stepPoints.length === 0) return { linePath: '', areaPath: '' };
    const baselineY = padTop + plotH;
    if (stepPoints.length === 1) {
      const pt = stepPoints[0];
      const lp = `M ${padLeft} ${pt.y} L ${padLeft + plotW} ${pt.y}`;
      const ap = `${lp} L ${padLeft + plotW} ${baselineY} L ${padLeft} ${baselineY} Z`;
      return { linePath: lp, areaPath: ap };
    }

    const parts: string[] = [`M ${stepPoints[0].x} ${stepPoints[0].y}`];
    for (let i = 1; i < stepPoints.length; i++) {
      const prev = stepPoints[i - 1];
      const curr = stepPoints[i];
      if (prev.elev !== curr.elev) {
        const midX = (prev.x + curr.x) / 2;
        parts.push(`L ${midX} ${prev.y}`);
        parts.push(`L ${midX} ${curr.y}`);
      }
      parts.push(`L ${curr.x} ${curr.y}`);
    }
    const lp = parts.join(' ');
    const last = stepPoints[stepPoints.length - 1];
    const first = stepPoints[0];
    const ap = `${lp} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;
    return { linePath: lp, areaPath: ap };
  }, [padLeft, padTop, plotH, plotW, stepPoints]);

  return (
    <Card
      variant="panel"
      accent="primary"
      badge="SPATIAL PROFILE"
      title={metrics.workoutTitle}
      description={`${metrics.steps.length} mapped stations across ${sortedLevels.length} level${sortedLevels.length === 1 ? '' : 's'}`}
      className={className}
    >
      <div className="mt-4 flex flex-col gap-4 font-mono text-xs">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">WALKED</div>
            <div className="flex items-center gap-1 text-base font-bold text-content-primary">
              <Footprints className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
              <span>{metrics.totalMeters}m</span>
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">CLIMBED</div>
            <div className="flex items-center gap-1 text-base font-bold text-content-primary">
              <ArrowUpRight className="h-3.5 w-3.5 text-intent-warning" aria-hidden="true" />
              <span>{metrics.floorsClimbed}F</span>
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">DESCENDED</div>
            <div className="flex items-center gap-1 text-base font-bold text-content-primary">
              <ArrowDownRight className="h-3.5 w-3.5 text-intent-info" aria-hidden="true" />
              <span>{metrics.floorsDescended}F</span>
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">LONGEST LEG</div>
            <div className="text-base font-bold text-content-primary">
              {metrics.longestLeg ? `${metrics.longestLeg.meters}m` : '0m'}
            </div>
          </div>
        </div>

        {stepPoints.length > 0 ? (
          <div className="border-2 border-edge-strong bg-surface-sunken p-2">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="block h-auto w-full"
              role="img"
              aria-label={`Floor elevation profile for ${metrics.workoutTitle}: ${metrics.totalMeters} meters walked and ${metrics.floorsClimbed} floors climbed`}
            >
              {sortedLevels.map((lvl) => {
                const y = yForElevation(lvl.elevation);
                return (
                  <g key={lvl.id}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="var(--ds-border-subtle)"
                      strokeWidth={1}
                      strokeDasharray="4 3"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--ds-text-muted)"
                      fontSize={10}
                      fontWeight={700}
                    >
                      {lvl.code}
                    </text>
                  </g>
                );
              })}

              <line
                x1={padLeft}
                y1={padTop}
                x2={padLeft}
                y2={padTop + plotH}
                stroke="var(--ds-border-default)"
                strokeWidth={1.5}
              />
              <line
                x1={padLeft}
                y1={padTop + plotH}
                x2={svgWidth - padRight}
                y2={padTop + plotH}
                stroke="var(--ds-border-default)"
                strokeWidth={1.5}
              />

              <path
                d={areaPath}
                fill="var(--ds-accent-primary)"
                fillOpacity={0.14}
              />
              <path
                d={linePath}
                fill="none"
                stroke="var(--ds-accent-primary)"
                strokeWidth={2.5}
                strokeLinejoin="miter"
              />

              {stepPoints.map(({ step, x, y }, idx) => (
                <g key={`${step.stationId}-${step.index}`}>
                  <rect
                    x={x - 4}
                    y={y - 4}
                    width={8}
                    height={8}
                    fill={
                      step.crossFloorFromPrevious
                        ? 'var(--ds-intent-warning)'
                        : 'var(--ds-surface-base)'
                    }
                    stroke="var(--ds-accent-primary)"
                    strokeWidth={2}
                  >
                    <title>
                      {`${idx + 1}. ${step.exerciseTitle} @ ${step.stationLabel} (${step.levelCode}) · +${step.metersFromPrevious}m`}
                    </title>
                  </rect>
                  <text
                    x={x}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    fill="var(--ds-text-muted)"
                    fontSize={9}
                    fontWeight={700}
                  >
                    {idx + 1}
                  </text>
                </g>
              ))}
            </svg>

            {onSelectStation && (
              <div className="mt-2 flex flex-wrap gap-1 border-t border-edge-subtle pt-2">
                {metrics.steps.map((step, idx) => (
                  <button
                    key={`${step.stationId}-${step.index}`}
                    type="button"
                    onClick={() => onSelectStation(step.stationId, step.levelId)}
                    className="border border-edge-default bg-surface-raised px-1.5 py-0.5 text-left text-content-primary hover:border-edge-strong"
                  >
                    <span className="font-bold text-accent-primary">{idx + 1}.</span>{' '}
                    <span>{step.levelCode}</span>{' '}
                    <span className="text-content-muted">{step.stationLabel}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="border border-edge-default bg-surface-sunken p-3 text-content-muted">
            No exercises in this workout mapped to stations on this floorplan.
          </div>
        )}

        {metrics.zoneDwell.byFloorKind.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase text-content-muted">
                Zone Dwell Breakdown
              </span>
              <span className="text-content-muted">
                {metrics.crossFloorTransitions} stair transition
                {metrics.crossFloorTransitions === 1 ? '' : 's'}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {metrics.zoneDwell.byFloorKind.map((zone) => {
                const pct = Math.round(zone.share * 100);
                const floorName = FLOOR_BY_KIND[zone.floorKind]?.name ?? zone.floorKind;
                return (
                  <div key={zone.floorKind} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-content-primary">{floorName}</span>
                      <span className="text-content-muted">
                        {zone.sets} sets · {zone.tonnageKg.toLocaleString('en-US')} kg · {pct}%
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      max={100}
                      label={`${floorName} dwell share`}
                      hideLabel
                      accent={pct >= 50 ? 'primary' : pct >= 25 ? 'secondary' : 'info'}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

export interface RoutineOptimizerPanelProps {
  gym: GymSpec;
  routines: readonly HevyRoutine[];
  templates: readonly HevyExerciseTemplate[];
  selectedRoutineId?: string;
  onSelectRoutine?: (routineId: string) => void;
  onRoutinePushed?: (updatedRoutine: HevyRoutine) => void;
  className?: string;
}

function renderSupersetRiskBadge(risk: SupersetRiskLevel) {
  if (risk === 'cross_floor_risk') {
    return <SeverityBadge severity="critical">CROSS-FLOOR RISK</SeverityBadge>;
  }
  if (risk === 'moderate') {
    return <SeverityBadge severity="warning">MODERATE</SeverityBadge>;
  }
  return <Badge accent="success">TIGHT</Badge>;
}

export function RoutineOptimizerPanel({
  gym,
  routines,
  templates,
  selectedRoutineId,
  onSelectRoutine,
  onRoutinePushed,
  className,
}: RoutineOptimizerPanelProps) {
  const { show } = useToast();
  const [internalRoutineId, setInternalRoutineId] = useState<string>(
    routines[0]?.id ?? '',
  );
  const [keepCompoundsFirst, setKeepCompoundsFirst] = useState<boolean>(true);
  const [pushing, setPushing] = useState<boolean>(false);

  const effectiveRoutineId = selectedRoutineId ?? internalRoutineId;
  const activeRoutine = useMemo(
    () => routines.find((r) => r.id === effectiveRoutineId) ?? routines[0] ?? null,
    [effectiveRoutineId, routines],
  );

  const routineOptions = useMemo(
    () =>
      routines.map((r) => ({
        value: r.id,
        label: `${r.title} (${r.exercises.length} exercises)`,
      })),
    [routines],
  );

  const optimization = useMemo(() => {
    if (!activeRoutine) return null;
    return optimizeRoutineOrderForGym({
      routine: activeRoutine,
      gym,
      templates,
      keepCompoundsFirst,
    });
  }, [activeRoutine, gym, keepCompoundsFirst, templates]);

  const supersetReport = useMemo(() => {
    if (!activeRoutine) return null;
    return auditSupersets({
      gym,
      exercises: activeRoutine.exercises,
      templates,
    });
  }, [activeRoutine, gym, templates]);

  const handleRoutineSelect = (value: string) => {
    if (selectedRoutineId === undefined) {
      setInternalRoutineId(value);
    }
    onSelectRoutine?.(value);
  };

  const handlePushOptimized = async () => {
    if (!activeRoutine || !optimization) return;
    setPushing(true);
    try {
      const response = await fetch(
        `/api/hevy/routines/${encodeURIComponent(activeRoutine.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ routine: optimization.createInput }),
        },
      );
      const data = (await response.json()) as RoutinePushResponse;
      if (!response.ok || !data.ok || !data.routine) {
        show({
          title: 'Failed to update Hevy routine',
          description: data.error ?? `Server returned HTTP ${response.status}.`,
          intent: 'danger',
        });
        return;
      }

      onRoutinePushed?.(data.routine);
      show({
        title: data.persistedToHevy
          ? 'Pushed optimized order to Hevy'
          : 'Routine updated in Demo Mode',
        description:
          optimization.savedMeters > 0 || optimization.savedFloorTransitions > 0
            ? `"${activeRoutine.title}" now saves ${optimization.savedMeters}m and ${optimization.savedFloorTransitions} stair climb${optimization.savedFloorTransitions === 1 ? '' : 's'}.`
            : `"${activeRoutine.title}" synced cleanly with ${gym.name}.`,
        intent: data.persistedToHevy ? 'success' : 'info',
      });
    } catch (err) {
      show({
        title: 'Network error pushing routine',
        description: err instanceof Error ? err.message : 'Unable to reach /api/hevy/routines.',
        intent: 'danger',
      });
    } finally {
      setPushing(false);
    }
  };

  return (
    <Card
      variant="panel"
      accent="secondary"
      badge="TWO-WAY HEVY SYNC"
      title="Routine Floorplan Optimizer"
      description="Minimize walking distance and stair climbs across levels, then push straight back to Hevy."
      className={className}
    >
      <div className="mt-4 flex flex-col gap-4 font-mono text-xs">
        {routines.length === 0 ? (
          <div className="border border-edge-default bg-surface-sunken p-3 text-content-muted">
            No Hevy routines found in this snapshot.
          </div>
        ) : (
          <>
            <Select
              label="Target Hevy Routine"
              options={routineOptions}
              value={activeRoutine?.id ?? ''}
              onValueChange={handleRoutineSelect}
            />

            <Switch
              label="Keep compound lifts first"
              helperText="Preserve heavy barbell squats, bench, and deadlifts ahead of accessories."
              checked={keepCompoundsFirst}
              onCheckedChange={setKeepCompoundsFirst}
            />

            {optimization && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-edge-strong bg-surface-raised p-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-content-muted">FLOORPLAN SAVINGS</span>
                    <span className="text-sm font-bold text-content-primary">
                      {optimization.savedMeters > 0 || optimization.savedFloorTransitions > 0
                        ? `Saves ${optimization.savedMeters}m · ${optimization.savedFloorTransitions} stair climb${optimization.savedFloorTransitions === 1 ? '' : 's'}`
                        : 'Current order is already optimal'}
                    </span>
                  </div>
                  <Badge
                    accent={
                      optimization.savedMeters > 0 || optimization.savedFloorTransitions > 0
                        ? 'success'
                        : 'quiet'
                    }
                  >
                    {optimization.savedMeters > 0 ? `-${optimization.savedMeters}M` : 'OPTIMAL'}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="border border-edge-default bg-surface-sunken p-2.5">
                    <div className="font-bold uppercase text-content-muted">ORIGINAL</div>
                    <div className="mt-1 text-base font-bold text-content-primary">
                      {optimization.originalMeters}m
                    </div>
                    <div className="text-content-muted">
                      {optimization.originalFloorTransitions} floor transition
                      {optimization.originalFloorTransitions === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div className="border-2 border-edge-strong bg-surface-raised p-2.5">
                    <div className="font-bold uppercase text-accent-primary">OPTIMIZED</div>
                    <div className="mt-1 text-base font-bold text-content-primary">
                      {optimization.optimizedMeters}m
                    </div>
                    <div className="text-content-muted">
                      {optimization.optimizedFloorTransitions} floor transition
                      {optimization.optimizedFloorTransitions === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 border-t border-edge-subtle pt-3">
                  <div className="font-bold uppercase text-content-muted">
                    Optimized Exercise Sequence
                  </div>
                  <ol className="flex flex-col gap-1">
                    {optimization.optimizedExercises.map((ex, idx) => (
                      <li
                        key={`${ex.exercise_template_id}-${idx}`}
                        className="flex items-center justify-between gap-2 border border-edge-subtle bg-surface-raised px-2 py-1"
                      >
                        <span className="truncate text-content-primary">
                          <span className="font-bold text-accent-primary">{idx + 1}.</span>{' '}
                          {ex.title}
                        </span>
                        {typeof ex.superset_id === 'number' && (
                          <Badge accent="info">SS #{ex.superset_id}</Badge>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>

                {supersetReport && (
                  <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-content-muted">
                        Superset Risk Audit
                      </span>
                      <span className="text-content-muted">
                        {supersetReport.pairs.length} pair
                        {supersetReport.pairs.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {supersetReport.pairs.length === 0 ? (
                      <div className="border border-edge-subtle bg-surface-sunken px-2.5 py-2 text-content-muted">
                        No supersets configured in this routine.
                      </div>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {supersetReport.pairs.map((pair, idx) => (
                          <li
                            key={`${pair.supersetId}-${pair.fromStationId}-${pair.toStationId}-${idx}`}
                            className="flex flex-col gap-1.5 border border-edge-default bg-surface-raised p-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              {renderSupersetRiskBadge(pair.risk)}
                              <span className="font-bold text-content-primary">
                                {pair.estimatedMeters}m · {pair.fromLevelCode}
                                {pair.crossFloor ? ` → ${pair.toLevelCode}` : ''}
                              </span>
                            </div>
                            <div className="text-content-primary">
                              {pair.fromExerciseTitle} ↔ {pair.toExerciseTitle}
                            </div>
                            <div className="text-content-muted">{pair.recommendation}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <Button
                  type="button"
                  variant="primary"
                  pending={pushing}
                  pendingLabel="Pushing optimized order to Hevy"
                  onClick={() => void handlePushOptimized()}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Push Optimized Order to Hevy</span>
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

export interface ClickPathRoutineBuilderPanelProps {
  gym: GymSpec;
  stationPathIds: readonly string[];
  templates: readonly HevyExerciseTemplate[];
  onRemoveStationAt: (index: number) => void;
  onClearPath: () => void;
  onRoutineCreated?: (routine: HevyRoutine) => void;
  className?: string;
}

export function ClickPathRoutineBuilderPanel({
  gym,
  stationPathIds,
  templates,
  onRemoveStationAt,
  onClearPath,
  onRoutineCreated,
  className,
}: ClickPathRoutineBuilderPanelProps) {
  const { show } = useToast();
  const [routineTitle, setRoutineTitle] = useState<string>(`${gym.name} Floorplan Circuit`);
  const [autoSuperset, setAutoSuperset] = useState<boolean>(true);
  const [pushing, setPushing] = useState<boolean>(false);

  const pathResult = useMemo(
    () =>
      buildRoutineFromStationPath({
        title: routineTitle,
        stationIds: stationPathIds,
        gym,
        templates,
        autoSupersetMaxMeters: autoSuperset ? 4 : -1,
      }),
    [autoSuperset, gym, routineTitle, stationPathIds, templates],
  );

  const stepSourceIndices = useMemo(() => {
    const indices: number[] = [];
    let cursor = 0;
    for (const step of pathResult.steps) {
      const found = stationPathIds.indexOf(step.stationId, cursor);
      if (found >= 0) {
        indices.push(found);
        cursor = found + 1;
      } else {
        indices.push(step.index);
      }
    }
    return indices;
  }, [pathResult.steps, stationPathIds]);

  const handlePushRoute = async () => {
    if (pathResult.createInput.exercises.length === 0) return;
    setPushing(true);
    try {
      const response = await fetch('/api/hevy/routines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routine: pathResult.createInput }),
      });
      const data = (await response.json()) as RoutinePushResponse;
      if (!response.ok || !data.ok || !data.routine) {
        show({
          title: 'Failed to create Hevy routine',
          description: data.error ?? `Server returned HTTP ${response.status}.`,
          intent: 'danger',
        });
        return;
      }

      onRoutineCreated?.(data.routine);
      show({
        title: data.persistedToHevy
          ? 'Created Hevy routine from floorplan'
          : 'Routine created in Demo Mode',
        description: `"${data.routine.title}" (${pathResult.steps.length} stations · ${pathResult.totalMeters}m).`,
        intent: data.persistedToHevy ? 'success' : 'info',
      });
    } catch (err) {
      show({
        title: 'Network error creating routine',
        description: err instanceof Error ? err.message : 'Unable to reach /api/hevy/routines.',
        intent: 'danger',
      });
    } finally {
      setPushing(false);
    }
  };

  return (
    <Card
      variant="panel"
      accent="primary"
      badge="CLICK-TO-ROUTE"
      title="Floorplan Routine Builder"
      description="Click equipment stations on the plan in sequence to compose a low-friction Hevy routine."
      className={className}
    >
      <div className="mt-4 flex flex-col gap-4 font-mono text-xs">
        <Input
          label="Routine Title"
          value={routineTitle}
          onChange={(e) => setRoutineTitle(e.target.value)}
          placeholder="Push Day Floorplan Loop"
        />

        <Switch
          label="Auto-superset adjacent stations (≤ 4m)"
          helperText="Automatically pairs back-to-back stations on the same floor within 4 meters."
          checked={autoSuperset}
          onCheckedChange={setAutoSuperset}
        />

        <div className="grid grid-cols-3 gap-2">
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">WALKING</div>
            <div className="text-base font-bold text-content-primary">
              {pathResult.totalMeters}m
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">FLOORS</div>
            <div className="text-base font-bold text-content-primary">
              {pathResult.floorTransitions} trips
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">SUPERSETS</div>
            <div className="text-base font-bold text-content-primary">
              {pathResult.supersetCount}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase text-content-muted">
              Station Path ({pathResult.steps.length})
            </span>
            {stationPathIds.length > 0 && (
              <InlineAction tone="quiet" onClick={onClearPath}>
                clear path
              </InlineAction>
            )}
          </div>

          {pathResult.steps.length === 0 ? (
            <div className="border border-edge-default bg-surface-sunken p-3 text-content-muted">
              Click equipment stations on the floorplan to add step 1 → 2 → 3.
            </div>
          ) : (
            <ol className="flex flex-col gap-1.5">
              {pathResult.steps.map((step, idx) => (
                <li
                  key={`${step.stationId}-${idx}`}
                  className="flex items-center justify-between gap-2 border border-edge-default bg-surface-raised px-2.5 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge accent="primary">{idx + 1}</Badge>
                      <Badge accent="quiet">{step.levelCode}</Badge>
                      <span className="truncate font-bold text-content-primary">
                        {step.stationLabel}
                      </span>
                      {step.supersetId !== null && (
                        <Badge accent="info">SS #{step.supersetId}</Badge>
                      )}
                    </div>
                    <div className="mt-1 truncate text-content-muted">
                      {step.templateTitle} · +{step.metersFromPrevious}m
                      {step.crossFloorFromPrevious ? ' · stairs' : ''}
                    </div>
                  </div>
                  <InlineAction
                    tone="quiet"
                    onClick={() => onRemoveStationAt(stepSourceIndices[idx] ?? idx)}
                  >
                    remove
                  </InlineAction>
                </li>
              ))}
            </ol>
          )}

          {(pathResult.skippedStationIds.length > 0 ||
            pathResult.unmatchedStationIds.length > 0) && (
            <div className="border border-edge-subtle bg-surface-sunken px-2.5 py-2 text-content-muted">
              {pathResult.skippedStationIds.length > 0 && (
                <div>
                  Skipped {pathResult.skippedStationIds.length} non-equipment decor tile
                  {pathResult.skippedStationIds.length === 1 ? '' : 's'}.
                </div>
              )}
              {pathResult.unmatchedStationIds.length > 0 && (
                <div>
                  {pathResult.unmatchedStationIds.length} station
                  {pathResult.unmatchedStationIds.length === 1 ? '' : 's'} had no matching Hevy
                  exercise template.
                </div>
              )}
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="primary"
          disabled={pathResult.createInput.exercises.length === 0}
          pending={pushing}
          pendingLabel="Creating Hevy routine"
          onClick={() => void handlePushRoute()}
        >
          <Route className="h-4 w-4" aria-hidden="true" />
          <span>Push Route as Hevy Routine</span>
        </Button>
      </div>
    </Card>
  );
}

export interface StationTelemetryInspectorProps {
  gym: GymSpec;
  station: GymStation | null;
  level: GymLevel | null;
  stats?: StationHeatStats;
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  onPinTemplate?: (stationId: string, templateId: string) => void;
  onUnpinTemplate?: (stationId: string, templateId: string) => void;
  className?: string;
}

export function StationTelemetryInspector({
  gym,
  station,
  level,
  stats,
  workouts,
  templates,
  onPinTemplate,
  onUnpinTemplate,
  className,
}: StationTelemetryInspectorProps) {
  const { show } = useToast();
  const [selectedTemplateToPin, setSelectedTemplateToPin] = useState<string>('');

  const templatesById = useMemo(
    () => new Map(templates.map((t) => [t.id, t])),
    [templates],
  );

  const pinnedIds = useMemo(
    () => station?.hevyBinding?.templateIds ?? [],
    [station],
  );

  const trackedTemplateIds = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    for (const id of pinnedIds) {
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
    for (const ex of stats?.topExercises ?? []) {
      if (ex.templateId && !seen.has(ex.templateId)) {
        seen.add(ex.templateId);
        ordered.push(ex.templateId);
      }
    }
    return ordered.slice(0, 6);
  }, [pinnedIds, stats?.topExercises]);

  const progressSummaries = useMemo(
    () =>
      trackedTemplateIds.map((templateId) =>
        computeExerciseProgress(templateId, workouts, templates),
      ),
    [templates, trackedTemplateIds, workouts],
  );

  const availablePinOptions = useMemo(() => {
    const pinnedSet = new Set(pinnedIds);
    return [...templates]
      .filter((t) => !pinnedSet.has(t.id))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((t) => ({
        value: t.id,
        label: t.equipment ? `${t.title} (${t.equipment})` : t.title,
      }));
  }, [pinnedIds, templates]);

  if (!station) {
    return (
      <Card
        variant="panel"
        weight="quiet"
        badge="STATION INSPECTOR"
        title="No Station Selected"
        description={`Click any equipment station on ${gym.name} to inspect PRs, sets, tonnage, and exercise bindings.`}
        className={className}
      />
    );
  }

  const def = STATION_BY_KIND[station.kind];
  const stationTitle = station.label ?? def.name;
  const resolvedLevel =
    level ??
    gym.levels.find((lvl) => lvl.stations.some((s) => s.id === station.id)) ??
    gym.levels[0];

  const handlePin = () => {
    if (!selectedTemplateToPin || !onPinTemplate) return;
    const tpl = templatesById.get(selectedTemplateToPin);
    onPinTemplate(station.id, selectedTemplateToPin);
    setSelectedTemplateToPin('');
    show({
      title: 'Pinned exercise to station',
      description: `${tpl?.title ?? selectedTemplateToPin} → ${stationTitle}`,
      intent: 'success',
    });
  };

  const handleUnpin = (templateId: string) => {
    if (!onUnpinTemplate) return;
    const tpl = templatesById.get(templateId);
    onUnpinTemplate(station.id, templateId);
    show({
      title: 'Unpinned exercise from station',
      description: `${tpl?.title ?? templateId} removed from ${stationTitle}.`,
      intent: 'info',
    });
  };

  return (
    <Card
      variant="panel"
      accent="primary"
      badge={def.shortLabel}
      title={stationTitle}
      description={`Tile [${station.x}, ${station.y}] · Facing ${ROTATION_LABELS[station.rotation]} · ${def.category.toUpperCase()}`}
      className={className}
    >
      <div className="mt-4 flex flex-col gap-4 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {resolvedLevel && (
            <Badge accent="secondary">
              {resolvedLevel.code} · {resolvedLevel.name}
            </Badge>
          )}
          <Badge accent={def.isEquipment ? 'primary' : 'quiet'}>
            {def.isEquipment ? 'EQUIPMENT' : 'FACILITY'}
          </Badge>
          {pinnedIds.length > 0 && (
            <Badge accent="info">
              {pinnedIds.length} PINNED
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">SESSIONS</div>
            <div className="text-base font-bold text-content-primary">
              {stats?.visits ?? 0}
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">TOTAL SETS</div>
            <div className="text-base font-bold text-content-primary">
              {stats?.totalSets ?? 0}
              {stats && stats.workingSets > 0 ? (
                <span className="ml-1 text-xs font-normal text-content-muted">
                  ({stats.workingSets} work)
                </span>
              ) : null}
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">TONNAGE</div>
            <div className="text-base font-bold text-content-primary">
              {(stats?.tonnageKg ?? 0).toLocaleString('en-US')} kg
            </div>
          </div>
          <div className="border border-edge-default bg-surface-raised p-2">
            <div className="text-content-muted">TOP LOAD</div>
            <div className="text-base font-bold text-content-primary">
              {stats && stats.maxWeightKg > 0 ? `${stats.maxWeightKg} kg` : '—'}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-edge-subtle pt-3">
          <div className="flex items-center gap-1.5 font-bold uppercase text-content-muted">
            <TrendingUp className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
            <span>Live Exercise PRs & Progress</span>
          </div>

          {progressSummaries.length === 0 ? (
            <div className="border border-edge-subtle bg-surface-sunken p-2.5 text-content-muted">
              No Hevy workout sets mapped to this station yet.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {progressSummaries.map((progress) => (
                <li
                  key={progress.templateId}
                  className="flex flex-col gap-1.5 border border-edge-default bg-surface-raised p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-content-primary">{progress.title}</span>
                    {progress.isPlateaued && (
                      <SeverityBadge severity="warning">
                        PLATEAU · {progress.plateauWeeks}W
                      </SeverityBadge>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-content-muted">
                    <div>
                      <div>BEST WT</div>
                      <div className="font-bold text-content-primary">
                        {progress.bestWeightKg > 0 ? `${progress.bestWeightKg} kg` : '—'}
                      </div>
                    </div>
                    <div>
                      <div>EST. 1RM</div>
                      <div className="font-bold text-accent-primary">
                        {progress.bestE1rmKg > 0 ? `${progress.bestE1rmKg} kg` : '—'}
                      </div>
                    </div>
                    <div>
                      <div>SESSIONS</div>
                      <div className="font-bold text-content-primary">
                        {progress.sessionsCount}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {def.isEquipment && (onPinTemplate || onUnpinTemplate) && (
          <div className="flex flex-col gap-2.5 border-t border-edge-subtle pt-3">
            <div className="flex items-center gap-1.5 font-bold uppercase text-content-muted">
              <Pin className="h-3.5 w-3.5 text-accent-secondary" aria-hidden="true" />
              <span>Pinned Hevy Templates (.gym.json)</span>
            </div>

            {pinnedIds.length > 0 && (
              <ul className="flex flex-col gap-1">
                {pinnedIds.map((templateId) => {
                  const tpl = templatesById.get(templateId);
                  return (
                    <li
                      key={templateId}
                      className="flex items-center justify-between gap-2 border border-edge-default bg-surface-sunken px-2 py-1.5"
                    >
                      <span className="truncate text-content-primary">
                        {tpl?.title ?? templateId}
                      </span>
                      {onUnpinTemplate && (
                        <InlineAction
                          tone="quiet"
                          onClick={() => handleUnpin(templateId)}
                        >
                          unpin
                        </InlineAction>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {onPinTemplate && availablePinOptions.length > 0 && (
              <div className="flex flex-col gap-2">
                <Select
                  label="Pin Hevy Exercise Template"
                  placeholder="Select exercise template..."
                  options={availablePinOptions}
                  value={selectedTemplateToPin}
                  onValueChange={setSelectedTemplateToPin}
                />
                <button
                  type="button"
                  disabled={!selectedTemplateToPin}
                  onClick={handlePin}
                  className="inline-flex items-center justify-center gap-1.5 border border-edge-default bg-surface-base px-2.5 py-1.5 font-mono text-xs uppercase text-content-secondary transition-colors hover:border-edge-strong hover:text-content-primary disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Pin Template to Station</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
