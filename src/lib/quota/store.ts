export type QuotaBackendKind = 'upstash' | 'memory';

export interface QuotaIncrementResult {
  total: number;
  ttlSeconds: number;
}

export interface QuotaStore {
  readonly backend: QuotaBackendKind;
  incrementBy(key: string, amount: number, ttlSeconds: number): Promise<QuotaIncrementResult>;
  getNumber(key: string): Promise<number>;
}

interface MemoryQuotaEntry {
  value: number;
  expiresAtMs: number;
}

const MAX_MEMORY_KEYS = 5_000;
const UPSTASH_TIMEOUT_MS = 3_000;

declare global {
  var __hevyLabsQuotaMemory: Map<string, MemoryQuotaEntry> | undefined;
}

function getMemoryMap(): Map<string, MemoryQuotaEntry> {
  if (!globalThis.__hevyLabsQuotaMemory) {
    globalThis.__hevyLabsQuotaMemory = new Map<string, MemoryQuotaEntry>();
  }
  return globalThis.__hevyLabsQuotaMemory;
}

function pruneExpiredKeys(map: Map<string, MemoryQuotaEntry>, nowMs: number): void {
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      map.delete(key);
    }
  }
}

export class MemoryQuotaStore implements QuotaStore {
  readonly backend: QuotaBackendKind = 'memory';

  private readonly nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  async incrementBy(
    key: string,
    amount: number,
    ttlSeconds: number,
  ): Promise<QuotaIncrementResult> {
    const nowMs = this.nowFn();
    const map = getMemoryMap();
    const safeTtlSeconds = Math.max(1, Math.trunc(ttlSeconds));

    const existing = map.get(key);
    if (existing && existing.expiresAtMs > nowMs) {
      existing.value += amount;
      const remainingTtl = Math.max(1, Math.ceil((existing.expiresAtMs - nowMs) / 1_000));
      return { total: existing.value, ttlSeconds: remainingTtl };
    }

    if (existing) {
      map.delete(key);
    }

    if (map.size >= MAX_MEMORY_KEYS) {
      pruneExpiredKeys(map, nowMs);
      while (map.size >= MAX_MEMORY_KEYS) {
        const oldestKey = map.keys().next().value;
        if (oldestKey === undefined) break;
        map.delete(oldestKey);
      }
    }

    const expiresAtMs = nowMs + safeTtlSeconds * 1_000;
    map.set(key, { value: amount, expiresAtMs });
    return { total: amount, ttlSeconds: safeTtlSeconds };
  }

  async getNumber(key: string): Promise<number> {
    const nowMs = this.nowFn();
    const map = getMemoryMap();
    const entry = map.get(key);
    if (!entry) return 0;

    if (entry.expiresAtMs <= nowMs) {
      map.delete(key);
      return 0;
    }

    return entry.value;
  }
}

interface UpstashPipelineItem {
  result?: unknown;
  error?: string;
}

export class UpstashRestQuotaStore implements QuotaStore {
  readonly backend: QuotaBackendKind = 'upstash';

  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly fallback: MemoryQuotaStore;
  private loggedFallback = false;

  constructor(url: string, token: string, fetchImpl: typeof fetch = fetch) {
    this.baseUrl = url.replace(/\/+$/, '');
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.fallback = new MemoryQuotaStore();
  }

  private logFallbackOnce(err: unknown): void {
    if (this.loggedFallback) return;
    this.loggedFallback = true;
    const message = err instanceof Error ? err.message : String(err);
    console.warn(
      `[quota] Upstash Redis REST call failed (${message}); falling back to in-memory quota store.`,
    );
  }

  private async runPipeline(commands: ReadonlyArray<ReadonlyArray<string | number>>): Promise<UpstashPipelineItem[]> {
    const response = await this.fetchImpl(`${this.baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Upstash REST returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || payload.length < commands.length) {
      throw new Error('Upstash REST returned an unexpected pipeline payload');
    }

    const items = payload as UpstashPipelineItem[];
    for (const item of items) {
      if (item && typeof item.error === 'string' && item.error.length > 0) {
        throw new Error(`Upstash Redis error: ${item.error}`);
      }
    }
    return items;
  }

  async incrementBy(
    key: string,
    amount: number,
    ttlSeconds: number,
  ): Promise<QuotaIncrementResult> {
    const safeTtlSeconds = Math.max(1, Math.trunc(ttlSeconds));
    try {
      const items = await this.runPipeline([
        ['INCRBY', key, amount],
        ['EXPIRE', key, safeTtlSeconds, 'NX'],
        ['TTL', key],
      ]);

      const rawTotal = Number(items[0]?.result);
      if (!Number.isFinite(rawTotal)) {
        throw new Error('Upstash INCRBY returned a non-numeric result');
      }

      const rawTtl = Number(items[2]?.result);
      const resolvedTtl =
        Number.isFinite(rawTtl) && rawTtl > 0 ? Math.trunc(rawTtl) : safeTtlSeconds;

      return { total: rawTotal, ttlSeconds: resolvedTtl };
    } catch (err) {
      this.logFallbackOnce(err);
      return this.fallback.incrementBy(key, amount, safeTtlSeconds);
    }
  }

  async getNumber(key: string): Promise<number> {
    try {
      const items = await this.runPipeline([['GET', key]]);
      const raw = items[0]?.result;
      if (raw === null || raw === undefined) return 0;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    } catch (err) {
      this.logFallbackOnce(err);
      return this.fallback.getNumber(key);
    }
  }
}

let cachedUpstashConfigKey: string | null = null;
let cachedUpstashStore: UpstashRestQuotaStore | null = null;
const defaultMemoryStore = new MemoryQuotaStore();

function readUpstashCredentials(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function getQuotaBackendKind(): QuotaBackendKind {
  return readUpstashCredentials() ? 'upstash' : 'memory';
}

export function getQuotaStore(): QuotaStore {
  const creds = readUpstashCredentials();
  if (!creds) {
    return defaultMemoryStore;
  }

  const configKey = `${creds.url}|${creds.token}`;
  if (cachedUpstashStore && cachedUpstashConfigKey === configKey) {
    return cachedUpstashStore;
  }

  cachedUpstashConfigKey = configKey;
  cachedUpstashStore = new UpstashRestQuotaStore(creds.url, creds.token);
  return cachedUpstashStore;
}

export function resetMemoryQuotaStoreForTests(): void {
  globalThis.__hevyLabsQuotaMemory?.clear();
  cachedUpstashConfigKey = null;
  cachedUpstashStore = null;
}
