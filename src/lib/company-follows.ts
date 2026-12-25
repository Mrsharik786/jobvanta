import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companyFollows } from '@/db/schema';
import { companyKey } from './company';

export interface FollowedCompany {
  companyKey: string;
  companyName: string;
  createdAt: string;
}

function toDto(row: typeof companyFollows.$inferSelect): FollowedCompany {
  return { companyKey: row.companyKey, companyName: row.companyName, createdAt: row.createdAt.toISOString() };
}

export async function listCompanyFollows(userId: string): Promise<FollowedCompany[]> {
  const db = await getDb();
  const rows = await db.select().from(companyFollows).where(eq(companyFollows.userId, userId)).orderBy(desc(companyFollows.createdAt));
  return rows.map(toDto);
}

export async function followedCompanyKeys(userId: string): Promise<string[]> {
  const rows = await listCompanyFollows(userId);
  return rows.map((row) => row.companyKey);
}

export async function followCompany(userId: string, rawName: string): Promise<FollowedCompany> {
  const db = await getDb();
  const companyName = rawName.trim().slice(0, 160);
  const key = companyKey(companyName);
  if (!key) throw new Error('Company name is empty.');
  await db.insert(companyFollows).values({ userId, companyKey: key, companyName }).onConflictDoNothing();
  const rows = await db
    .select()
    .from(companyFollows)
    .where(and(eq(companyFollows.userId, userId), eq(companyFollows.companyKey, key)))
    .limit(1);
  return toDto(rows[0]!);
}

export async function unfollowCompany(userId: string, rawName: string): Promise<void> {
  const db = await getDb();
  const key = companyKey(rawName.trim());
  if (!key) return;
  await db.delete(companyFollows).where(and(eq(companyFollows.userId, userId), eq(companyFollows.companyKey, key)));
}
