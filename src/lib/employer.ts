import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, type CompanyRow } from '@/db/schema';
import { ApiError } from './errors';
import type { PublicUser } from './types';

export async function getCompanyForUser(userId: string): Promise<CompanyRow | null> {
  const db = await getDb();
  const rows = await db.select().from(companies).where(eq(companies.userId, userId)).limit(1);
  return rows[0] ?? null;
}

export async function requireApiCompany(user: PublicUser): Promise<CompanyRow> {
  if (user.role !== 'EMPLOYER') {
    throw new ApiError(403, 'Employer access is required for this action. Sign in with an employer account.', 'EMPLOYER_ONLY');
  }
  const company = await getCompanyForUser(user.id);
  if (!company) throw new ApiError(403, 'Complete your company profile first.', 'NO_COMPANY');
  return company;
}
