import 'server-only';
import { getDb } from '@/db';
import { auditLogs } from '@/db/schema';

export interface AuditInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ip?: string;
}

/** Record sensitive actions. Never pass passwords, tokens or resume contents in details. */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(auditLogs).values({
      actorId: input.actorId || null,
      actorEmail: input.actorEmail || '',
      action: input.action,
      targetType: input.targetType || '',
      targetId: input.targetId || '',
      details: input.details || {},
      ip: input.ip || '',
    });
  } catch (error) {
    console.error('Audit log failed', error);
  }
}
