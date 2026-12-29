'use client';

import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  SeverityBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  useCopyToClipboard,
} from '@rtkelly-labs/design-system';
import { Check, Copy } from 'lucide-react';
import { computeExerciseProgress, parseGymTag } from '@/lib/hevy/exercise-stats';
import { workoutDurationMinutes, workoutTonnageKg } from '@/lib/hevy/metrics';
import type { HevySet, LabSnapshot } from '@/lib/hevy/types';

export interface ExplorerClientProps {
  snapshot: LabSnapshot;
}

function formatRestSeconds(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins === 0) {
    return `${rem}s`;
  }
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

function formatDurationClock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatSetLabel(set: HevySet): string {
  const prefix =
    set.type === 'warmup'
      ? 'W'
      : set.type === 'failure'
        ? 'F'
        : set.type === 'dropset'
          ? 'D'
          : `#${set.index + 1}`;

  let metric: string;
  if (set.weight_kg !== null || set.reps !== null) {
    const load = set.weight_kg !== null ? `${set.weight_kg}kg` : 'BW';
    metric = `${load} × ${set.reps ?? '—'}`;
  } else if (set.distance_meters !== null || set.duration_seconds !== null) {
    const parts: string[] = [];
    if (set.distance_meters !== null) {
      parts.push(`${set.distance_meters}m`);
    }
    if (set.duration_seconds !== null) {
      parts.push(formatDurationClock(set.duration_seconds));
    }
    metric = parts.join(' · ');
  } else {
    metric = '—';
  }

  const rpe = set.rpe !== null ? ` @${set.rpe}` : '';
  return `${prefix} ${metric}${rpe}`;
}

function formatMuscleGroup(muscle: string): string {
  return muscle.replaceAll('_', ' ');
}

function buildWorkoutReplayHref(workoutId: string, gymTag: string | null): string {
  const base = `/lab/gym-world?mode=replay&workout=${encodeURIComponent(workoutId)}`;
  return gymTag ? `${base}&gym=${encodeURIComponent(gymTag)}` : base;
}

function buildRoutineAtlasHref(routineId: string, gymTag: string | null): string {
  const base = `/lab/gym-world?mode=atlas&routine=${encodeURIComponent(routineId)}`;
  return gymTag ? `${base}&gym=${encodeURIComponent(gymTag)}` : base;
}

function buildExerciseLocateHref(templateId: string): string {
  return `/lab/gym-world?exercise=${encodeURIComponent(templateId)}`;
}

