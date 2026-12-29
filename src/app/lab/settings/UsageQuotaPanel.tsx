'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Card,
  NoteBlock,
  Progress,
  Skeleton,
} from '@rtkelly-labs/design-system';
import { RefreshCw } from 'lucide-react';
import type {
  OperationUsageSnapshot,
  QuotaSubjectTier,
  UserQuotaUsageSummary,
} from '@/lib/quota/guard';
import type { OsmCacheStats } from '@/lib/quota/osmCache';
import {
  CLIENT_ZERO_COST_OPERATIONS,
  PUBLIC_DATA_SOURCES,
  formatMicroUsd,
  type ClientZeroCostOperation,
  type PublicDataSourceEntry,
} from '@/lib/quota/policy';

interface UsageApiPayload {
  summary: UserQuotaUsageSummary;
  osmCache: OsmCacheStats | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseOsmCacheStats(raw: unknown): OsmCacheStats | null {
  if (!isRecord(raw)) return null;
  const hits = Number(raw.hits);
  const misses = Number(raw.misses);
  const entries = Number(raw.entries);
  if (!Number.isFinite(hits) || !Number.isFinite(misses) || !Number.isFinite(entries)) {
    return null;
  }
  return { hits, misses, entries };
}

function isUsageSummary(raw: unknown): raw is UserQuotaUsageSummary {
  if (!isRecord(raw)) return false;
  return (
    isRecord(raw.subject) &&
    typeof raw.subject.id === 'string' &&
    typeof raw.subject.tier === 'string' &&
    typeof raw.userDailyMicroUsd === 'number' &&
    typeof raw.userDailyCapMicroUsd === 'number' &&
    typeof raw.globalDailyMicroUsd === 'number' &&
    typeof raw.globalDailyCapMicroUsd === 'number' &&
    Array.isArray(raw.operations)
  );
}

function parseUsagePayload(raw: unknown): UsageApiPayload | null {
  if (!isRecord(raw)) return null;

  const candidateSummary = isUsageSummary(raw.usage)
    ? raw.usage
    : isUsageSummary(raw.summary)
      ? raw.summary
      : isUsageSummary(raw)
        ? raw
        : null;

  if (!candidateSummary) return null;

  const osmCache =
    parseOsmCacheStats(raw.osmCache) ??
    parseOsmCacheStats(raw.osm_cache) ??
    parseOsmCacheStats(raw.cache) ??
    null;

  return {
    summary: candidateSummary,
    osmCache,
  };
}

function tierBadgeProps(tier: QuotaSubjectTier): {
  label: string;
  accent: 'success' | 'info' | 'quiet';
} {
  switch (tier) {
    case 'authenticated':
      return { label: 'AUTHENTICATED', accent: 'success' };
    case 'demo':
      return { label: 'DEMO', accent: 'info' };
    case 'anonymous':
      return { label: 'ANONYMOUS', accent: 'quiet' };
  }
}

function executionBadgeLabel(execution: PublicDataSourceEntry['execution']): string {
  switch (execution) {
    case 'server-oauth':
      return 'SERVER · OAUTH';
    case 'server-cached':
      return 'SERVER · CACHED';
    case 'client-only':
      return 'CLIENT · $0 SERVER';
  }
}

function budgetPercent(used: number, cap: number): number {
  if (cap <= 0) return used > 0 ? 100 : 0;
  return Math.min(100, Math.max(0, (used / cap) * 100));
}

function budgetAccent(
  pct: number,
  normalAccent: 'success' | 'info',
): 'danger' | 'warning' | 'success' | 'info' {
  if (pct >= 85) return 'danger';
  if (pct >= 60) return 'warning';
  return normalAccent;
}

function remainingToneClass(op: OperationUsageSnapshot): string {
  if (op.remaining === 0) return 'font-semibold text-intent-danger';
  if (op.limit > 0 && op.remaining / op.limit <= 0.25) return 'font-semibold text-intent-warning';
  return 'text-content-primary';
}

export function UsageQuotaPanel() {
  const [data, setData] = useState<UsageApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUsage = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/usage', {
      cache: 'no-store',
      signal,
    });

    if (!response.ok) {
      throw new Error(`GET /api/usage returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    const parsed = parseUsagePayload(payload);
    if (!parsed) {
      throw new Error('Unexpected response format from GET /api/usage');
    }

    return parsed;
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    void (async () => {
      try {
        const parsed = await loadUsage(controller.signal);
        if (!controller.signal.aborted) {
          setData(parsed);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to load usage telemetry.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [loadUsage]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const parsed = await loadUsage();
      setData(parsed);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh usage telemetry.');
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [loadUsage]);

  const summary = data?.summary ?? null;
  const osmCache = data?.osmCache ?? null;

  const userPct = summary
    ? budgetPercent(summary.userDailyMicroUsd, summary.userDailyCapMicroUsd)
    : 0;
  const globalPct = summary
    ? budgetPercent(summary.globalDailyMicroUsd, summary.globalDailyCapMicroUsd)
    : 0;

  const publicSources: readonly PublicDataSourceEntry[] =
    summary?.publicDataSources && summary.publicDataSources.length > 0
      ? summary.publicDataSources
      : PUBLIC_DATA_SOURCES;

  const clientOps: readonly ClientZeroCostOperation[] =
    summary?.clientZeroCostOperations && summary.clientZeroCostOperations.length > 0
      ? summary.clientZeroCostOperations
      : CLIENT_ZERO_COST_OPERATIONS;

  const osmTotalLookups = osmCache ? osmCache.hits + osmCache.misses : 0;
  const osmHitRateLabel =
    osmCache && osmTotalLookups > 0
      ? `${Math.round((osmCache.hits / osmTotalLookups) * 100)}%`
      : '—';

  return (
    <Card
      variant="panel"
      accent="secondary"
      title="Live Per-User Quota, Cost & Public-Data Ledger"
      description="Real-time per-subject rate limits, daily micro-USD spend caps, spatial cache efficiency, and strictly public data provenance."
    >
      <div className="mt-4 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle pb-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            {summary ? (
              <>
                <Badge accent={tierBadgeProps(summary.subject.tier).accent}>
                  {tierBadgeProps(summary.subject.tier).label}
                </Badge>
                <Badge accent={summary.backend === 'upstash' ? 'success' : 'info'}>
                  {summary.backend === 'upstash'
                    ? 'UPSTASH REDIS · GLOBAL'
                    : 'MEMORY · SINGLE INSTANCE'}
                </Badge>
                <span className="text-content-muted">
                  SUBJECT{' '}
                  <code className="text-content-primary">{summary.subject.id}</code>
                </span>
                <span className="text-content-muted tabular-nums">
                  UTC {summary.utcDay}
                </span>
              </>
            ) : (
              <span className="text-content-muted">GET /api/usage</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void handleRefresh();
            }}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 border border-edge-default bg-surface-base px-2.5 py-1 font-mono text-xs font-medium text-content-secondary transition-colors hover:border-edge-strong hover:text-content-primary disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? 'REFRESHING' : 'REFRESH'}</span>
          </button>
        </div>

        {error && (
          <NoteBlock type="warning" title="QUOTA TELEMETRY UNAVAILABLE">
            {error}. Static public-data policy and zero-cost client ledger remain visible below.
          </NoteBlock>
        )}

        {loading && !summary ? (
          <div className="grid gap-4 sm:grid-cols-2" aria-busy="true" aria-label="Loading usage metrics">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : summary ? (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
                  <span className="font-bold uppercase tracking-wider text-content-secondary">
                    Per-User Daily Spend
                  </span>
                  <span className="text-content-primary tabular-nums">
                    {formatMicroUsd(summary.userDailyMicroUsd)} /{' '}
                    {formatMicroUsd(summary.userDailyCapMicroUsd)}
                  </span>
                </div>
                <Progress
                  value={userPct}
                  max={100}
                  label="Per-user daily API spend"
                  hideLabel
                  accent={budgetAccent(userPct, 'success')}
                />
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-content-muted tabular-nums">
                  <span>{summary.subject.label}</span>
                  <span>
                    {formatMicroUsd(summary.userDailyRemainingMicroUsd)} remaining
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
                  <span className="font-bold uppercase tracking-wider text-content-secondary">
                    Global Daily Circuit Breaker
                  </span>
                  <span className="text-content-primary tabular-nums">
                    {formatMicroUsd(summary.globalDailyMicroUsd)} /{' '}
                    {formatMicroUsd(summary.globalDailyCapMicroUsd)}
                  </span>
                </div>
                <Progress
                  value={globalPct}
                  max={100}
                  label="Global daily API circuit breaker spend"
                  hideLabel
                  accent={budgetAccent(globalPct, 'info')}
                />
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-content-muted tabular-nums">
                  <span>All subjects combined (UTC day)</span>
                  <span>
                    {formatMicroUsd(summary.globalDailyRemainingMicroUsd)} headroom
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-edge-subtle bg-surface-sunken px-3 py-2.5 font-mono text-xs">
              <div className="flex flex-col gap-0.5">
                <span className="font-bold uppercase tracking-wider text-content-primary">
                  Overpass Public OSM Spatial Cache
                </span>
                <span className="text-content-muted">
                  ~110m coordinate grid · 15m TTL · repeat lookups cost $0 upstream
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 tabular-nums">
                <div>
                  <span className="text-content-muted">HITS </span>
                  <span className="font-bold text-content-primary">
                    {osmCache ? osmCache.hits : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-content-muted">MISSES </span>
                  <span className="font-bold text-content-primary">
                    {osmCache ? osmCache.misses : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-content-muted">HIT RATE </span>
                  <span className="font-bold text-content-primary">{osmHitRateLabel}</span>
                </div>
                <div>
                  <span className="text-content-muted">110m CELLS </span>
                  <span className="font-bold text-content-primary">
                    {osmCache ? `${osmCache.entries} / 250` : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-content-secondary">
                  Per-Route Rate Limits &amp; Unit Micro-Costs
                </h3>
                <span className="font-mono text-xs text-content-muted">
                  15-minute sliding window · tier-adjusted limits
                </span>
              </div>

              <div className="overflow-x-auto border-y border-edge-subtle">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-edge-default bg-surface-sunken text-content-muted">
                      <th scope="col" className="py-2 pr-4 pl-2 font-bold uppercase">
                        Operation
                      </th>
                      <th scope="col" className="px-4 py-2 font-bold uppercase">
                        Route
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-bold uppercase">
                        15m Remaining
                      </th>
                      <th scope="col" className="py-2 pr-2 pl-4 text-right font-bold uppercase">
                        Unit Cost
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-edge-subtle">
                    {summary.operations.map((op) => (
                      <tr key={op.operation}>
                        <td className="py-2 pr-4 pl-2">
                          <div className="font-sans text-xs font-medium text-content-primary">
                            {op.label}
                          </div>
                          <div className="font-mono text-xs text-content-muted">
                            {op.operation}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-content-secondary">
                          <code>{op.route}</code>
                        </td>
                        <td
                          className={`px-4 py-2 text-right tabular-nums ${remainingToneClass(op)}`}
                        >
                          {op.remaining} / {op.limit}
                        </td>
                        <td className="py-2 pr-2 pl-4 text-right text-content-primary tabular-nums">
                          {formatMicroUsd(op.unitMicroUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}

        <div className="grid gap-6 border-t border-edge-subtle pt-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-content-secondary">
                Strictly Public Data Sources
              </h3>
              <Badge accent="success">PUBLIC ONLY</Badge>
            </div>
            <ul className="divide-y divide-edge-subtle border-y border-edge-subtle">
              {publicSources.map((source) => (
                <li key={source.id} className="flex flex-col gap-1 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-content-primary">
                      {source.name}
                    </span>
                    <Badge
                      accent={source.execution === 'client-only' ? 'info' : 'quiet'}
                    >
                      {executionBadgeLabel(source.execution)}
                    </Badge>
                  </div>
                  <p className="text-xs text-content-secondary">{source.scope}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-content-muted">
                    <span>{source.rateLimitPolicy}</span>
                    <span>{source.attribution}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-content-secondary">
                Client-Side $0 Server Compute Ledger
              </h3>
              <Badge accent="info">$0.0000 / CALL</Badge>
            </div>
            <ul className="divide-y divide-edge-subtle border-y border-edge-subtle">
              {clientOps.map((op) => (
                <li
                  key={op.id}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-content-primary">
                      {op.label}
                    </span>
                    <span className="text-xs text-content-secondary">
                      {op.description}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold text-content-primary tabular-nums">
                    {formatMicroUsd(op.serverCostMicroUsd)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Card>
  );
}
