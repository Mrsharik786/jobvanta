import { NextRequest, NextResponse } from 'next/server';
import { runDiscovery } from '@/lib/jobs/discover';
import { runReminderJob } from '@/lib/notifications';
import { sendWeeklyRemoteDigest } from '@/lib/nomad-digest';

export const maxDuration = 120;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get('authorization') || '';
  const alt = req.headers.get('x-cron-secret') || '';
  return auth === `Bearer ${secret}` || alt === secret;
}

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'CRON_SECRET is not configured.' }, { status: 503 });
  }
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  try {
    const summary = await runDiscovery({ source: 'all', trigger: 'cron' });
    const reminders = await runReminderJob();
    let digest: Awaited<ReturnType<typeof sendWeeklyRemoteDigest>> | { sent: number; recipients: number; skipped: string };
    try {
      digest = await sendWeeklyRemoteDigest();
    } catch (error) {
      console.error('Weekly remote digest failed', error);
      digest = { sent: 0, recipients: 0, skipped: 'error' };
    }
    return NextResponse.json({ ok: true, summary, reminders, digest });
  } catch (error) {
    console.error('Cron discover failed', error);
    return NextResponse.json({ error: 'Discovery run failed.' }, { status: 500 });
  }
}

export const POST = GET;
