import { NextRequest } from 'next/server';
import { ensureUuid, errorResponse, jsonOk } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth';
import { ApiError } from '@/lib/errors';
import { getJobById } from '@/lib/jobs/search';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'job id');
    const user = await getCurrentUser();
    const result = await getJobById(id, user);
    if (!result) throw new ApiError(404, 'This job listing could not be found.');
    return jsonOk({ job: result.job, company: result.company ? { id: result.company.id, name: result.company.name, slug: result.company.slug, logoUrl: result.company.logoKey ? `/api/companies/${result.company.slug}/logo` : null, website: result.company.website, industry: result.company.industry, size: result.company.size, description: result.company.description, location: result.company.location, verificationStatus: result.company.verificationStatus } : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}
