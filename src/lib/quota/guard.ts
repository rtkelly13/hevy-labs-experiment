import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  CLIENT_ZERO_COST_OPERATIONS,
  PUBLIC_DATA_SOURCES,
  QUOTA_POLICIES,
  formatMicroUsd,
  getQuotaBudgetConfig,
  type ClientZeroCostOperation,
  type MeteredOperation,
  type PublicDataSourceEntry,
} from './policy';
import { getQuotaStore, type QuotaBackendKind, type QuotaStore } from './store';

export type QuotaSubjectTier = 'authenticated' | 'demo' | 'anonymous';
export type QuotaConnectionMode = 'oauth' | 'api-key' | 'demo' | 'disconnected';
export type QuotaDenialReason = 'rate_limit' | 'user_cost_cap' | 'global_cost_cap';

export interface QuotaSubject {
  id: string;
  tier: QuotaSubjectTier;
  label: string;
}

export interface ResolveQuotaSubjectOptions {
  userId?: string | null;
  mode?: QuotaConnectionMode;
}

export interface EnforceQuotaOptions extends ResolveQuotaSubjectOptions {
  store?: QuotaStore;
  nowMs?: number;
}

export type QuotaCheckResult =
  | {
      allowed: true;
      subject: QuotaSubject;
      headers: Record<string, string>;
      remaining: number;
      limit: number;
      resetEpochSec: number;
      userDailyMicroUsd: number;
      userDailyCapMicroUsd: number;
      globalDailyMicroUsd: number;
      globalDailyCapMicroUsd: number;
      backend: QuotaBackendKind;
    }
  | {
      allowed: false;
      status: 429;
      reason: QuotaDenialReason;
      message: string;
      retryAfterSeconds: number;
      subject: QuotaSubject;
      headers: Record<string, string>;
      response: NextResponse;
    };

export interface OperationUsageSnapshot {
  operation: MeteredOperation;
  label: string;
  route: string;
  windowSeconds: number;
  limit: number;
  used: number;
  remaining: number;
  resetEpochSec: number;
  unitMicroUsd: number;
  unitFormatted: string;
  dataSource: string;
}

export interface UserQuotaUsageSummary {
  subject: QuotaSubject;
  backend: QuotaBackendKind;
  utcDay: string;
  generatedAt: string;
  userDailyMicroUsd: number;
  userDailyCapMicroUsd: number;
  userDailyRemainingMicroUsd: number;
  userDailyFormatted: string;
  userDailyCapFormatted: string;
  globalDailyMicroUsd: number;
  globalDailyCapMicroUsd: number;
  globalDailyRemainingMicroUsd: number;
  globalDailyFormatted: string;
  globalDailyCapFormatted: string;
  operations: OperationUsageSnapshot[];
  clientZeroCostOperations: readonly ClientZeroCostOperation[];
  publicDataSources: readonly PublicDataSourceEntry[];
}

function hashIdentity(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex').slice(0, 16);
}

function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstHop = forwardedFor.split(',')[0]?.trim();
    if (firstHop) return firstHop;
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'local';
}

export function resolveQuotaSubject(
  request: Request,
  opts?: ResolveQuotaSubjectOptions,
): QuotaSubject {
  const clientIp = extractClientIp(request);
  const trimmedUserId = opts?.userId?.trim() || null;
  const mode = opts?.mode;

  const isAuthenticated =
    mode === 'oauth' ||
    mode === 'api-key' ||
    (trimmedUserId !== null && mode !== 'demo' && mode !== 'disconnected');

  if (isAuthenticated) {
    const seed = trimmedUserId
      ? `user:${trimmedUserId}`
      : mode === 'api-key'
        ? `apikey:${clientIp}`
        : `auth:${clientIp}`;
    return {
      id: `u_${hashIdentity(seed)}`,
      tier: 'authenticated',
      label: mode === 'api-key' ? 'Authenticated (API Key)' : 'Authenticated (Hevy OAuth)',
    };
  }

  if (mode === 'demo') {
    return {
      id: `d_${hashIdentity(`demo:${clientIp}`)}`,
      tier: 'demo',
      label: 'Judge Demo Session',
    };
  }

  return {
    id: `a_${hashIdentity(`anon:${clientIp}`)}`,
    tier: 'anonymous',
    label: 'Anonymous Visitor',
  };
}

function formatUtcDay(nowMs: number): { utcDay: string; dayRemainingSec: number } {
  const date = new Date(nowMs);
  const utcDay = date.toISOString().slice(0, 10);
  const nextMidnightMs = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
  );
  const dayRemainingSec = Math.max(1, Math.ceil((nextMidnightMs - nowMs) / 1_000));
  return { utcDay, dayRemainingSec };
}

