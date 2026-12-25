import { and, eq, gte, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { aiUsage, platformSettings } from '@/db/schema';
import { ApiError } from '@/lib/errors';
import type { PublicUser } from '@/lib/types';
import { getAIProviderInfo } from './provider';

/**
 * Per-user daily limits for external AI calls. Admins store them in
 * platform_settings under key `ai.limits`. A limit of 0 means unlimited.
 * The built-in deterministic engine makes no external calls and is never
 * counted or blocked by these limits.
 */
export interface AILimits {
  freePerDay: number;
  proPerDay: number;
  adminPerDay: number;
}

export const AI_LIMITS_SETTING_KEY = 'ai.limits';

export const DEFAULT_AI_LIMITS: AILimits = {
  freePerDay: 25,
  proPerDay: 150,
  adminPerDay: 0,
};

function clampLimit(value: unknown, fallback: number): number {
  let n: number;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string' && value.trim() !== '') n = Number(value);
  else return fallback;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(10000, Math.floor(n)));
}

export function normalizeAILimits(raw: unknown): AILimits {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    freePerDay: clampLimit(r.freePerDay, DEFAULT_AI_LIMITS.freePerDay),
    proPerDay: clampLimit(r.proPerDay, DEFAULT_AI_LIMITS.proPerDay),
    adminPerDay: clampLimit(r.adminPerDay, DEFAULT_AI_LIMITS.adminPerDay),
  };
}

export async function getAILimits(): Promise<AILimits> {
  try {
    const db = await getDb();
    const rows = await db.select().from(platformSettings).where(eq(platformSettings.key, AI_LIMITS_SETTING_KEY)).limit(1);
    return normalizeAILimits(rows[0]?.value);
  } catch (error) {
    console.error('Failed to read AI limits', error);
    return { ...DEFAULT_AI_LIMITS };
  }
}

export function limitForPlan(limits: AILimits, plan: string): number {
  if (plan === 'ADMIN') return limits.adminPerDay;
  if (plan === 'PRO') return limits.proPerDay;
  return limits.freePerDay;
}

export function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export interface AIQuota {
  plan: string;
  limit: number;
  used: number;
  /** Calls left today, or null when the plan has no daily limit. */
  remaining: number | null;
  unlimited: boolean;
}

/** Count today's external AI calls for one user (UTC day). */
export async function getAIQuota(user: Pick<PublicUser, 'id' | 'plan'>): Promise<AIQuota> {
  const limits = await getAILimits();
  const limit = limitForPlan(limits, user.plan);
  const unlimited = limit === 0;
  const db = await getDb();
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, user.id), gte(aiUsage.createdAt, startOfUtcDay()), ne(aiUsage.provider, 'local')));
  const used = rows[0]?.count ?? 0;
  return {
    plan: user.plan,
    limit,
    used,
    remaining: unlimited ? null : Math.max(0, limit - used),
    unlimited,
  };
}

/**
 * Throw 429 when the signed-in user has used their daily external AI calls.
 * Does nothing when no external AI provider is configured, because the
 * built-in engine is free.
 */
export async function enforceAIQuota(user: Pick<PublicUser, 'id' | 'plan'>): Promise<void> {
  if (!getAIProviderInfo().configured) return;
  const quota = await getAIQuota(user);
  if (quota.unlimited) return;
  if (quota.used >= quota.limit) {
    throw new ApiError(
      429,
      `Daily AI limit reached (${quota.limit} call${quota.limit === 1 ? '' : 's'} on the ${user.plan} plan). It resets at 00:00 UTC.`,
      'AI_LIMIT_REACHED',
    );
  }
}
