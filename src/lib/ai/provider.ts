import { getDb } from '@/db';
import { aiUsage } from '@/db/schema';

export type AIProviderKind = 'openai-compatible' | 'baseten' | 'local';

export interface AIProviderInfo {
  configured: boolean;
  provider: AIProviderKind;
  model: string;
  label: string;
}

export function getAIProviderInfo(): AIProviderInfo {
  if (process.env.AI_API_KEY) {
    return {
      configured: true,
      provider: 'openai-compatible',
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      label: process.env.AI_PROVIDER || 'OpenAI-compatible',
    };
  }
  if (process.env.BASETEN_API_KEY && process.env.BASETEN_MODEL_ID) {
    return {
      configured: true,
      provider: 'baseten',
      model: process.env.BASETEN_MODEL_ID,
      label: 'Baseten',
    };
  }
  return { configured: false, provider: 'local', model: 'Built-in analysis', label: 'Built-in analysis engine' };
}

export interface AIMessageOptions {
  system: string;
  prompt: string;
  operation: string;
  userId?: string | null;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

export interface AIResult {
  text: string;
  provider: AIProviderKind;
  model: string;
}

export async function logAIUsage(input: {
  userId?: string | null;
  operation: string;
  provider: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  durationMs: number;
  success?: boolean;
  error?: string;
}): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(aiUsage).values({
      userId: input.userId || null,
      operation: input.operation,
      provider: input.provider,
      model: input.model || '',
      tokensIn: input.tokensIn || 0,
      tokensOut: input.tokensOut || 0,
      durationMs: Math.max(0, Math.round(input.durationMs)),
      success: input.success !== false,
      error: input.error ? input.error.slice(0, 500) : null,
    });
  } catch (error) {
    console.error('Failed to record AI usage', error);
  }
}

function endpointAndKey(): { url: string; key: string; model: string; provider: AIProviderKind } | null {
  if (process.env.AI_API_KEY) {
    const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    return {
      url: base.endsWith('/chat/completions') ? base : `${base}/chat/completions`,
      key: process.env.AI_API_KEY,
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      provider: 'openai-compatible',
    };
  }
  if (process.env.BASETEN_API_KEY && process.env.BASETEN_MODEL_ID) {
    const base = (process.env.BASETEN_API_URL || 'https://inference.baseten.co/v1').replace(/\/+$/, '');
    return {
      url: base.endsWith('/chat/completions') ? base : `${base}/chat/completions`,
      key: process.env.BASETEN_API_KEY,
      model: process.env.BASETEN_MODEL_ID,
      provider: 'baseten',
    };
  }
  return null;
}

/** Call the configured language model. Returns null when no provider is configured or the call fails. */
export async function callAI(options: AIMessageOptions): Promise<AIResult | null> {
  const cfg = endpointAndKey();
  if (!cfg) return null;
  const started = Date.now();
  try {
    const body: Record<string, unknown> = {
      model: cfg.model,
      messages: [
        { role: 'system', content: options.system },
        { role: 'user', content: options.prompt },
      ],
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1400,
    };
    if (options.json) body.response_format = { type: 'json_object' };

    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(40000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      await logAIUsage({ userId: options.userId, operation: options.operation, provider: cfg.provider, model: cfg.model, durationMs: Date.now() - started, success: false, error: `HTTP ${res.status}: ${detail}` });
      return null;
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const raw = data.choices?.[0]?.message?.content;
    const text = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.map((p) => p.text || '').join('') : '';
    if (!text.trim()) {
      await logAIUsage({ userId: options.userId, operation: options.operation, provider: cfg.provider, model: cfg.model, durationMs: Date.now() - started, success: false, error: 'Empty model response' });
      return null;
    }
    await logAIUsage({
      userId: options.userId,
      operation: options.operation,
      provider: cfg.provider,
      model: cfg.model,
      tokensIn: data.usage?.prompt_tokens || 0,
      tokensOut: data.usage?.completion_tokens || 0,
      durationMs: Date.now() - started,
    });
    return { text: text.trim(), provider: cfg.provider, model: cfg.model };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await logAIUsage({ userId: options.userId, operation: options.operation, provider: cfg.provider, model: cfg.model, durationMs: Date.now() - started, success: false, error: message });
    console.error('AI call failed', message);
    return null;
  }
}

export function extractJsonObject<T = unknown>(text: string): T | null {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidates = [fenced, text].filter(Boolean) as string[];
  for (const candidate of candidates) {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    const arrayStart = candidate.indexOf('[');
    const arrayEnd = candidate.lastIndexOf(']');
    const slices: string[] = [];
    if (start >= 0 && end > start) slices.push(candidate.slice(start, end + 1));
    if (arrayStart >= 0 && arrayEnd > arrayStart) slices.push(candidate.slice(arrayStart, arrayEnd + 1));
    for (const slice of slices) {
      try {
        return JSON.parse(slice) as T;
      } catch {
        // try next slice
      }
    }
  }
  return null;
}