function buildRateLimitKey(
  operation: MeteredOperation,
  subjectId: string,
  windowBucket: number,
): string {
  return `quota:rl:${operation}:${subjectId}:${windowBucket}`;
}

function buildUserCostKey(subjectId: string, utcDay: string): string {
  return `quota:cost:user:${subjectId}:${utcDay}`;
}

function buildGlobalCostKey(utcDay: string): string {
  return `quota:cost:global:${utcDay}`;
}

function toUsdHeaderValue(microUsd: number): string {
  return (Math.max(0, microUsd) / 1_000_000).toFixed(6);
}

function buildQuotaHeaders(params: {
  limit: number;
  remaining: number;
  resetEpochSec: number;
  userDailyMicroUsd: number;
  userDailyCapMicroUsd: number;
  backend: QuotaBackendKind;
  retryAfterSeconds?: number;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(params.limit),
    'X-RateLimit-Remaining': String(Math.max(0, params.remaining)),
    'X-RateLimit-Reset': String(params.resetEpochSec),
    'X-User-Cost-Usd': toUsdHeaderValue(params.userDailyMicroUsd),
    'X-User-Budget-Remaining-Usd': toUsdHeaderValue(
      Math.max(0, params.userDailyCapMicroUsd - params.userDailyMicroUsd),
    ),
    'X-Quota-Backend': params.backend,
  };

  if (params.retryAfterSeconds !== undefined) {
    headers['Retry-After'] = String(Math.max(1, Math.trunc(params.retryAfterSeconds)));
  }

  return headers;
}

function buildDeniedResult(params: {
  reason: QuotaDenialReason;
  message: string;
  retryAfterSeconds: number;
  operation: MeteredOperation;
  unitMicroUsd: number;
  subject: QuotaSubject;
  limit: number;
  remaining: number;
  resetEpochSec: number;
  userDailyMicroUsd: number;
  userDailyCapMicroUsd: number;
  globalDailyMicroUsd: number;
  globalDailyCapMicroUsd: number;
  backend: QuotaBackendKind;
}): Extract<QuotaCheckResult, { allowed: false }> {
  const retryAfterSeconds = Math.max(1, Math.trunc(params.retryAfterSeconds));
  const headers = buildQuotaHeaders({
    limit: params.limit,
    remaining: params.remaining,
    resetEpochSec: params.resetEpochSec,
    userDailyMicroUsd: params.userDailyMicroUsd,
    userDailyCapMicroUsd: params.userDailyCapMicroUsd,
    backend: params.backend,
    retryAfterSeconds,
  });

  const response = NextResponse.json(
    {
      ok: false,
      error: params.message,
      code: params.reason,
      retryAfterSeconds,
      cost: {
        operation: params.operation,
        unitMicroUsd: params.unitMicroUsd,
        unitFormatted: formatMicroUsd(params.unitMicroUsd),
        userDailyMicroUsd: params.userDailyMicroUsd,
        userDailyCapMicroUsd: params.userDailyCapMicroUsd,
        userDailyFormatted: formatMicroUsd(params.userDailyMicroUsd),
        userDailyCapFormatted: formatMicroUsd(params.userDailyCapMicroUsd),
        globalDailyMicroUsd: params.globalDailyMicroUsd,
        globalDailyCapMicroUsd: params.globalDailyCapMicroUsd,
        globalDailyFormatted: formatMicroUsd(params.globalDailyMicroUsd),
        globalDailyCapFormatted: formatMicroUsd(params.globalDailyCapMicroUsd),
      },
    },
    {
      status: 429,
      headers: {
        ...headers,
        'Cache-Control': 'no-store',
      },
    },
  );

  return {
    allowed: false,
    status: 429,
    reason: params.reason,
    message: params.message,
    retryAfterSeconds,
    subject: params.subject,
    headers,
    response,
  };
}

