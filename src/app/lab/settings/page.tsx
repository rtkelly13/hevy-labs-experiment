import { headers } from 'next/headers';
import {
  Badge,
  Card,
  NoteBlock,
  PageHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@rtkelly-labs/design-system';
import { Settings } from 'lucide-react';
import { ConnectionControls } from '@/components/ConnectionControls';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { getHevyContext } from '@/lib/hevy/server';

export const dynamic = 'force-dynamic';

interface SettingsPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const params = await searchParams;
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host');
  const proto = headerStore.get('x-forwarded-proto') ?? 'http';
  const originUrl = host ? `${proto}://${host}` : undefined;

  const oauth = getOAuthConfigStatus(originUrl);
  const context = await getHevyContext();

  const envRows = [
    {
      name: 'HEVY_CLIENT_ID',
      present: oauth.hasClientId,
      purpose: 'OAuth client ID from developers.hevy.com',
    },
    {
      name: 'HEVY_CLIENT_SECRET',
      present: oauth.hasClientSecret,
      purpose: 'Server-only OAuth client secret for /api/token exchange',
    },
    {
      name: 'SESSION_SECRET',
      present: oauth.hasSessionSecret,
      purpose: '32+ byte secret for AES-256-GCM encrypted HttpOnly cookie',
    },
    {
      name: 'HEVY_API_KEY (optional local)',
      present: oauth.hasLocalApiKey,
      purpose: 'Optional personal key fallback for local dev only',
    },
  ];

  return (
    <LabShell mode={context.mode} oauthReady={oauth.oauthReady}>
      <PageHeader
        title="OAuth & Diagnostics"
        subtitle="Verify developers.hevy.com OAuth settings, redirect URI, least-privilege scopes, and Vercel environment variables."
        icon={Settings}
        accent="secondary"
      />

      {params.error && (
        <NoteBlock type="warning" title="OAUTH ERROR">
          {params.error}
        </NoteBlock>
      )}

      <Card
        variant="panel"
        accent={oauth.oauthReady ? 'success' : 'warning'}
        badge={oauth.oauthReady ? 'READY FOR OAUTH' : 'CONFIGURATION NEEDED'}
        title="Connection Controls"
        description="Register this callback URI in developers.hevy.com -> OAuth App -> Redirect URIs. New apps immediately support up to 10 test accounts with no manual review."
      >
        <div className="mt-4 flex flex-col gap-4">
          <div className="border-2 border-edge-strong bg-surface-raised p-3 font-mono text-xs text-content-primary">
            <span className="text-content-muted">CALLBACK URI: </span>
            <span>{oauth.callbackUrl}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs uppercase text-content-muted">SCOPES:</span>
            {oauth.scopes.map((scope) => (
              <Badge key={scope} accent="info">
                {scope}
              </Badge>
            ))}
          </div>

          <ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} />
        </div>
      </Card>

      <Table label="Environment Variable Checklist" density="compact">
        <TableHeader>
          <TableRow>
            <TableHead>Variable</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Purpose</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {envRows.map((row) => (
            <TableRow key={row.name}>
              <TableCell>{row.name}</TableCell>
              <TableCell>
                <Badge accent={row.present ? 'success' : 'quiet'}>
                  {row.present ? 'SET' : 'MISSING'}
                </Badge>
              </TableCell>
              <TableCell>{row.purpose}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </LabShell>
  );
}
