import { Badge, NoteBlock, PageHeader } from '@rtkelly-labs/design-system';
import { Gamepad2 } from 'lucide-react';
import { ConnectionControls } from '@/components/ConnectionControls';
import { GymWorldStudio } from '@/components/gym/GymWorldStudio';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { loadLabSnapshot } from '@/lib/hevy/server';

export const dynamic = 'force-dynamic';

export default async function GymWorldPage() {
  const oauth = getOAuthConfigStatus();
  const { context, snapshot, error } = await loadLabSnapshot({ workoutLimit: 30 });
  const activeSnapshot = snapshot ?? buildDemoSnapshot();
  const usingFallbackPreview = snapshot === null;

  return (
    <LabShell
      mode={context.mode}
      oauthReady={oauth.oauthReady}
      userLabel={activeSnapshot.user.name ?? activeSnapshot.user.username ?? null}
    >
      <PageHeader
        title="Gym World & Atlas"
        subtitle="Miniature gym builder with four art directions, .gym.json interchange format, Hevy station heatmaps, A* workout replay, and community map."
        icon={Gamepad2}
        accent="primary"
      >
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge accent="primary">GYMSPEC V1</Badge>
          <Badge accent="info">CANVAS 2D PIXEL ISO</Badge>
          <Badge accent={usingFallbackPreview ? 'warning' : 'success'}>
            {usingFallbackPreview ? 'PREVIEWING DEMO DATA' : `LIVE: ${activeSnapshot.mode.toUpperCase()}`}
          </Badge>
        </div>
      </PageHeader>

      {error && (
        <NoteBlock type="warning" title="HEVY SYNC FALLBACK">
          {error} — showing synthetic sandbox workouts so you can keep exploring.
        </NoteBlock>
      )}

      {usingFallbackPreview && !error && (
        <NoteBlock type="tip" title="PREVIEWING SYNTHETIC SANDBOX">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              You are viewing Gym World with the deterministic 8-week demo dataset. Connect your
              Hevy account to project your real workouts onto any floorplan.
            </span>
            <ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} compact />
          </div>
        </NoteBlock>
      )}

      <GymWorldStudio initialSnapshot={activeSnapshot} />
    </LabShell>
  );
}