export async function enforceApiQuota(
  request: Request,
  operation: MeteredOperation,
  opts?: EnforceQuotaOptions,
): Promise<QuotaCheckResult> {
  const nowMs = opts?.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1_000);
  const store = opts?.store ?? getQuotaStore();
  const policy = QUOTA_POLICIES[operation];
  const budget = getQuotaBudgetConfig();
  const subject = resolveQuotaSubject(request, {
    userId: opts?.userId,
    mode: opts?.mode,
  });

  const limit =
    subject.tier === 'authenticated' ? policy.maxRequestsAuth : policy.maxRequestsAnon;
  const userDailyCapMicroUsd =
    subject.tier === 'authenticated'
      ? budget.authDailyCapMicroUsd
      : budget.anonDailyCapMicroUsd;
  const globalDailyCapMicroUsd = budget.globalDailyCapMicroUsd;

  const windowBucket = Math.floor(nowSec / policy.windowSeconds);
  const resetEpochSec = (windowBucket + 1) * policy.windowSeconds;
  const windowRetryAfterSec = Math.max(1, resetEpochSec - nowSec);
  const { utcDay, dayRemainingSec } = formatUtcDay(nowMs);

  const rateKey = buildRateLimitKey(operation, subject.id, windowBucket);
  const userCostKey = buildUserCostKey(subject.id, utcDay);
  const globalCostKey = buildGlobalCostKey(utcDay);

  const [currentUserMicroUsd, currentGlobalMicroUsd] = await Promise.all([
    store.getNumber(userCostKey),
    store.getNumber(globalCostKey),
  ]);

  if (currentGlobalMicroUsd + policy.unitMicroUsd > globalDailyCapMicroUsd) {
    const currentReqCount = await store.getNumber(rateKey);
    return buildDeniedResult({
      reason: 'global_cost_cap',
      message: `Global daily API budget cap (${formatMicroUsd(globalDailyCapMicroUsd)}) reached. Please retry after UTC midnight or use local Judge Demo / client-side tools.`,
      retryAfterSeconds: dayRemainingSec,
      operation,
      unitMicroUsd: policy.unitMicroUsd,
      subject,
      limit,
      remaining: Math.max(0, limit - currentReqCount),
      resetEpochSec,
      userDailyMicroUsd: currentUserMicroUsd,
      userDailyCapMicroUsd,
      globalDailyMicroUsd: currentGlobalMicroUsd,
      globalDailyCapMicroUsd,
      backend: store.backend,
    });
  }

  if (currentUserMicroUsd + policy.unitMicroUsd > userDailyCapMicroUsd) {
    const currentReqCount = await store.getNumber(rateKey);
    return buildDeniedResult({
      reason: 'user_cost_cap',
      message: `Daily per-user API cost cap (${formatMicroUsd(userDailyCapMicroUsd)}) reached for ${subject.label}. Please retry after UTC midnight.`,
      retryAfterSeconds: dayRemainingSec,
      operation,
      unitMicroUsd: policy.unitMicroUsd,
      subject,
      limit,
      remaining: Math.max(0, limit - currentReqCount),
      resetEpochSec,
      userDailyMicroUsd: currentUserMicroUsd,
      userDailyCapMicroUsd,
      globalDailyMicroUsd: currentGlobalMicroUsd,
      globalDailyCapMicroUsd,
      backend: store.backend,
    });
  }

  const rateResult = await store.incrementBy(rateKey, 1, windowRetryAfterSec + 5);
  if (rateResult.total > limit) {
    return buildDeniedResult({
      reason: 'rate_limit',
      message: `Rate limit exceeded for ${policy.label} (${limit} requests per ${Math.round(policy.windowSeconds / 60)} minutes). Retry in ${windowRetryAfterSec}s.`,
      retryAfterSeconds: windowRetryAfterSec,
      operation,
      unitMicroUsd: policy.unitMicroUsd,
      subject,
      limit,
      remaining: 0,
      resetEpochSec,
      userDailyMicroUsd: currentUserMicroUsd,
      userDailyCapMicroUsd,
      globalDailyMicroUsd: currentGlobalMicroUsd,
      globalDailyCapMicroUsd,
      backend: store.backend,
    });
  }

  const [userCostResult, globalCostResult] = await Promise.all([
    store.incrementBy(userCostKey, policy.unitMicroUsd, dayRemainingSec + 60),
    store.incrementBy(globalCostKey, policy.unitMicroUsd, dayRemainingSec + 60),
  ]);

  const remaining = Math.max(0, limit - rateResult.total);

  if (globalCostResult.total > globalDailyCapMicroUsd) {
    return buildDeniedResult({
      reason: 'global_cost_cap',
      message: `Global daily API budget cap (${formatMicroUsd(globalDailyCapMicroUsd)}) reached. Please retry after UTC midnight.`,
      retryAfterSeconds: dayRemainingSec,
      operation,
      unitMicroUsd: policy.unitMicroUsd,
      subject,
      limit,
      remaining,
      resetEpochSec,
      userDailyMicroUsd: userCostResult.total,
      userDailyCapMicroUsd,
      globalDailyMicroUsd: globalCostResult.total,
      globalDailyCapMicroUsd,
      backend: store.backend,
    });
  }

  if (userCostResult.total > userDailyCapMicroUsd) {
    return buildDeniedResult({
      reason: 'user_cost_cap',
      message: `Daily per-user API cost cap (${formatMicroUsd(userDailyCapMicroUsd)}) reached for ${subject.label}. Please retry after UTC midnight.`,
      retryAfterSeconds: dayRemainingSec,
      operation,
      unitMicroUsd: policy.unitMicroUsd,
      subject,
      limit,
      remaining,
      resetEpochSec,
      userDailyMicroUsd: userCostResult.total,
      userDailyCapMicroUsd,
      globalDailyMicroUsd: globalCostResult.total,
      globalDailyCapMicroUsd,
      backend: store.backend,
    });
  }

  const headers = buildQuotaHeaders({
    limit,
    remaining,
    resetEpochSec,
    userDailyMicroUsd: userCostResult.total,
    userDailyCapMicroUsd,
    backend: store.backend,
  });

  return {
    allowed: true,
    subject,
    headers,
    remaining,
    limit,
    resetEpochSec,
    userDailyMicroUsd: userCostResult.total,
    userDailyCapMicroUsd,
    globalDailyMicroUsd: globalCostResult.total,
    globalDailyCapMicroUsd,
    backend: store.backend,
  };
}

