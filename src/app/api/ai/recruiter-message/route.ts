import { NextRequest } from 'next/server';
import { errorResponse, jsonOk, parseJson, requireApiRole, verifySameOrigin } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { recruiterMessageSchema } from '@/lib/schemas';
import { getJobById } from '@/lib/jobs/search';
import { generateRecruiterMessage } from '@/lib/ai/app-assistant';
import { enforceAIQuota } from '@/lib/ai/limits';

export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiRole(['USER', 'ADMIN']);
    await enforceRateLimit('ai-tool', user.id, 60, 3600);
    await enforceAIQuota(user);
    const { jobId } = await parseJson(req, recruiterMessageSchema);
    const found = await getJobById(jobId, user);
    if (!found) throw new ApiError(404, 'Job not found.');
    const result = await generateRecruiterMessage(user, found.job, null);
    return jsonOk(result);
  } catch (error) {
    return errorResponse(error);
  }
}
