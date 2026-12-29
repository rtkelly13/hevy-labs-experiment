import {
  Badge,
  Button,
  Card,
  EmptyState,
  NoteBlock,
  PageHeader,
  StatCard,
} from '@rtkelly-labs/design-system';
import { Activity, Clock, Dumbbell, FlaskConical, Layers, ShieldCheck } from 'lucide-react';
import { ConnectionControls } from '@/components/ConnectionControls';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { LAB_EXPERIMENTS } from '@/lib/experiments/registry';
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

  return (
    <LabShell
      mode={context.mode}
      oauthReady={oauth.oauthReady}
      userLabel={snapshot?.user.name ?? snapshot?.user.username ?? null}
    >
      <PageHeader
        title="Hevy Labs Workbench"
        subtitle="Shared OAuth 2.0, typed Hevy v1 client, and synthetic sandbox ready for 2027 prize challenge experiments."
        icon={FlaskConical}
        accent="primary"
      >
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Badge accent="info">HEVY API V1</Badge>
          <Badge accent={oauth.oauthReady ? 'success' : 'warning'}>
            {oauth.oauthReady ? 'OAUTH CONFIGURED' : 'OAUTH ENV PENDING'}
          </Badge>
          <Badge accent="quiet">DESIGN SYSTEM V0.20</Badge>
        </div>
      </PageHeader>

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

      {snapshot ? (
        <section aria-label="Account Telemetry" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Workouts"
            value={formatNumber(snapshot.summary.totalWorkouts)}
            subtitle={`${snapshot.summary.loadedWorkouts} loaded in active window`}
            icon={Activity}
            accent="primary"
          />
          <StatCard
            title="Loaded Tonnage"
            value={`${formatNumber(snapshot.summary.totalTonnageKg)} kg`}
            subtitle={`${formatNumber(snapshot.summary.workingSets)} working sets (${snapshot.summary.totalSets} total)`}
            icon={Dumbbell}
            accent="secondary"
          />
          <StatCard
            title="Routines"
            value={formatNumber(snapshot.summary.totalRoutines)}
            subtitle={`${snapshot.summary.uniqueExercises} unique exercises tracked`}
            icon={Layers}
            accent="info"
          />
          <StatCard
            title="Avg Session"
            value={`${snapshot.summary.averageDurationMinutes} min`}
            subtitle={`Latest workout: ${formatDate(snapshot.summary.latestWorkoutAt)}`}
            icon={Clock}
            accent="success"
          />
        </section>
      ) : (
        <EmptyState
          headingLevel={2}
          icon={<ShieldCheck className="h-10 w-10" aria-hidden="true" />}
          title="Connect a Hevy account or enter Demo Mode"
          description="Authenticate via Hevy OAuth 2.0 to pull live workouts and routines, or launch the deterministic 8-week synthetic dataset to start prototyping immediately."
          action={<ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} />}
        />
      )}

      <section aria-label="Lab Modules" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold uppercase tracking-wider text-content-primary">
            [ Lab Modules &amp; Experiment Slots ]
          </h2>
          <span className="font-mono text-xs text-content-muted">
            src/lib/experiments/registry.ts
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {LAB_EXPERIMENTS.map((experiment) => {
            const isSlot = experiment.status === 'slot';
            return (
              <Card
                key={experiment.id}
                variant="panel"
                weight={isSlot ? 'quiet' : 'strong'}
                accent={isSlot ? 'quiet' : 'primary'}
                badge={`${experiment.category} · ${experiment.status}`}
                title={experiment.title}
                description={experiment.summary}
              >
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {experiment.requiredScopes.length > 0 ? (
                      experiment.requiredScopes.map((scope) => (
                        <Badge key={scope} accent="quiet">
                          {scope}
                        </Badge>
                      ))
                    ) : (
                      <Badge accent="quiet">no scopes</Badge>
                    )}
                  </div>
                  {!isSlot && (
                    <Button href={experiment.href} variant="secondary" size="sm">
                      OPEN MODULE
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </section>
    </LabShell>
  );
}
