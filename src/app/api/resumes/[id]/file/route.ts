import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { resumes } from '@/db/schema';
import { ensureUuid, errorResponse, requireApiUser } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { readPrivateFile, sanitizeDownloadName } from '@/lib/storage';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id: rawId } = await params;
    const id = ensureUuid(rawId, 'resume id');
    const db = await getDb();
    const rows = await db.select().from(resumes).where(and(eq(resumes.id, id), eq(resumes.userId, user.id))).limit(1);
    const row = rows[0];
    if (!row) throw new ApiError(404, 'Resume not found.');
    let buffer: Buffer | null = null;
    if (row.storageKey) buffer = await readPrivateFile(row.storageKey);
    if (!buffer && row.rawText) buffer = Buffer.from(row.rawText, 'utf8');
    if (!buffer) throw new ApiError(404, 'The resume file is no longer available.');
    const filename = sanitizeDownloadName(row.filename);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': row.mimeType || 'application/octet-stream',
        'Content-Disposition': `inline; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Content-Length': String(buffer.length),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
