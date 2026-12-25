import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { getAIProviderInfo } from '@/lib/ai/provider';
import { isEmailConfigured } from '@/lib/email';
import { isPushConfigured } from '@/lib/push';
import { listAdapterInfo } from '@/lib/jobs/adapters';
import { ApiError } from '@/lib/errors';

const DISABLED_KEY = 'discovery.disabledSources';

async function disabledSources(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select().from(platformSettings).where(eq(platformSettings.key, DISABLED_KEY)).limit(1);
  const val = rows[0]?.value;
  return Array.isArray((val as { sources?: unknown })?.sources) ? ((val as { sources: string[] }).sources) : [];
}

export async function GET() {
  try {
    await requireApiRole(['ADMIN']);
    const disabled = await disabledSources();
    const ai = getAIProviderInfo();
    return jsonOk(
      {
        adapters: listAdapterInfo().map((a) => ({ ...a, disabled: disabled.includes(a.id), effective: a.configured && !disabled.includes(a.id) })),
        services: [
          { id: 'ai', name: 'AI language models', configured: ai.configured, detail: ai.configured ? `${ai.label} · ${ai.model}` : 'Not configured. Built-in analysis is active.', requiredEnv: ['AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL'] },
          { id: 'baseten', name: 'Baseten (AI alternative)', configured: Boolean(process.env.BASETEN_API_KEY && process.env.BASETEN_MODEL_ID), detail: process.env.AI_API_KEY ? 'Inactive because AI_API_KEY is set.' : process.env.BASETEN_API_KEY ? `Model: ${process.env.BASETEN_MODEL_ID}` : 'Optional.', requiredEnv: ['BASETEN_API_KEY', 'BASETEN_MODEL_ID', 'BASETEN_API_URL'] },
          { id: 'email', name: 'Email delivery (Resend)', configured: isEmailConfigured(), detail: isEmailConfigured() ? 'Instant alerts and digests can send email.' : 'Not configured. In-app notifications still work.', requiredEnv: ['RESEND_API_KEY', 'EMAIL_FROM'] },
          { id: 'push', name: 'Browser push (Web Push / VAPID)', configured: isPushConfigured(), detail: isPushConfigured() ? 'Push subscriptions are enabled.' : 'Not configured. Users can still use in-app and email notifications.', requiredEnv: ['NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] },
          { id: 'cache', name: 'Shared cache (Upstash Redis REST)', configured: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN), detail: process.env.UPSTASH_REDIS_REST_URL ? 'Using Upstash Redis for cache and rate limits.' : 'Using in-process cache and rate limits.', requiredEnv: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'] },
          { id: 'database', name: 'Database', configured: true, detail: process.env.DATABASE_URL ? 'External PostgreSQL via DATABASE_URL' : 'Embedded PostgreSQL (PGlite) for local use', requiredEnv: ['DATABASE_URL'] },
          { id: 'cron', name: 'Scheduled worker', configured: Boolean(process.env.CRON_SECRET), detail: process.env.CRON_SECRET ? 'Cron endpoints are protected and ready.' : 'Set CRON_SECRET and schedule /api/cron/discover plus /api/cron/reminders, or run the worker.', requiredEnv: ['CRON_SECRET'] },
        ],
        disabledSources: disabled,
        notes: [
          'Secrets are configured only through environment variables; they are never shown in the app.',
          'Indeed and LinkedIn are not scraped. JOBVANTA uses official APIs and licensed feeds. Add licensed partner access through the adapter layer.',
        ],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const actor = await requireApiRole(['ADMIN']);
    const body = (await req.json().catch(() => ({}))) as { source?: string; enabled?: boolean };
    if (!body.source || typeof body.enabled !== 'boolean') throw new ApiError(400, 'Provide a source and enabled state.');
    const valid = listAdapterInfo().map((a) => a.id);
    if (!valid.includes(body.source)) throw new ApiError(400, 'Unknown job source.');
    const db = await getDb();
    const current = await disabledSources();
    const next = body.enabled ? current.filter((s) => s !== body.source) : Array.from(new Set([...current, body.source]));
    const value = { sources: next };
    await db
      .insert(platformSettings)
      .values({ key: DISABLED_KEY, value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedAt: new Date() } });
    await logAudit({ actorId: actor.id, actorEmail: actor.email, action: 'admin.integration_toggle', targetType: 'integration', targetId: body.source, details: { enabled: body.enabled }, ip: getClientIp(req) });
    return jsonOk({ ok: true, disabledSources: next });
  } catch (error) {
    return errorResponse(error);
  }
}
