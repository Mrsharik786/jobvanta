import { and, desc, eq, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { companyFollows, jobs } from '@/db/schema';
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

export interface FollowedCompanyWithJobs extends FollowedCompany {
  remoteJobs: number;
  newestJobTitle: string | null;
  newestJobAt: string | null;
}

/** Followed companies with live remote-job counts, built only from active remote listings. */
export async function listFollowedCompaniesWithJobs(userId: string): Promise<FollowedCompanyWithJobs[]> {
  const follows = await listCompanyFollows(userId);
  if (follows.length === 0) return [];
  const db = await getDb();
  const rows = await db
    .select({ companyName: jobs.companyName, title: jobs.title, discoveredAt: jobs.discoveredAt })
    .from(jobs)
    .where(and(eq(jobs.status, 'ACTIVE'), eq(jobs.isActive, true), or(eq(jobs.isRemote, true), eq(jobs.workplaceType, 'REMOTE'))))
    .limit(4000);
  const wanted = new Set(follows.map((follow) => follow.companyKey));
  const stats = new Map<string, { count: number; newestTitle: string | null; newestAt: string | null }>();
  for (const row of rows) {
    const key = companyKey(row.companyName);
    if (!wanted.has(key)) continue;
    const current = stats.get(key) ?? { count: 0, newestTitle: null, newestAt: null };
    current.count += 1;
    const time = row.discoveredAt.toISOString();
    if (!current.newestAt || time > current.newestAt) {
      current.newestAt = time;
      current.newestTitle = row.title;
    }
    stats.set(key, current);
  }
  return follows
    .map((follow) => {
      const stat = stats.get(follow.companyKey);
      return {
        ...follow,
        remoteJobs: stat?.count ?? 0,
        newestJobTitle: stat?.newestTitle ?? null,
        newestJobAt: stat?.newestAt ?? null,
      };
    })
    .sort((a, b) => b.remoteJobs - a.remoteJobs || a.companyName.localeCompare(b.companyName));
}

export async function unfollowCompany(userId: string, rawName: string): Promise<void> {
  const db = await getDb();
  const key = companyKey(rawName.trim());
  if (!key) return;
  await db.delete(companyFollows).where(and(eq(companyFollows.userId, userId), eq(companyFollows.companyKey, key)));
}
