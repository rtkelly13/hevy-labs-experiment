import { readHevyEnv } from '@/lib/auth/config';
import {
  isDemoModeEnabled,
  readOAuthSession,
  refreshAccessTokenIfExpired,
  type OAuthSession,
} from '@/lib/auth/session';
import { HevyApiError, HevyClient } from './client';
import { buildDemoSnapshot } from './demo-data';
import { summarizeSnapshot } from './metrics';
import type { LabConnectionMode, LabSnapshot } from './types';

export interface HevyServerContext {
  mode: LabConnectionMode;
  client: HevyClient | null;
  session: OAuthSession | null;
  refreshedSession: OAuthSession | null;
}

export async function getHevyContext(): Promise<HevyServerContext> {
  if (await isDemoModeEnabled()) {
    return {
      mode: 'demo',
      client: null,
      session: null,
      refreshedSession: null,
    };
  }

  const rawSession = await readOAuthSession();
  if (rawSession) {
    const { session, refreshed } = await refreshAccessTokenIfExpired(rawSession);
    return {
      mode: 'oauth',
      client: new HevyClient({ auth: { kind: 'oauth', accessToken: session.accessToken } }),
      session,
      refreshedSession: refreshed ? session : null,
    };
  }

  const env = readHevyEnv();
  if (env.localApiKey) {
    return {
      mode: 'api-key',
      client: new HevyClient({ auth: { kind: 'api-key', apiKey: env.localApiKey } }),
      session: null,
      refreshedSession: null,
    };
  }

  return {
    mode: 'disconnected',
    client: null,
    session: null,
    refreshedSession: null,
  };
}

async function optionalFetch<T>(
  label: string,
  fn: () => Promise<T>,
  fallback: T,
  warnings: string[],
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HevyApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
      warnings.push(`${label} unavailable (${err.status}) — check OAuth scopes if needed.`);
      return fallback;
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    warnings.push(`${label} failed: ${message}`);
    return fallback;
  }
}

export async function loadLabSnapshot(options?: {
  workoutLimit?: number;
}): Promise<{ context: HevyServerContext; snapshot: LabSnapshot | null; error?: string }> {
  const context = await getHevyContext();

  if (context.mode === 'disconnected') {
    return { context, snapshot: null };
  }

  if (context.mode === 'demo') {
    return { context, snapshot: buildDemoSnapshot() };
  }

  const client = context.client;
  if (!client) {
    return { context, snapshot: null };
  }

  const workoutLimit = options?.workoutLimit ?? 30;
  const warnings: string[] = [];

  try {
    const [user, workoutCount, workouts, routines, templatesPage, measurementsPage] =
      await Promise.all([
        client.getUserInfo(),
        optionalFetch('workouts/count', () => client.getWorkoutCount(), 0, warnings),
        optionalFetch('workouts', () => client.getRecentWorkouts(workoutLimit), [], warnings),
        optionalFetch('routines', () => client.getAllRoutines(5), [], warnings),
        optionalFetch(
          'exercise_templates',
          () => client.getExerciseTemplates(1, 10),
          { page: 1, page_count: 1, items: [] },
          warnings,
        ),
        optionalFetch(
          'body_measurements',
          () => client.getBodyMeasurements(1, 10),
          { page: 1, page_count: 1, items: [] },
          warnings,
        ),
      ]);

    const snapshot: LabSnapshot = {
      mode: context.mode,
      syncedAt: new Date().toISOString(),
      user,
      workoutCount,
      workouts,
      routines,
      exerciseTemplates: templatesPage.items,
      bodyMeasurements: measurementsPage.items,
      summary: summarizeSnapshot({ workoutCount, workouts, routines }),
      warnings,
    };

    return { context, snapshot };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load Hevy account data.';
    return { context, snapshot: null, error: message };
  }
}
