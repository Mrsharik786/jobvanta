export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** RFC 8058 one-click unsubscribe headers for bulk email such as the weekly digest. */
export function listUnsubscribeHeaders(unsubscribeUrl: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${unsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Extra headers such as List-Unsubscribe. */
  headers?: Record<string, string>;
  /** Adds List-Unsubscribe and List-Unsubscribe-Post headers for this signed URL. */
  unsubscribeUrl?: string;
}

export type EmailFailure =
  | { kind: 'not_configured' }
  | { kind: 'rejected'; status: number; code: string | null; message: string }
  | { kind: 'unreachable'; message: string };

export type EmailSendResult = { ok: true } | { ok: false; failure: EmailFailure };

/** Plain, short provider text: no HTML, no line breaks, no email addresses. */
function cleanProviderMessage(raw: string): string {
  let text = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  // Resend names the Resend account owner's email in its test-sender error.
  // Mask it so a signed-in user cannot read the server owner's address from Settings.
  text = text.replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2');
  return text.length > 220 ? `${text.slice(0, 217).trimEnd()}…` : text;
}

/**
 * Turn a failed email send into a Settings message that states the real
 * reason from Resend and the setting to change.
 */
export function emailFailureMessage(failure: EmailFailure): string {
  if (failure.kind === 'not_configured') {
    return 'Email delivery is not set up on this server yet. Add RESEND_API_KEY and EMAIL_FROM to send email.';
  }
  if (failure.kind === 'unreachable') {
    const detail = cleanProviderMessage(failure.message);
    if (/abort|timeout|timed out/i.test(detail)) return 'The request to Resend timed out. Check the internet connection and try again.';
    return `The server could not reach Resend${detail ? ` (${detail})` : ''}. Check the internet connection and try again.`;
  }
  const raw = failure.message.trim();
  const reason = cleanProviderMessage(raw);
  const lower = raw.toLowerCase();
  const status = failure.status;
  const code = failure.code ?? '';
  const said = reason ? ` Resend said: “${reason}”` : '';

  if (
    status === 401 ||
    /api key is invalid|missing api key|api key is not active|api key is suspended/.test(lower) ||
    code === 'missing_api_key' ||
    code === 'suspended_api_key'
  ) {
    return `Resend rejected the API key (HTTP ${status}).${said} Create a new API key in Resend and save it as RESEND_API_KEY on the server. A key also fails after it is deleted or turned off.`;
  }
  if (/can only send testing emails/i.test(lower)) {
    return `Resend blocked the sender (HTTP ${status}).${said} The onboarding@resend.dev test sender sends only to the email address of the Resend account. Use that email for this JOBVANTA account, or verify a domain at resend.com/domains and set EMAIL_FROM to an address on that domain.`;
  }
  if (/domain is not verified/i.test(lower)) {
    return `Resend rejected the sender because the domain is not verified (HTTP ${status}).${said} Verify the domain at resend.com/domains, then set EMAIL_FROM to an address on that domain.`;
  }
  if (code === 'daily_quota_exceeded' || code === 'monthly_quota_exceeded' || /sending quota/i.test(lower)) {
    return `Resend stopped the email because the account quota is used up (HTTP ${status}).${said} Wait for the quota to reset or upgrade the Resend plan, then try again.`;
  }
  if (status === 429) {
    return `Resend refused the email because of a rate limit (HTTP 429).${said} Wait a moment and try again.`;
  }
  if (status >= 500) {
    return `Resend had a server problem (HTTP ${status}).${said} Try again in a moment.`;
  }
  if (/from/i.test(raw) && /(invalid|format|missing|required)/i.test(raw)) {
    return `Resend rejected the sender in EMAIL_FROM (HTTP ${status}).${said} Set EMAIL_FROM to a sender such as JOBVANTA <you@yourdomain.com> on a domain you verified in Resend.`;
  }
  return `Resend rejected the test email (HTTP ${status}).${said} Check EMAIL_FROM and the email settings in Resend.`;
}

export async function sendEmailResult(input: SendEmailInput): Promise<EmailSendResult> {
  if (!isEmailConfigured()) return { ok: false, failure: { kind: 'not_configured' } };
  try {
    const html =
      input.html ??
      `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a"><div style="padding:20px 0;font-weight:800;font-size:20px;letter-spacing:-0.02em">JOBVANTA</div><div style="white-space:pre-wrap;line-height:1.6;font-size:15px">${escapeHtml(input.text)}</div><hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0"/><p style="color:#64748b;font-size:12px">You are receiving this because of your JOBVANTA notification settings. You can change them in Settings.</p></div>`;
    const headers: Record<string, string> = {
      ...(input.unsubscribeUrl ? listUnsubscribeHeaders(input.unsubscribeUrl) : {}),
      ...(input.headers ?? {}),
    };
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html,
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let message = text.slice(0, 300);
      let code: string | null = null;
      try {
        const data = JSON.parse(text) as { message?: unknown; name?: unknown };
        if (typeof data.message === 'string' && data.message.trim()) message = data.message;
        if (typeof data.name === 'string') code = data.name;
      } catch {
        // Keep the raw response text when Resend did not return JSON.
      }
      console.error('Email send failed', res.status, message.slice(0, 200));
      return { ok: false, failure: { kind: 'rejected', status: res.status, code, message } };
    }
    return { ok: true };
  } catch (error) {
    console.error('Email send error', error);
    return { ok: false, failure: { kind: 'unreachable', message: error instanceof Error ? error.message : String(error) } };
  }
}

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  return (await sendEmailResult(input)).ok;
}
