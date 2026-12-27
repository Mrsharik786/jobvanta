import { NextRequest } from 'next/server';
import { ApiError } from '@/lib/errors';
import { errorResponse, jsonOk, requireApiUser, verifySameOrigin } from '@/lib/api';
import { enforceRateLimit } from '@/lib/rate-limit';
import { emailFailureMessage } from '@/lib/email';
import { sendTestDigestToUser } from '@/lib/nomad-digest';

/** Send a signed-in user one real test copy of the weekly remote digest. */
export async function POST(req: NextRequest) {
  try {
    verifySameOrigin(req);
    const user = await requireApiUser();
    await enforceRateLimit('digest-test', user.id, 5, 3600);
    const result = await sendTestDigestToUser(user.id);
    if (result.error === 'email_not_configured') {
      throw new ApiError(503, 'Email delivery is not set up on this server yet. Add RESEND_API_KEY and EMAIL_FROM to send email.', 'EMAIL_NOT_CONFIGURED');
    }
    if (result.error === 'no_jobs') {
      throw new ApiError(400, 'No remote jobs are available yet. Try again after the next job update.', 'NO_JOBS');
    }
    if (result.error === 'send_failed') {
      // Show Resend's real reason and the setting to change instead of a generic error.
      const message = result.failure
        ? emailFailureMessage(result.failure)
        : 'Could not send the test email. Check the server email settings and try again.';
      throw new ApiError(502, message, 'SEND_FAILED');
    }
    if (result.error === 'user_not_found') {
      throw new ApiError(404, 'Account not found.', 'NOT_FOUND');
    }
    return jsonOk({ sent: true, jobs: result.jobs });
  } catch (error) {
    return errorResponse(error);
  }
}
