import { HEVY_API_BASE_URL } from '@/lib/auth/config';
import type {
  CreateRoutineInput,
  HevyBodyMeasurement,
  HevyExerciseHistoryEntry,
  HevyExerciseTemplate,
  HevyRoutine,
  HevyRoutineFolder,
  HevyUserInfo,
  HevyWorkout,
  HevyWorkoutEvent,
} from './types';

export type HevyAuth =
  | { kind: 'oauth'; accessToken: string }
  | { kind: 'api-key'; apiKey: string };

export interface HevyClientOptions {
  auth: HevyAuth;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class HevyApiError extends Error {
  readonly status: number;
  readonly path: string;
  readonly responseBody: string;

  constructor(status: number, path: string, responseBody: string) {
    super(`Hevy API ${status} on ${path}`);
    this.name = 'HevyApiError';
    this.status = status;
    this.path = path;
    this.responseBody = responseBody;
  }
}

interface PagedPayload<T> {
  page: number;
  page_count: number;
  items: T[];
}

const MAX_PAGE_SIZE = 10;

export function clampPageSize(pageSize: number): number {
  return Math.min(Math.max(Math.trunc(pageSize), 1), MAX_PAGE_SIZE);
}

export class HevyClient {
  private readonly auth: HevyAuth;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: HevyClientOptions) {
    this.auth = options.auth;
    this.baseUrl = (options.baseUrl ?? HEVY_API_BASE_URL).replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async getUserInfo(): Promise<HevyUserInfo> {
    const payload = await this.request<{ data?: HevyUserInfo } & Partial<HevyUserInfo>>('/user/info');
    if (payload.data) {
      return payload.data;
    }
    return {
      id: payload.id ?? 'unknown',
      name: payload.name ?? payload.username ?? 'Hevy User',
      url: payload.url,
      username: payload.username,
    };
  }

  async getWorkoutCount(): Promise<number> {
    const payload = await this.request<{ workout_count?: number }>('/workouts/count');
    return payload.workout_count ?? 0;
  }

  async getWorkouts(page = 1, pageSize = MAX_PAGE_SIZE): Promise<PagedPayload<HevyWorkout>> {
    const payload = await this.request<{
      page?: number;
      page_count?: number;
      workouts?: HevyWorkout[];
    }>(`/workouts?page=${page}&pageSize=${clampPageSize(pageSize)}`);

    return {
      page: payload.page ?? page,
      page_count: payload.page_count ?? 1,
      items: payload.workouts ?? [],
    };
  }

  async getRecentWorkouts(limit = 30): Promise<HevyWorkout[]> {
    const items: HevyWorkout[] = [];
    const maxPages = Math.max(1, Math.ceil(limit / MAX_PAGE_SIZE));
    for (let page = 1; page <= maxPages; page++) {
      const result = await this.getWorkouts(page, MAX_PAGE_SIZE);
      items.push(...result.items);
      if (page >= result.page_count || items.length >= limit) {
        break;
      }
    }
    return items.slice(0, limit);
  }

  async getWorkout(workoutId: string): Promise<HevyWorkout> {
    return this.request<HevyWorkout>(`/workouts/${encodeURIComponent(workoutId)}`);
  }

  async getWorkoutEvents(
    page = 1,
    pageSize = MAX_PAGE_SIZE,
    since?: string,
  ): Promise<PagedPayload<HevyWorkoutEvent>> {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(clampPageSize(pageSize)),
    });
    if (since) {
      params.set('since', since);
    }
    const payload = await this.request<{
      page?: number;
      page_count?: number;
      events?: HevyWorkoutEvent[];
    }>(`/workouts/events?${params.toString()}`);

