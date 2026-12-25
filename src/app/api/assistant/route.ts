import { NextRequest } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { chatMessages } from '@/db/schema';
import { errorResponse, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assistantMessageSchema } from '@/lib/schemas';
import { clearChatHistory, handleAssistantMessage, saveChatMessage } from '@/lib/ai/assistant';
import { enforceAIQuota } from '@/lib/ai/limits';
import { getAIProviderInfo } from '@/lib/ai/provider';

export const maxDuration = 60;

export async function GET() {
  try {
    const user = await requireApiRole(['USER', 'ADMIN']);
    const db = await getDb();
    const rows = await db.select().from(chatMessages).where(eq(chatMessages.userId, user.id)).orderBy(desc(chatMessages.createdAt)).limit(40);
    const info = getAIProviderInfo();
    return jsonOk(
      {
        messages: rows.reverse().map((m) => ({ id: m.id, role: m.role, content: m.content, jobs: Array.isArray(m.jobs) ? m.jobs : [], createdAt: m.createdAt.toISOString() })),
        provider: { label: info.label, configured: info.configured },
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
    const user = await requireApiRole(['USER', 'ADMIN']);
    await enforceRateLimit('assistant', user.id, 40, 60);
    await enforceAIQuota(user);
    const data = await parseJson(req, assistantMessageSchema);
    await saveChatMessage(user.id, 'user', data.message);
    const result = await handleAssistantMessage(user, data.message, data.jobId ?? null);
    const assistantId = await saveChatMessage(user.id, 'assistant', result.reply, result.jobs, { filters: result.filters, provider: result.provider, label: result.label, usedAI: result.usedAI, ...result.meta });
    return jsonOk({
      reply: result.reply,
      jobs: result.jobs,
      filters: result.filters,
      provider: result.provider,
      label: result.label,
      usedAI: result.usedAI,
      assistantMessageId: assistantId,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['USER', 'ADMIN']);
    await clearChatHistory(user.id);
    return jsonOk({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
