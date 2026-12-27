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

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  if (!isEmailConfigured()) return false;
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
      console.error('Email send failed', res.status, (await res.text().catch(() => '')).slice(0, 200));
      return false;
    }
    return true;
  } catch (error) {
    console.error('Email send error', error);
    return false;
  }
}