    return {
      page: payload.page ?? page,
      page_count: payload.page_count ?? 1,
      items: payload.events ?? [],
    };
  }

  async getRoutines(page = 1, pageSize = MAX_PAGE_SIZE): Promise<PagedPayload<HevyRoutine>> {
    const payload = await this.request<{
      page?: number;
      page_count?: number;
      routines?: HevyRoutine[];
    }>(`/routines?page=${page}&pageSize=${clampPageSize(pageSize)}`);

    return {
      page: payload.page ?? page,
      page_count: payload.page_count ?? 1,
      items: payload.routines ?? [],
    };
  }

  async getAllRoutines(maxPages = 5): Promise<HevyRoutine[]> {
    const routines: HevyRoutine[] = [];
    for (let page = 1; page <= maxPages; page++) {
      const result = await this.getRoutines(page, MAX_PAGE_SIZE);
      routines.push(...result.items);
      if (page >= result.page_count) {
        break;
      }
    }
    return routines;
  }

  async getRoutine(routineId: string): Promise<HevyRoutine> {
    const payload = await this.request<{ routine?: HevyRoutine } & Partial<HevyRoutine>>(
      `/routines/${encodeURIComponent(routineId)}`,
    );
    return (payload.routine ?? payload) as HevyRoutine;
  }

  async createRoutine(input: CreateRoutineInput): Promise<HevyRoutine> {
    const payload = await this.request<{ routine?: HevyRoutine[] | HevyRoutine }>('/routines', {
      method: 'POST',
      body: JSON.stringify({ routine: input }),
    });
    if (Array.isArray(payload.routine) && payload.routine[0]) {
      return payload.routine[0];
    }
    return (payload.routine ?? payload) as HevyRoutine;
  }

  async updateRoutine(routineId: string, input: CreateRoutineInput): Promise<HevyRoutine> {
    const payload = await this.request<{ routine?: HevyRoutine[] | HevyRoutine }>(
      `/routines/${encodeURIComponent(routineId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ routine: input }),
      },
    );
    if (Array.isArray(payload.routine) && payload.routine[0]) {
      return payload.routine[0];
    }
    return (payload.routine ?? payload) as HevyRoutine;
  }

  async getRoutineFolders(
    page = 1,
    pageSize = MAX_PAGE_SIZE,
  ): Promise<PagedPayload<HevyRoutineFolder>> {
    const payload = await this.request<{
      page?: number;
      page_count?: number;
      routine_folders?: HevyRoutineFolder[];
    }>(`/routine_folders?page=${page}&pageSize=${clampPageSize(pageSize)}`);

    return {
      page: payload.page ?? page,
      page_count: payload.page_count ?? 1,
      items: payload.routine_folders ?? [],
    };
  }

  async getExerciseTemplates(
    page = 1,
    pageSize = MAX_PAGE_SIZE,
  ): Promise<PagedPayload<HevyExerciseTemplate>> {
    const payload = await this.request<{
      page?: number;
      page_count?: number;
      exercise_templates?: HevyExerciseTemplate[];
    }>(`/exercise_templates?page=${page}&pageSize=${clampPageSize(pageSize)}`);

    return {
      page: payload.page ?? page,
      page_count: payload.page_count ?? 1,
      items: payload.exercise_templates ?? [],
    };
  }

  async getExerciseHistory(exerciseTemplateId: string): Promise<HevyExerciseHistoryEntry[]> {
    const payload = await this.request<{ exercise_history?: HevyExerciseHistoryEntry[] }>(
      `/exercise_history/${encodeURIComponent(exerciseTemplateId)}`,
    );
    return payload.exercise_history ?? [];
  }

  async getBodyMeasurements(
    page = 1,
    pageSize = MAX_PAGE_SIZE,
  ): Promise<PagedPayload<HevyBodyMeasurement>> {
    const payload = await this.request<{
      page?: number;
      page_count?: number;
      body_measurements?: HevyBodyMeasurement[];
    }>(`/body_measurements?page=${page}&pageSize=${clampPageSize(pageSize)}`);

    return {
      page: payload.page ?? page,
      page_count: payload.page_count ?? 1,
      items: payload.body_measurements ?? [],
    };
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers);
    headers.set('Accept', 'application/json');
    if (init?.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.auth.kind === 'oauth') {
      headers.set('Authorization', `Bearer ${this.auth.accessToken}`);
    } else {
      headers.set('api-key', this.auth.apiKey);
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    });

    if (!response.ok) {
      const body = await response.text();
      throw new HevyApiError(response.status, path, body);
    }

    return (await response.json()) as T;
  }
}
