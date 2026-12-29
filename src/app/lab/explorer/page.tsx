import { EmptyState, NoteBlock, PageHeader } from '@rtkelly-labs/design-system';
import { Database } from 'lucide-react';
import { ConnectionControls } from '@/components/ConnectionControls';
import { ExplorerClient } from '@/components/ExplorerClient';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { loadLabSnapshot } from '@/lib/hevy/server';

export const dynamic = 'force-dynamic';

export default async function ExplorerPage() {
  const oauth = getOAuthConfigStatus();
  const { context, snapshot, error } = await loadLabSnapshot({ workoutLimit: 30 });

  return (
    <LabShell
      mode={context.mode}
      oauthReady={oauth.oauthReady}
      userLabel={snapshot?.user.name ?? snapshot?.user.username ?? null}
    >
      <PageHeader
        title="Data Explorer"
        subtitle="Inspect workouts, routines, exercise templates, and raw JSON from your connected Hevy account or synthetic sandbox."
        icon={Database}
        accent="info"
      />

      {error && (
        <NoteBlock type="warning" title="SYNC ERROR">
          {error}
        </NoteBlock>
      )}

      {snapshot ? (
        <ExplorerClient snapshot={snapshot} />
      ) : (
        <EmptyState
          headingLevel={2}
          icon={<Database className="h-10 w-10" aria-hidden="true" />}
          title="No active Hevy data source"
          description="Connect via Hevy OAuth or turn on Demo Mode to inspect workouts, routines, and API payloads."
          action={<ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} />}
        />
      )}
    </LabShell>
  );
}
