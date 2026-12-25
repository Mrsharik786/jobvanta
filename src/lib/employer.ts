import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, companyMembers, type CompanyRow } from '@/db/schema';
import { ApiError } from './errors';
import type { PublicUser } from './types';

export type CompanyRole = 'OWNER' | 'RECRUITER';

/** Cookie that stores which company workspace an employer is currently viewing. */
export const COMPANY_COOKIE = 'jobvanta_company';

export interface AccessibleCompany {
  id: string;
  name: string;
  slug: string;
  role: CompanyRole;
  isOwner: boolean;
}

async function readSelectedCompanyId(): Promise<string | null> {
  try {
    const { cookies } = await import('next/headers');
    const store = await cookies();
    const value = store.get(COMPANY_COOKIE)?.value || '';
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
  } catch {
    // Outside a request scope (for example scripts) there is no cookie store.
    return null;
  }
}

async function ensureOwnerMembership(company: CompanyRow): Promise<void> {
  const db = await getDb();
  await db.insert(companyMembers).values({ companyId: company.id, userId: company.userId, role: 'OWNER' }).onConflictDoNothing();
}

/**
 * Resolve the company workspace for an employer account. Owners always have a
 * company; recruiters are linked through company_members. When an account is a
 * recruiter for another company, that workspace takes priority until the user
 * switches back to their own company (see /api/employer/switch-company).
 */
export async function getCompanyForUser(userId: string): Promise<CompanyRow | null> {
  const db = await getDb();
  const ownedRows = await db.select().from(companies).where(eq(companies.userId, userId)).limit(1);
  const owned = ownedRows[0] ?? null;
  if (owned) await ensureOwnerMembership(owned);

  const memberships = await db
    .select({ company: companies, role: companyMembers.role })
    .from(companyMembers)
    .innerJoin(companies, eq(companies.id, companyMembers.companyId))
    .where(eq(companyMembers.userId, userId))
    .orderBy(desc(companyMembers.createdAt));
  if (!owned && memberships.length === 0) return null;

  const accessible = new Map<string, CompanyRow>();
  if (owned) accessible.set(owned.id, owned);
  for (const m of memberships) {
    if (!accessible.has(m.company.id)) accessible.set(m.company.id, m.company);
  }

  const selected = await readSelectedCompanyId();
  if (selected && accessible.has(selected)) return accessible.get(selected)!;

  // A recruiter membership wins over an owned company so a newly added teammate
  // lands in the inviting company's workspace right away.
  const recruiterMembership = memberships.find((m) => m.company.userId !== userId && m.role !== 'OWNER');
  if (recruiterMembership) return recruiterMembership.company;
  if (owned) return owned;
  return accessible.values().next().value ?? null;
}

/** Every company workspace this employer can open, owner company first. */
export async function listAccessibleCompanies(userId: string): Promise<AccessibleCompany[]> {
  const db = await getDb();
  const ownedRows = await db.select().from(companies).where(eq(companies.userId, userId)).limit(1);
  const owned = ownedRows[0] ?? null;
  if (owned) await ensureOwnerMembership(owned);

  const memberships = await db
    .select({ company: companies, role: companyMembers.role })
    .from(companyMembers)
    .innerJoin(companies, eq(companies.id, companyMembers.companyId))
    .where(eq(companyMembers.userId, userId))
    .orderBy(desc(companyMembers.createdAt));

  const out: AccessibleCompany[] = [];
  const seen = new Set<string>();
  if (owned) {
    out.push({ id: owned.id, name: owned.name, slug: owned.slug, role: 'OWNER', isOwner: true });
    seen.add(owned.id);
  }
  for (const m of memberships) {
    if (seen.has(m.company.id)) continue;
    seen.add(m.company.id);
    const isOwner = m.company.userId === userId || m.role === 'OWNER';
    out.push({ id: m.company.id, name: m.company.name, slug: m.company.slug, role: isOwner ? 'OWNER' : 'RECRUITER', isOwner });
  }
  return out;
}

export async function getCompanyRole(company: CompanyRow, userId: string): Promise<CompanyRole | null> {
  if (company.userId === userId) return 'OWNER';
  const db = await getDb();
  const rows = await db
    .select({ role: companyMembers.role })
    .from(companyMembers)
    .where(and(eq(companyMembers.companyId, company.id), eq(companyMembers.userId, userId)))
    .limit(1);
  if (!rows[0]) return null;
  return rows[0].role === 'OWNER' ? 'OWNER' : 'RECRUITER';
}

export async function requireApiCompany(user: PublicUser): Promise<CompanyRow> {
  if (user.role !== 'EMPLOYER') {
    throw new ApiError(403, 'Employer access is required for this action. Sign in with an employer account.', 'EMPLOYER_ONLY');
  }
  const company = await getCompanyForUser(user.id);
  if (!company) throw new ApiError(403, 'Complete your company profile first.', 'NO_COMPANY');
  return company;
}

/** Owner-only actions (team management). Recruiters get a clear 403. */
export async function requireApiCompanyOwner(user: PublicUser): Promise<CompanyRow> {
  const company = await requireApiCompany(user);
  const role = await getCompanyRole(company, user.id);
  if (role !== 'OWNER') throw new ApiError(403, 'Only the company owner can manage this.', 'OWNER_ONLY');
  return company;
}
