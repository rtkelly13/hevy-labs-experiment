import { describe, expect, it } from 'vitest';
import { clampPageSize, HevyApiError, HevyClient } from '@/lib/hevy/client';

describe('HevyClient', () => {
  it('clamps pageSize between 1 and 10', () => {
    expect(clampPageSize(0)).toBe(1);
    expect(clampPageSize(-5)).toBe(1);
    expect(clampPageSize(5)).toBe(5);
    expect(clampPageSize(50)).toBe(10);
  });

  it('sends Bearer authorization header in OAuth mode and unwraps user/info', async () => {
    let seenAuth: string | null = null;
    const client = new HevyClient({
      auth: { kind: 'oauth', accessToken: 'oauth_token_123' },
      fetchImpl: async (_url, init) => {
        seenAuth = new Headers(init?.headers).get('Authorization');
        return new Response(
          JSON.stringify({ data: { id: 'u1', name: 'Test Athlete', username: 'athlete' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });

    const user = await client.getUserInfo();
    expect(seenAuth).toBe('Bearer oauth_token_123');
    expect(user).toEqual({ id: 'u1', name: 'Test Athlete', username: 'athlete' });
  });

  it('sends api-key header in api-key mode and paginates getRecentWorkouts', async () => {
    const requestedUrls: string[] = [];
    let seenApiKey: string | null = null;

    const client = new HevyClient({
      auth: { kind: 'api-key', apiKey: 'personal_key_999' },
      fetchImpl: async (input, init) => {
        const url = String(input);
        requestedUrls.push(url);
        seenApiKey = new Headers(init?.headers).get('api-key');

        const page = Number(new URL(url).searchParams.get('page'));
        return new Response(
          JSON.stringify({
            page,
            page_count: 2,
            workouts: Array.from({ length: 10 }, (_, idx) => ({
              id: `w-${page}-${idx}`,
              title: `Session ${page}-${idx}`,
              start_time: '2026-12-20T10:00:00Z',
              end_time: '2026-12-20T11:00:00Z',
              exercises: [],
            })),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });

    const workouts = await client.getRecentWorkouts(15);
    expect(seenApiKey).toBe('personal_key_999');
    expect(requestedUrls).toHaveLength(2);
    expect(workouts).toHaveLength(15);
    expect(workouts[0]?.id).toBe('w-1-0');
    expect(workouts[14]?.id).toBe('w-2-4');
  });

  it('throws HevyApiError on non-OK responses', async () => {
    const client = new HevyClient({
      auth: { kind: 'oauth', accessToken: 'bad' },
      fetchImpl: async () => new Response('unauthorized', { status: 401 }),
    });

    await expect(client.getWorkoutCount()).rejects.toBeInstanceOf(HevyApiError);
  });
});
