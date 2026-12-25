import { NextRequest } from 'next/server';
import { asc, and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { companyMembers, users } from '@/db/schema';
import { errorResponse, getClientIp, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { logAudit } from '@/lib/audit';
import { getCompanyRole, listAccessibleCompanies, requireApiCompany, requireApiCompanyOwner } from '@/lib/employer';
import { ApiError } from '@/lib/errors';
import { createNotification } from '@/lib/notifications';
import { enforceRateLimit } from '@/lib/rate-limit';

const addMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.')
    .max(254),
});

interface TeamMemberJson {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'RECRUITER';
  createdAt: string;
}

export async function GET() {
  try {
    const user = await requireApiRole(['EMPLOYER']);
    const company = await requireApiCompany(user);
    const callerRole = (await getCompanyRole(company, user.id)) ?? 'RECRUITER';
    const db = await getDb();
    const rows = await db
      .select({
        member: companyMembers,
        user: { id: users.id, name: users.name, email: users.email, role: users.role, suspended: users.suspended },
      })
      .from(companyMembers)
      .innerJoin(users, eq(users.id, companyMembers.userId))
      .where(eq(companyMembers.companyId, company.id))
      .orderBy(asc(companyMembers.createdAt));

    const members: TeamMemberJson[] = [];
    for (const { member, user: memberUser } of rows) {
      // Only active employer accounts can use the workspace.
      if (memberUser.role !== 'EMPLOYER' || memberUser.suspended) continue;
      members.push({
        id: member.id,
        userId: memberUser.id,
        name: memberUser.name,
        email: memberUser.email,
        role: memberUser.id === company.userId ? 'OWNER' : member.role === 'OWNER' ? 'OWNER' : 'RECRUITER',
        createdAt: member.createdAt.toISOString(),
      });
    }
    // Make sure the owner always appears, even before their membership row exists.
    if (!members.some((m) => m.userId === company.userId)) {
      const ownerRows = await db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, company.userId))
        .limit(1);
      const owner = ownerRows[0];
      if (owner) {
        members.unshift({
          id: `owner-${owner.id}`,
          userId: owner.id,
          name: owner.name,
          email: owner.email,
          role: 'OWNER',
          createdAt: company.createdAt.toISOString(),
        });
      }
    }
    members.sort((a, b) => {
      const rank = (role: string) => (role === 'OWNER' ? 0 : 1);
      return rank(a.role) - rank(b.role) || a.createdAt.localeCompare(b.createdAt);
    });

    const accessible = await listAccessibleCompanies(user.id);
    return jsonOk(
      {
        members,
        callerRole,
        callerUserId: user.id,
        ownerUserId: company.userId,
        companyName: company.name,
        currentCompanyId: company.id,
        companies: accessible.map((c) => ({ id: c.id, name: c.name, role: c.role })),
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
    const user = await requireApiRole(['EMPLOYER']);
    await enforceRateLimit('employer-team-add', user.id, 60, 3600);
    const company = await requireApiCompanyOwner(user);
    const data = await parseJson(req, addMemberSchema);
    const db = await getDb();

    const targetRows = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
    const target = targetRows[0];
    if (!target) {
      throw new ApiError(404, 'No employer account was found with this email. Ask them to create an employer account first.');
    }
    if (target.role !== 'EMPLOYER') {
      throw new ApiError(400, 'That account is a job seeker account. Team members need an employer account.');
    }
    if (target.suspended) throw new ApiError(403, 'That account is suspended.');
    if (target.id === company.userId) throw new ApiError(409, 'That person is already the company owner.');

    const existing = await db
      .select({ id: companyMembers.id })
      .from(companyMembers)
      .where(and(eq(companyMembers.companyId, company.id), eq(companyMembers.userId, target.id)))
      .limit(1);
    if (existing[0]) throw new ApiError(409, 'That person is already on your team.');

    const inserted = await db
      .insert(companyMembers)
      .values({ companyId: company.id, userId: target.id, role: 'RECRUITER' })
      .returning();
    const member = inserted[0]!;

    await createNotification({
      userId: target.id,
      type: 'SYSTEM',
      title: `You were added to ${company.name} on JOBVANTA`,
      body: `You can now help manage job listings, applicants, and candidates for ${company.name}. Open the employer workspace to get started.`,
      link: '/employer',
      dedupeKey: `team-add:${company.id}:${target.id}:${Date.now()}`,
    });
    await logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'employer.team_add',
      targetType: 'user',
      targetId: target.id,
      details: { companyId: company.id, role: 'RECRUITER' },
      ip: getClientIp(req),
    });

    const memberJson: TeamMemberJson = {
      id: member.id,
      userId: target.id,
      name: target.name,
      email: target.email,
      role: 'RECRUITER',
      createdAt: member.createdAt.toISOString(),
    };
    return jsonOk({ member: memberJson }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
