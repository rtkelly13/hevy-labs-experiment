import { Badge } from '@rtkelly-labs/design-system';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { loadLabSnapshot } from '@/lib/hevy/server';
import { GymQuestionnaireWizard } from './GymQuestionnaireWizard';

export const dynamic = 'force-dynamic';

export default async function ModelGymPage() {
  const [oauth, labResult] = await Promise.all([
    Promise.resolve(getOAuthConfigStatus()),
    loadLabSnapshot({ workoutLimit: 30 }),
  ]);

  const { context, snapshot } = labResult;
  const activeSnapshot = snapshot ?? buildDemoSnapshot();
  const isDemo = snapshot === null || activeSnapshot.mode === 'demo';

  return (
    <LabShell
      mode={context.mode}
      oauthReady={oauth.oauthReady}
      userLabel={activeSnapshot.user.name ?? activeSnapshot.user.username ?? null}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-edge-strong pb-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-xl font-bold tracking-tight text-content-primary sm:text-2xl">
            Model Your Gym
          </h1>
          <p className="hidden font-mono text-xs text-content-muted sm:inline">
            Guided 5-step questionnaire · UK regional starters · 68 copyright-clean machines
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Badge accent="primary">GYMSPEC 0.1-BETA</Badge>
          <Badge accent={isDemo ? 'warning' : 'success'}>
            {isDemo ? 'DEMO' : 'LIVE'}
          </Badge>
        </div>
      </header>

      <GymQuestionnaireWizard initialSnapshot={activeSnapshot} />
    </LabShell>
  );
}