export function ExplorerClient({ snapshot }: ExplorerClientProps) {
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>(
    snapshot.workouts[0]?.id ?? '',
  );
  const { copied, copy } = useCopyToClipboard();

  const selectedWorkout =
    snapshot.workouts.find((w) => w.id === selectedWorkoutId) ?? snapshot.workouts[0] ?? null;

  const selectedGymTag = selectedWorkout ? parseGymTag(selectedWorkout.description) : null;
  const selectedDescription = selectedWorkout?.description?.trim() || undefined;

  const templateRows = useMemo(
    () =>
      snapshot.exerciseTemplates.map((template) => ({
        template,
        progress: computeExerciseProgress(
          template.id,
          snapshot.workouts,
          snapshot.exerciseTemplates,
        ),
      })),
    [snapshot.exerciseTemplates, snapshot.workouts],
  );

  const rawPayloadJson = useMemo(
    () =>
      JSON.stringify(
        {
          mode: snapshot.mode,
          syncedAt: snapshot.syncedAt,
          user: snapshot.user,
          summary: snapshot.summary,
          sampleWorkout: snapshot.workouts[0] ?? null,
          sampleRoutine: snapshot.routines[0] ?? null,
        },
        null,
        2,
      ),
    [snapshot],
  );

  return (
    <Tabs defaultValue="workouts" variant="merged" font="mono">
      <TabsList label="Hevy Data Views">
        <TabsTab value="workouts">Workouts ({snapshot.workouts.length})</TabsTab>
        <TabsTab value="routines">Routines ({snapshot.routines.length})</TabsTab>
        <TabsTab value="templates">Templates ({snapshot.exerciseTemplates.length})</TabsTab>
        <TabsTab value="payload">Raw JSON</TabsTab>
      </TabsList>

      <TabsPanel value="workouts" className="pt-6">
        <div className="flex flex-col gap-6">
          <Table label="Recent Hevy Workouts" density="compact">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Exercises</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Tonnage</TableHead>
                <TableHead>Inspect</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {snapshot.workouts.map((workout) => {
                const isSelected = workout.id === selectedWorkout?.id;
                return (
                  <TableRow
                    key={workout.id}
                    data-state={isSelected ? 'selected' : undefined}
                  >
                    <TableCell className="tabular-nums">{workout.start_time.slice(0, 10)}</TableCell>
                    <TableCell>{workout.title}</TableCell>
                    <TableCell className="tabular-nums">{workout.exercises.length}</TableCell>
                    <TableCell className="tabular-nums">
                      {workoutDurationMinutes(workout)} min
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {workoutTonnageKg(workout).toLocaleString('en-US')} kg
                    </TableCell>
                    <TableCell>
                      <InlineAction
                        tone={isSelected ? 'quiet' : 'accent'}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedWorkoutId(workout.id)}
                      >
                        {isSelected ? 'Viewing' : 'Inspect'}
                      </InlineAction>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {selectedWorkout && (
            <Card
              variant="panel"
              accent="info"
              badge={selectedWorkout.start_time.slice(0, 16).replace('T', ' ')}
              title={selectedWorkout.title}
              description={selectedDescription}
            >
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge accent="quiet">
                    {workoutDurationMinutes(selectedWorkout)} MIN
                  </Badge>
                  <Badge accent="quiet">
                    {workoutTonnageKg(selectedWorkout).toLocaleString('en-US')} KG
                  </Badge>
                  {selectedGymTag && (
                    <Badge accent="primary">@gym:{selectedGymTag}</Badge>
                  )}
                </div>
                <Button
                  href={buildWorkoutReplayHref(selectedWorkout.id, selectedGymTag)}
                  variant="primary"
                  size="sm"
                >
                  Open Replay on Gym Plan →
                </Button>
              </div>

              <ol className="mt-2 divide-y divide-edge-subtle">
                {selectedWorkout.exercises.map((exercise) => {
                  const exerciseNotes = exercise.notes?.trim() || null;
                  return (
                    <li
                      key={`${selectedWorkout.id}-${exercise.index}`}
                      className="py-3 first:pt-2 last:pb-0"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold uppercase text-content-primary">
                            {exercise.title}
                          </span>
                          {exercise.superset_id != null && (
                            <Badge accent="secondary">SS #{exercise.superset_id}</Badge>
                          )}
                        </div>
                        <Badge accent="quiet">
                          {exercise.sets.length}{' '}
                          {exercise.sets.length === 1 ? 'SET' : 'SETS'}
                        </Badge>
                      </div>
                      {exerciseNotes && (
                        <p className="mb-2 font-mono text-xs text-content-muted">
                          {exerciseNotes}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 font-mono text-xs tabular-nums">
                        {exercise.sets.map((set) => (
                          <span
                            key={set.index}
                            className="bg-surface-raised px-2 py-0.5 text-content-secondary"
                          >
                            {formatSetLabel(set)}
                          </span>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          )}
        </div>
      </TabsPanel>

      <TabsPanel value="routines" className="pt-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {snapshot.routines.map((routine) => {
            const routineNotes = routine.notes?.trim() || undefined;
            const routineGymTag = parseGymTag(routine.notes);
            return (
              <Card
                key={routine.id}
                variant="panel"
                accent="secondary"
                badge={`${routine.exercises.length} EXERCISES`}
                title={routine.title}
                description={routineNotes}
              >
                <ul className="mt-4 divide-y divide-edge-subtle font-mono text-xs text-content-secondary">
                  {routine.exercises.map((exercise) => (
                    <li
                      key={`${routine.id}-${exercise.index}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-content-primary">{exercise.title}</span>
                        {exercise.superset_id != null && (
                          <Badge accent="secondary">SS #{exercise.superset_id}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 tabular-nums text-content-muted">
                        <span>
                          {exercise.sets.length}{' '}
                          {exercise.sets.length === 1 ? 'set' : 'sets'}
                        </span>
                        {exercise.rest_seconds != null && exercise.rest_seconds > 0 && (
                          <span>rest {formatRestSeconds(exercise.rest_seconds)}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-edge-subtle pt-3">
                  <div>
                    {routineGymTag && (
                      <Badge accent="info">@gym:{routineGymTag}</Badge>
                    )}
                  </div>
                  <InlineAction
                    href={buildRoutineAtlasHref(routine.id, routineGymTag)}
                    className="font-mono text-xs font-bold"
                  >
                    Inspect &amp; Optimize on Gym Plan →
                  </InlineAction>
                </div>
              </Card>
            );
          })}
        </div>
      </TabsPanel>

      <TabsPanel value="templates" className="pt-6">
        <Table label="Exercise Templates" density="compact">
          <TableHeader>
            <TableRow>
              <TableHead>Exercise</TableHead>
              <TableHead>Primary Muscle</TableHead>
              <TableHead>Equipment</TableHead>
              <TableHead>Best Weight</TableHead>
              <TableHead>Est. 1RM</TableHead>
              <TableHead>Total Sets</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Gym Plan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {templateRows.map(({ template, progress }) => (
              <TableRow key={template.id}>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{template.title}</span>
                    {template.is_custom && <Badge accent="quiet">CUSTOM</Badge>}
                  </div>
                </TableCell>
                <TableCell>{formatMuscleGroup(template.primary_muscle_group)}</TableCell>
                <TableCell>{template.equipment ?? '—'}</TableCell>
                <TableCell className="tabular-nums">
                  {progress.bestWeightKg > 0 ? `${progress.bestWeightKg} kg` : '—'}
                </TableCell>
                <TableCell className="tabular-nums">
                  {progress.bestE1rmKg > 0 ? `${progress.bestE1rmKg} kg` : '—'}
                </TableCell>
                <TableCell className="tabular-nums">
                  {progress.totalSets > 0 ? progress.totalSets : '—'}
                </TableCell>
                <TableCell>
                  {progress.isPlateaued ? (
                    <SeverityBadge severity="warning">
                      PLATEAU · {progress.plateauWeeks}w
                    </SeverityBadge>
                  ) : progress.sessionsCount > 0 ? (
                    <span className="text-xs text-content-muted tabular-nums">
                      {progress.sessionsCount}{' '}
                      {progress.sessionsCount === 1 ? 'session' : 'sessions'}
                    </span>
                  ) : (
                    <span className="text-xs text-content-muted">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <InlineAction href={buildExerciseLocateHref(template.id)}>
                    Locate on Gym Plan
                  </InlineAction>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TabsPanel>

      <TabsPanel value="payload" className="pt-6">
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-b-0 border-edge-strong bg-surface-raised px-4 py-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-content-secondary">
              <span className="font-bold text-content-primary">GET /api/hevy/snapshot</span>
              <Badge accent="quiet">MODE: {snapshot.mode.toUpperCase()}</Badge>
              <span className="text-content-muted tabular-nums">
                synced {snapshot.syncedAt.slice(0, 19).replace('T', ' ')}
              </span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label="Copy normalized snapshot JSON"
              onClick={() => {
                void copy(rawPayloadJson);
              }}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>COPIED</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>COPY JSON</span>
                </>
              )}
            </Button>
          </div>
          <pre className="max-h-96 overflow-auto border-2 border-edge-strong bg-surface-sunken p-4 font-mono text-xs text-content-secondary">
            {rawPayloadJson}
          </pre>
        </div>
      </TabsPanel>
    </Tabs>
  );
}
