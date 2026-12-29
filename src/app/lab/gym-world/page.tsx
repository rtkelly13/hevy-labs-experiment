import { Badge, NoteBlock } from '@rtkelly-labs/design-system';
import { ConnectionControls } from '@/components/ConnectionControls';
import {
  GymWorldStudio,
  type GymWorldInitialParams,
  type StudioTab,
} from '@/components/gym/GymWorldStudio';
import { LabShell } from '@/components/LabShell';
import { getOAuthConfigStatus } from '@/lib/auth/config';
import { decodeGymSpecFromToken } from '@/lib/gym/shareCodec';
import { buildDemoSnapshot } from '@/lib/hevy/demo-data';
import { loadLabSnapshot } from '@/lib/hevy/server';

export const dynamic = 'force-dynamic';

const VALID_MODES = new Set<StudioTab>(['plan', 'replay', 'build', 'atlas', 'taxonomy']);

function readSingleParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

interface GymWorldPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function GymWorldPage({ searchParams }: GymWorldPageProps) {
  const [resolvedParams, oauth, labResult] = await Promise.all([
    searchParams,
    Promise.resolve(getOAuthConfigStatus()),
    loadLabSnapshot({ workoutLimit: 30 }),
  ]);

  const { context, snapshot, error } = labResult;
  const activeSnapshot = snapshot ?? buildDemoSnapshot();
  const usingFallbackPreview = snapshot === null;
  const isDemo = usingFallbackPreview || activeSnapshot.mode === 'demo';

  const rawMode = readSingleParam(resolvedParams, 'mode')?.toLowerCase();
  const mode: StudioTab | undefined =
    rawMode && VALID_MODES.has(rawMode as StudioTab) ? (rawMode as StudioTab) : undefined;

  const rawGym = readSingleParam(resolvedParams, 'gym');
  let gymId: string | undefined;
  let sharedGym: GymWorldInitialParams['sharedGym'] = null;
  let shareError: string | null = null;

  if (rawGym) {
    if (rawGym.startsWith('g1z.') || rawGym.startsWith('g1u.')) {
      const decoded = await decodeGymSpecFromToken(rawGym);
      if (decoded.ok) {
        sharedGym = decoded.gym;
      } else {
        shareError = decoded.error;
      }
    } else {
      gymId = rawGym;
    }
  }

  const initialParams: GymWorldInitialParams = {
    mode,
    gymId,
    sharedGym,
    shareError,
    workoutId: readSingleParam(resolvedParams, 'workout'),
    routineId: readSingleParam(resolvedParams, 'routine'),
    exerciseTemplateId: readSingleParam(resolvedParams, 'exercise'),
  };

  return (
    <LabShell
      mode={context.mode}
      oauthReady={oauth.oauthReady}
      userLabel={activeSnapshot.user.name ?? activeSnapshot.user.username ?? null}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-edge-strong pb-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-display text-xl font-bold tracking-tight text-content-primary sm:text-2xl">
            Architectural Gym Atlas
          </h1>
          <p className="hidden font-mono text-xs text-content-muted sm:inline">
            Multi-floor facility plans, Hevy heatmaps &amp; two-way routine sync
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Badge accent="primary">GYMSPEC 0.1-BETA</Badge>
          <Badge accent={isDemo ? 'warning' : 'success'}>
            {isDemo ? 'DEMO' : 'LIVE'}
          </Badge>
        </div>
      </header>

      {error && (
        <NoteBlock type="warning" title="HEVY SYNC FALLBACK">
          {error} — showing synthetic sandbox workouts so you can keep exploring.
        </NoteBlock>
      )}

      {shareError && (
        <NoteBlock type="warning" title="SHARED GYM LINK INVALID">
          Could not decode shared floorplan token ({shareError}). Loaded default club instead.
        </NoteBlock>
      )}

      {usingFallbackPreview && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-edge-subtle bg-surface-raised px-3 py-1.5 font-mono text-xs text-content-secondary">
          <span>
            Viewing deterministic 8-week demo workouts. Connect Hevy to sync real sessions.
          </span>
          <ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} compact />
        </div>
      )}

      <GymWorldStudio initialSnapshot={activeSnapshot} initialParams={initialParams} />
    </LabShell>
  );
}
