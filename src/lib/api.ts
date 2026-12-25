import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { ApiError } from './errors';
import { getCurrentUser } from './auth';
import type { PublicUser, Role } from './types';

export function jsonOk<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data as object, init);
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message, code: error.code, details: error.details }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : String(error);
  if (message === 'EMAIL_TAKEN') {
    return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
  }
  console.error('API error:', error);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

export async function requireApiUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, 'Please sign in to continue.', 'UNAUTHORIZED');
  return user;
}

export async function requireApiRole(allowed: Role[]): Promise<PublicUser> {
  const user = await requireApiUser();
  if (!allowed.includes(user.role)) throw new ApiError(403, 'You do not have access to this action.', 'FORBIDDEN');
  return user;
}

export function verifySameOrigin(req: NextRequest): void {
  const origin = req.headers.get('origin');
  if (!origin) return;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try {
    const originHost = new URL(origin).host;
    if (!host || originHost !== host) {
      throw new ApiError(403, 'Cross-site request blocked.', 'BAD_ORIGIN');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(403, 'Invalid request origin.', 'BAD_ORIGIN');
  }
}

export async function parseJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, 'Invalid JSON body.');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new ApiError(400, issues[0]?.message || 'Invalid input.', 'VALIDATION_ERROR', issues);
  }
  return result.data;
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]!.trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function ensureUuid(value: string, label = 'id'): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
  return value;
}
