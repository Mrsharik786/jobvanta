import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies } from '@/db/schema';
import { readPrivateFile } from '@/lib/storage';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const db = await getDb();
    const rows = await db.select({ logoKey: companies.logoKey, logoMime: companies.logoMime }).from(companies).where(eq(companies.slug, slug)).limit(1);
    const row = rows[0];
    if (!row?.logoKey) return NextResponse.json({ error: 'Logo not found' }, { status: 404 });
    const buffer = await readPrivateFile(row.logoKey);
    if (!buffer) return NextResponse.json({ error: 'Logo not found' }, { status: 404 });
    const mime = row.logoMime && /^image\/(png|jpeg|webp)$/.test(row.logoMime) ? row.logoMime : 'application/octet-stream';
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
