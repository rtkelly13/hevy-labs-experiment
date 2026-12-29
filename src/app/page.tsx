import Link from 'next/link';
import { EmptyState, NoteBlock, PageHeader, StatCard } from '@rtkelly-labs/design-system';
import {
  Activity,
  ArrowRight,
  Clock,
  Dumbbell,
  FlaskConical,
  Layers,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { LabShell } from '@/components/LabShell';
import {
  OverviewPlanPreview,
  OverviewQuickConnect,
} from '@/components/OverviewPlanPreview';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { projectWorkoutsOntoGym } from '@/lib/gym/mapper';
import { PRESET_GYMS } from '@/lib/gym/presets';
import { workoutDurationMinutes, workoutTonnageKg } from '@/lib/hevy/metrics';
import { loadLabSnapshot } from '@/lib/hevy/server';

export const dynamic = 'force-dynamic';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatDate(iso: string | null): string {
  if (!iso) return 'None yet';
  return iso.slice(0, 10);
}

export default async function HomePage() {
  const oauth = getOAuthConfigStatus();
  const { context, snapshot, error } = await loadLabSnapshot({ workoutLimit: 30 });
  const flagshipGym = PRESET_GYMS[0];
  const projection = snapshot
    ? projectWorkoutsOntoGym({
        gym: flagshipGym,
        workouts: snapshot.workouts,
        templates: snapshot.exerciseTemplates,
      })
    : null;
  const recentWorkouts = snapshot ? snapshot.workouts.slice(0, 6) : [];

  return (
    <LabShell
      mode={context.mode}
      oauthReady={oauth.oauthReady}
      userLabel={snapshot?.user.name ?? snapshot?.user.username ?? null}
    >
      <PageHeader
        title="Hevy Labs"
        subtitle="Spatial workout maps, multi-floor gym plans, and two-way Hevy routines."
        icon={FlaskConical}
        accent="primary"
      />

      {error && (
        <NoteBlock type="warning" title="HEVY API ERROR">
          {error}
        </NoteBlock>
      )}

      {snapshot && snapshot.warnings.length > 0 && (
        <NoteBlock type="note" title="PARTIAL SYNC NOTICES">
          <ul className="list-disc pl-5">
            {snapshot.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </NoteBlock>
      )}

      <OverviewPlanPreview
        gym={flagshipGym}
        projection={projection}
        isLiveTelemetry={snapshot !== null}
      />

      {snapshot ? (
        <>
          <section
            aria-label="Live Training Telemetry"
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard
              title="Workouts"
              value={formatNumber(snapshot.summary.totalWorkouts)}
              subtitle={`${snapshot.summary.loadedWorkouts} in active window`}
              icon={Activity}
              accent="primary"
            />
            <StatCard
              title="Working Sets"
              value={formatNumber(snapshot.summary.workingSets)}
              subtitle={`${formatNumber(snapshot.summary.totalSets)} total logged`}
              icon={Layers}
              accent="secondary"
            />
            <StatCard
              title="Tonnage"
              value={`${formatNumber(snapshot.summary.totalTonnageKg)} kg`}
              subtitle={`${snapshot.summary.uniqueExercises} exercises mapped`}
              icon={Dumbbell}
              accent="info"
            />
            <StatCard
              title="Avg Duration"
              value={`${snapshot.summary.averageDurationMinutes} min`}
              subtitle={`Latest ${formatDate(snapshot.summary.latestWorkoutAt)}`}
              icon={Clock}
              accent="success"
            />
          </section>

          {recentWorkouts.length > 0 && (
            <section aria-label="Recent Workouts Replay" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold uppercase tracking-wider text-content-primary">
                  Recent Workouts
                </h2>
                <Link
                  href="/lab/explorer"
                  className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-wider text-accent-primary hover:underline"
                >
                  <span>All workouts</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="border-2 border-edge-strong bg-surface-raised">
                <ul className="divide-y divide-edge-subtle">
                  {recentWorkouts.map((workout) => {
                    const durationMin = workoutDurationMinutes(workout);
                    const tonnageKg = workoutTonnageKg(workout);
                    const replayHref = `/lab/gym-world?mode=replay&workout=${encodeURIComponent(workout.id)}`;
                    return (
                      <li key={workout.id}>
                        <Link
                          href={replayHref}
                          className="group flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-sunken"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="shrink-0 font-mono text-xs text-content-muted tabular-nums">
                              {formatDate(workout.start_time)}
                            </span>
                            <span className="truncate font-display text-sm font-bold text-content-primary group-hover:text-accent-primary">
                              {workout.title}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
                            <span className="text-content-muted tabular-nums">
                              {workout.exercises.length} ex · {durationMin} min ·{' '}
                              {formatNumber(tonnageKg)} kg
                            </span>
                            <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-accent-primary">
                              <Play className="h-3 w-3" aria-hidden="true" />
                              Replay
                            </span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}
        </>
      ) : (
        <EmptyState
          headingLevel={2}
          icon={<ShieldCheck className="h-10 w-10" aria-hidden="true" />}
          title="Connect Hevy or launch Demo Mode"
          description="Overlay live workouts onto the floorplan, replay sessions station by station, or explore the 8-week sample dataset."
          action={<OverviewQuickConnect oauthReady={oauth.oauthReady} />}
        />
      )}
    </LabShell>
  );
}
