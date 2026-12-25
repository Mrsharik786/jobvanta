import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, gt, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, sessions, users } from '@/db/schema';
import { normalizeProfile, normalizeSettings } from './schemas';
import { DEFAULT_SETTINGS, EMPTY_PROFILE, type PublicUser, type Role } from './types';
import { slugify } from './utils';

const COOKIE_NAME = 'jobvanta_session';
const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const N = 16384;
  const derived = crypto.scryptSync(password.normalize('NFKC'), salt, 64, { N, r: 8, p: 1 });
  return `scrypt$${N}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, nStr, saltHex, hashHex] = stored.split('$');
    if (scheme !== 'scrypt') return false;
    const N = parseInt(nStr, 10);
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const derived = crypto.scryptSync(password.normalize('NFKC'), salt, expected.length, { N, r: 8, p: 1 });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

let dummyHash: string | null = null;
export function getDummyHash(): string {
  if (!dummyHash) dummyHash = hashPassword('not-a-real-password-9f2a');
  return dummyHash;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function toPublicUser(row: typeof users.$inferSelect): PublicUser {
  const profile = normalizeProfile(row.profile);
  const settings = normalizeSettings(row.settings);
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    plan: row.plan,
    headline: row.headline,
    location: row.location,
    phone: row.phone,
    avatarUrl: row.avatarUrl,
    profile,
    settings,
    onboarded: row.onboarded,
    suspended: row.suspended,
    emailVerified: Boolean(row.emailVerifiedAt),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && !process.env.ALLOW_INSECURE_COOKIES,
    path: '/',
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

export async function createSession(userId: string, userAgent?: string | null): Promise<void> {
  const db = await getDb();
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.insert(sessions).values({ userId, tokenHash: hashToken(token), userAgent: (userAgent || '').slice(0, 300), expiresAt });
  await setSessionCookie(token, expiresAt);
  // Opportunistic cleanup of expired sessions for this user.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), sql`${sessions.expiresAt} < now()`));
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  await clearSessionCookie();
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  try {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const db = await getDb();
    const rows = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);
    if (!rows[0] || rows[0].user.suspended) return null;
    return toPublicUser(rows[0].user);
  } catch (error) {
    console.error('getCurrentUser failed', error);
    return null;
  }
}

export async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

export async function requireRole(allowed: Role[]): Promise<PublicUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) redirect(user.role === 'EMPLOYER' ? '/employer' : '/home');
  return user;
}

export function isAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

async function uniqueCompanySlug(name: string): Promise<string> {
  const db = await getDb();
  const base = slugify(name) || 'company';
  let candidate = base;
  for (let i = 2; i < 100; i++) {
    const existing = await db.select({ id: companies.id }).from(companies).where(eq(companies.slug, candidate)).limit(1);
    if (!existing[0]) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: 'USER' | 'EMPLOYER';
  companyName?: string;
}

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) throw new Error('EMAIL_TAKEN');

  const role: Role = isAdminEmail(email) ? 'ADMIN' : input.role === 'EMPLOYER' ? 'EMPLOYER' : 'USER';
  const companyName = (input.companyName || '').trim();
  if (input.role === 'EMPLOYER' && companyName.length < 2) throw new Error('COMPANY_REQUIRED');

  const inserted = await db
    .insert(users)
    .values({
      name: input.name.trim(),
      email,
      passwordHash: hashPassword(input.password),
      role,
      profile: { ...EMPTY_PROFILE },
      settings: { ...DEFAULT_SETTINGS },
      onboarded: role === 'EMPLOYER' || role === 'ADMIN',
      // Accounts created as admins through ADMIN_EMAILS are trusted; everyone else verifies by email.
      emailVerifiedAt: role === 'ADMIN' ? new Date() : null,
    })
    .returning();

  const row = inserted[0];
  if (input.role === 'EMPLOYER') {
    const name = companyName || `${input.name}'s company`;
    await db.insert(companies).values({
      userId: row.id,
      name,
      slug: await uniqueCompanySlug(name),
      verificationStatus: 'PENDING',
    });
  }
  return toPublicUser(row);
}

export async function getUserRowByEmail(email: string) {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1);
  return rows[0] ?? null;
}

export async function countUsers(): Promise<number> {
  const db = await getDb();
  const rows = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  return rows[0]?.count ?? 0;
}

export { COOKIE_NAME, toPublicUser, hashToken };
