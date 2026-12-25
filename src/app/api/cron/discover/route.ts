import { NextRequest, NextResponse } from 'next/server';
import { runDiscovery } from '@/lib/jobs/discover';
import { runReminderJob } from '@/lib/notifications';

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
    return NextResponse.json({ ok: true, summary, reminders });
  } catch (error) {
    console.error('Cron discover failed', error);
    return NextResponse.json({ error: 'Discovery run failed.' }, { status: 500 });
  }
}

export const POST = GET;
