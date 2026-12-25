import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

function uploadRoot(): string {
  return process.env.UPLOAD_DIR || path.join(process.cwd(), '.data', 'uploads');
}

function safeRelativeKey(key: string): string {
  const normalized = key.replace(/\\/g, '/');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9/_\-.]*$/.test(normalized) || normalized.includes('..') || path.isAbsolute(normalized)) {
    throw new Error('Invalid storage key');
  }
  return normalized;
}

/** Save a file outside the public web root. The only way to read it is through an authorized route. */
export async function savePrivateFile(category: 'resumes' | 'logos', ownerId: string, extension: string, buffer: Buffer): Promise<{ storageKey: string; absolutePath: string }> {
  const ext = extension.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8);
  const owner = ownerId.replace(/[^a-zA-Z0-9-]/g, '');
  const key = `${category}/${owner}/${crypto.randomUUID()}${ext ? `.${ext}` : ''}`;
  const root = path.resolve(uploadRoot());
  const absolutePath = path.resolve(root, key);
  if (!absolutePath.startsWith(root + path.sep)) throw new Error('Invalid storage path');
  await fs.mkdir(path.dirname(absolutePath), { recursive: true, mode: 0o700 });
  await fs.writeFile(absolutePath, buffer, { mode: 0o600 });
  return { storageKey: key, absolutePath };
}

export async function readPrivateFile(storageKey: string): Promise<Buffer | null> {
  try {
    const key = safeRelativeKey(storageKey);
    const root = path.resolve(uploadRoot());
    const absolutePath = path.resolve(root, key);
    if (!absolutePath.startsWith(root + path.sep)) return null;
    return await fs.readFile(absolutePath);
  } catch {
    return null;
  }
}

export async function deletePrivateFile(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) return;
  try {
    const key = safeRelativeKey(storageKey);
    const root = path.resolve(uploadRoot());
    const absolutePath = path.resolve(root, key);
    if (!absolutePath.startsWith(root + path.sep)) return;
    await fs.unlink(absolutePath);
  } catch {
    // Missing files are fine.
  }
}

export function sanitizeDownloadName(name: string): string {
  return (name || 'resume').replace(/[\r\n"\\/]/g, '_').replace(/[^\w.\- ()]/g, '_').slice(0, 120) || 'resume';
}
