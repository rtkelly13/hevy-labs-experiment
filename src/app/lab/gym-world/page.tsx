import { Badge, NoteBlock, PageHeader } from '@rtkelly-labs/design-system';
import { Compass } from 'lucide-react';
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
      <PageHeader
        title="Architectural Gym Atlas"
        subtitle="Multi-floor facility plans, Hevy spatial heatmaps, cross-gym routine porting, and two-way routine sync."
        icon={Compass}
        accent="primary"
      >
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge accent="primary">GYMSPEC 0.1-BETA</Badge>
          <Badge accent={usingFallbackPreview ? 'warning' : 'success'}>
            {usingFallbackPreview
              ? 'PREVIEWING DEMO DATA'
              : `LIVE: ${activeSnapshot.mode.toUpperCase()}`}
          </Badge>
        </div>
      </PageHeader>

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
        <NoteBlock type="tip" title="PREVIEWING SYNTHETIC SANDBOX">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Viewing Architectural Gym Atlas with deterministic 8-week demo workouts. Connect
              Hevy to project your real sessions and push routines.
            </span>
            <ConnectionControls mode={context.mode} oauthReady={oauth.oauthReady} compact />
          </div>
        </NoteBlock>
      )}

      <GymWorldStudio initialSnapshot={activeSnapshot} initialParams={initialParams} />
    </LabShell>
  );
}