export function attachQuotaHeaders(
  response: NextResponse,
  headers: Record<string, string>,
): NextResponse {
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export async function getUserQuotaUsageSummary(
  request: Request,
  opts?: EnforceQuotaOptions,
): Promise<UserQuotaUsageSummary> {
  const nowMs = opts?.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1_000);
  const store = opts?.store ?? getQuotaStore();
  const budget = getQuotaBudgetConfig();
  const subject = resolveQuotaSubject(request, {
    userId: opts?.userId,
    mode: opts?.mode,
  });

  const userDailyCapMicroUsd =
    subject.tier === 'authenticated'
      ? budget.authDailyCapMicroUsd
      : budget.anonDailyCapMicroUsd;
  const globalDailyCapMicroUsd = budget.globalDailyCapMicroUsd;
  const { utcDay } = formatUtcDay(nowMs);

  const policyEntries = Object.values(QUOTA_POLICIES);

  const [userDailyMicroUsd, globalDailyMicroUsd, ...opCounts] = await Promise.all([
    store.getNumber(buildUserCostKey(subject.id, utcDay)),
    store.getNumber(buildGlobalCostKey(utcDay)),
    ...policyEntries.map((policy) => {
      const bucket = Math.floor(nowSec / policy.windowSeconds);
      return store.getNumber(buildRateLimitKey(policy.operation, subject.id, bucket));
    }),
  ]);

  const operations: OperationUsageSnapshot[] = policyEntries.map((policy, idx) => {
    const limit =
      subject.tier === 'authenticated' ? policy.maxRequestsAuth : policy.maxRequestsAnon;
    const used = opCounts[idx] ?? 0;
    const bucket = Math.floor(nowSec / policy.windowSeconds);
    return {
      operation: policy.operation,
      label: policy.label,
      route: policy.route,
      windowSeconds: policy.windowSeconds,
      limit,
      used,
      remaining: Math.max(0, limit - used),
      resetEpochSec: (bucket + 1) * policy.windowSeconds,
      unitMicroUsd: policy.unitMicroUsd,
      unitFormatted: formatMicroUsd(policy.unitMicroUsd),
      dataSource: policy.dataSource,
    };
  });

  return {
    subject,
    backend: store.backend,
    utcDay,
    generatedAt: new Date(nowMs).toISOString(),
    userDailyMicroUsd,
    userDailyCapMicroUsd,
    userDailyRemainingMicroUsd: Math.max(0, userDailyCapMicroUsd - userDailyMicroUsd),
    userDailyFormatted: formatMicroUsd(userDailyMicroUsd),
    userDailyCapFormatted: formatMicroUsd(userDailyCapMicroUsd),
    globalDailyMicroUsd,
    globalDailyCapMicroUsd,
    globalDailyRemainingMicroUsd: Math.max(0, globalDailyCapMicroUsd - globalDailyMicroUsd),
    globalDailyFormatted: formatMicroUsd(globalDailyMicroUsd),
    globalDailyCapFormatted: formatMicroUsd(globalDailyCapMicroUsd),
    operations,
    clientZeroCostOperations: CLIENT_ZERO_COST_OPERATIONS,
    publicDataSources: PUBLIC_DATA_SOURCES,
  };
}
