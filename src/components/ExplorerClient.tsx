'use client';

import { useState } from 'react';
import {
  Badge,
  Card,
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
} from '@rtkelly-labs/design-system';
import { workoutDurationMinutes, workoutTonnageKg } from '@/lib/hevy/metrics';
import type { LabSnapshot } from '@/lib/hevy/types';

export interface ExplorerClientProps {
  snapshot: LabSnapshot;
}

export function ExplorerClient({ snapshot }: ExplorerClientProps) {
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>(
    snapshot.workouts[0]?.id ?? '',
  );

  const selectedWorkout =
    snapshot.workouts.find((w) => w.id === selectedWorkoutId) ?? snapshot.workouts[0] ?? null;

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
                    <TableCell>{workout.start_time.slice(0, 10)}</TableCell>
                    <TableCell>{workout.title}</TableCell>
                    <TableCell>{workout.exercises.length}</TableCell>
                    <TableCell>{workoutDurationMinutes(workout)} min</TableCell>
                    <TableCell>{workoutTonnageKg(workout).toLocaleString('en-US')} kg</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setSelectedWorkoutId(workout.id)}
                        className="font-mono text-xs font-bold uppercase text-accent-primary underline underline-offset-4"
                      >
                        {isSelected ? 'SELECTED' : 'VIEW'}
                      </button>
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
              description={selectedWorkout.description ?? 'No workout description recorded.'}
            >
              <div className="mt-4 flex flex-col gap-4">
                {selectedWorkout.exercises.map((exercise) => (
                  <div
                    key={`${selectedWorkout.id}-${exercise.index}`}
                    className="border-2 border-edge-subtle bg-surface-raised p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold uppercase text-content-primary">
                        {exercise.title}
                      </span>
                      <Badge accent="quiet">{exercise.sets.length} SETS</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2 font-mono text-xs">
                      {exercise.sets.map((set) => (
                        <span
                          key={set.index}
                          className="border border-edge-default bg-surface-base px-2 py-1 text-content-secondary"
                        >
                          {set.type === 'warmup' ? 'W' : `#${set.index + 1}`}{' '}
                          {set.weight_kg !== null ? `${set.weight_kg}kg` : 'BW'} ×{' '}
                          {set.reps ?? '—'}
                          {set.rpe !== null ? ` @${set.rpe}` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </TabsPanel>

      <TabsPanel value="routines" className="pt-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {snapshot.routines.map((routine) => (
            <Card
              key={routine.id}
              variant="panel"
              accent="secondary"
              badge={`${routine.exercises.length} EXERCISES`}
              title={routine.title}
              description={routine.notes ?? 'No routine notes.'}
            >
              <ul className="mt-4 flex flex-col gap-2 font-mono text-xs text-content-secondary">
                {routine.exercises.map((exercise) => (
                  <li
                    key={`${routine.id}-${exercise.index}`}
                    className="flex items-center justify-between gap-2 border-b border-dashed border-edge-subtle pb-1.5 last:border-b-0"
                  >
                    <span className="text-content-primary">{exercise.title}</span>
                    <span>{exercise.sets.length} sets</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </TabsPanel>

      <TabsPanel value="templates" className="pt-6">
        <Table label="Exercise Templates" density="compact">
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Primary Muscle</TableHead>
              <TableHead>Equipment</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Custom</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {snapshot.exerciseTemplates.map((template) => (
              <TableRow key={template.id}>
                <TableCell>{template.title}</TableCell>
                <TableCell>{template.primary_muscle_group}</TableCell>
                <TableCell>{template.equipment ?? '—'}</TableCell>
                <TableCell>{template.type}</TableCell>
                <TableCell>{template.is_custom ? 'Yes' : 'No'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TabsPanel>

      <TabsPanel value="payload" className="pt-6">
        <Card
          variant="panel"
          accent="quiet"
          badge={`MODE: ${snapshot.mode.toUpperCase()}`}
          title="Normalized Snapshot JSON"
          description="Exact contract returned by GET /api/hevy/snapshot for client-side lab experiments."
        >
          <pre className="mt-4 max-h-96 overflow-auto border-2 border-edge-strong bg-surface-raised p-4 font-mono text-xs text-content-secondary">
            {JSON.stringify(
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
            )}
          </pre>
        </Card>
      </TabsPanel>
    </Tabs>
  );
}
