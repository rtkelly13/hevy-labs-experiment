import { headers } from 'next/headers';
import {
  Badge,
  Card,
  MetadataGrid,
  NoteBlock,
  PageHeader,
  SeverityBadge,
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
import { formatMicroUsd, getQuotaBudgetConfig } from '@/lib/quota/policy';
import { getQuotaBackendKind } from '@/lib/quota/store';
import { CopyableEndpoint } from './CopyableEndpoint';
import { UsageQuotaPanel } from './UsageQuotaPanel';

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
  const upstashConfigured = getQuotaBackendKind() === 'upstash';
  const budgetConfig = getQuotaBudgetConfig();
  const dailyCostCapEnvSet = Boolean(process.env.HEVY_LABS_DAILY_COST_CAP_USD?.trim());
  const oauthCredentialsReady = oauth.hasClientId && oauth.hasClientSecret;
  const webhookOrigin = new URL(oauth.callbackUrl).origin;
  const webhookUrl = `${webhookOrigin}/api/hevy/webhook`;
  const healthUrl = `${webhookOrigin}/api/health`;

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
      name: 'UPSTASH_REDIS_REST_URL / TOKEN',
      present: upstashConfigured,
      purpose: 'Recommended on Vercel for global multi-isolate rate limiting and spend caps',
    },
    {
      name: 'HEVY_LABS_DAILY_COST_CAP_USD',
      present: dailyCostCapEnvSet,
      purpose: `Per-user daily cost cap override (active: ${formatMicroUsd(budgetConfig.authDailyCapMicroUsd)} auth / ${formatMicroUsd(budgetConfig.anonDailyCapMicroUsd)} anon)`,
    },
    {
      name: 'HEVY_WEBHOOK_SECRET (optional)',
      present: webhookSecretSet,
      purpose: 'Bearer or x-hevy-webhook-secret guard for POST /api/hevy/webhook',
    },
    {
      name: 'HEVY_API_KEY (optional local)',
      present: oauth.hasLocalApiKey,
      purpose: 'Optional personal key fallback for local dev only — never set in production',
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

  const vercelReadinessAccent =
    oauth.oauthReady && upstashConfigured
      ? 'success'
      : oauth.oauthReady
        ? 'info'
        : 'warning';

  return (
    <LabShell mode={context.mode} oauthReady={oauth.oauthReady}>
      <PageHeader
        title="OAuth & Diagnostics"
        subtitle="OAuth callback, scopes, webhook receiver, live quota telemetry, and Vercel production readiness."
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

      <UsageQuotaPanel />

      <Card
        variant="panel"
        accent={vercelReadinessAccent}
        title="Vercel Production Readiness"
        description="Live deployment checks for stateless OAuth cookies, global rate limiting, budget caps, and strict public-data boundaries."
      >
        <div className="mt-4">
          <MetadataGrid
            items={[
              {
                label: 'SESSION_SECRET',
                value: (
                  <SeverityBadge severity={oauth.hasSessionSecret ? 'resolved' : 'warning'}>
                    {oauth.hasSessionSecret ? 'CONFIGURED' : 'MISSING'}
                  </SeverityBadge>
                ),
              },
              {
                label: 'HEVY_CLIENT_ID / SECRET',
                value: (
                  <SeverityBadge severity={oauthCredentialsReady ? 'resolved' : 'warning'}>
                    {oauthCredentialsReady ? 'CONFIGURED' : 'MISSING'}
                  </SeverityBadge>
                ),
              },
              {
                label: 'UPSTASH_REDIS_REST_URL / TOKEN',
                value: (
                  <div className="flex flex-col gap-1">
                    <SeverityBadge severity={upstashConfigured ? 'resolved' : 'info'}>
                      {upstashConfigured ? 'UPSTASH GLOBAL' : 'MEMORY FALLBACK'}
                    </SeverityBadge>
                    {!upstashConfigured && (
                      <span className="font-mono text-xs text-content-muted">
                        Recommended for multi-isolate Vercel rate limiting
                      </span>
                    )}
                  </div>
                ),
              },
              {
                label: 'HEVY_LABS_DAILY_COST_CAP_USD',
                value: (
                  <div className="flex flex-col gap-1">
                    <SeverityBadge severity="resolved">
                      {dailyCostCapEnvSet ? 'CUSTOM CAP' : 'DEFAULT CAP'}
                    </SeverityBadge>
                    <span className="font-mono text-xs text-content-primary tabular-nums">
                      {formatMicroUsd(budgetConfig.authDailyCapMicroUsd)} auth ·{' '}
                      {formatMicroUsd(budgetConfig.anonDailyCapMicroUsd)} anon ·{' '}
                      {formatMicroUsd(budgetConfig.globalDailyCapMicroUsd)} global
                    </span>
                  </div>
                ),
              },
              {
                label: 'PUBLIC DATA ONLY',
                value: <SeverityBadge severity="resolved">ENFORCED</SeverityBadge>,
              },
              {
                label: 'HEALTH ENDPOINT',
                value: <CopyableEndpoint value={healthUrl} label="health endpoint" />,
              },
            ]}
          />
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
