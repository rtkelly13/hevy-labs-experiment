import { headers } from 'next/headers';
import {
  Badge,
  Card,
  MetadataGrid,
  NoteBlock,
  PageHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TermGrid,
} from '@rtkelly-labs/design-system';
import { Settings } from 'lucide-react';
import { ConnectionControls } from '@/components/ConnectionControls';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { getHevyContext } from '@/lib/hevy/server';
import { CopyableEndpoint } from './CopyableEndpoint';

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
  const webhookSecretSet = Boolean(process.env.HEVY_WEBHOOK_SECRET?.trim());
  const webhookOrigin = new URL(oauth.callbackUrl).origin;
  const webhookUrl = `${webhookOrigin}/api/hevy/webhook`;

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
      name: 'HEVY_WEBHOOK_SECRET (optional)',
      present: webhookSecretSet,
      purpose: 'Bearer or x-hevy-webhook-secret guard for POST /api/hevy/webhook',
    },
    {
      name: 'HEVY_API_KEY (optional local)',
      present: oauth.hasLocalApiKey,
      purpose: 'Optional personal key fallback for local dev only',
    },
  ];

  const integrationTerms = [
    {
      term: 'OAuth Scopes',
      scale: oauth.scopes.join(' · '),
      children: 'Requested at authorization time for workout telemetry and two-way routine writes.',
    },
    {
      term: 'Webhook Receiver',
      scale: 'POST /api/hevy/webhook · 25-event buffer',
      children: 'Ingests workout completion pings and feeds GET /api/hevy/events for live floorplan pulses.',
    },
    {
      term: 'Two-Way Routine API',
      scale: 'POST /api/hevy/routines · PUT /api/hevy/routines/[id]',
      children: 'Pushes spatial routines and reordered sequences to Hevy, or simulates cleanly in Demo Mode.',
    },
  ];

  return (
    <LabShell mode={context.mode} oauthReady={oauth.oauthReady}>
      <PageHeader
        title="OAuth & Diagnostics"
        subtitle="OAuth callback, scopes, webhook receiver, and server environment status."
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
        title="Connection & Endpoints"
      >
        <div className="mt-4 flex flex-col gap-4">
          <MetadataGrid
            items={[
              {
                label: 'CALLBACK URI',
                value: <CopyableEndpoint value={oauth.callbackUrl} label="callback URI" />,
              },
              {
                label: 'WEBHOOK ENDPOINT',
                value: <CopyableEndpoint value={webhookUrl} label="webhook endpoint" />,
              },
              {
                label: 'WEBHOOK AUTH',
                value: (
                  <Badge accent={webhookSecretSet ? 'success' : 'info'}>
                    {webhookSecretSet ? 'SECRET ENFORCED' : 'OPEN SANDBOX'}
                  </Badge>
                ),
              },
              {
                label: 'SCOPES',
                value: <span className="font-mono text-xs">{oauth.scopes.join(', ')}</span>,
              },
            ]}
          />

          <ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} />
        </div>
      </Card>

      <TermGrid label="Integration Endpoints" terms={integrationTerms} />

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
