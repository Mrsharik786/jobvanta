import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Use a private temporary PGlite database so this test never touches .data/pg.
delete process.env.DATABASE_URL;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobvanta-lock-test-'));
process.env.PGLITE_DATA_DIR = tempDir;

import { acquireUpdaterLock, getUpdaterLock, releaseUpdaterLock, UPDATER_LOCK_TTL_MS } from '../src/lib/jobs/updater';

test('updater lock is exclusive, owner-checked, and expires after its lease', async () => {
  const now = Date.now();
  assert.equal(await acquireUpdaterLock('owner-a', now), true);
  assert.equal(await acquireUpdaterLock('owner-b', now + 1000), false, 'a live lock must not be replaced');

  const held = await getUpdaterLock();
  assert.equal(held?.owner, 'owner-a');
  assert.equal(held?.expiresAt, now + UPDATER_LOCK_TTL_MS);

  await releaseUpdaterLock('owner-b');
  assert.equal((await getUpdaterLock())?.owner, 'owner-a', 'another owner must not release the lock');

  await releaseUpdaterLock('owner-a');
  assert.equal(await getUpdaterLock(), null);
  assert.equal(await acquireUpdaterLock('owner-b', now + 2000), true);

  // An expired lease is ignored and can be taken over by a new owner.
  await releaseUpdaterLock('owner-b');
  const old = now - UPDATER_LOCK_TTL_MS - 1000;
  assert.equal(await acquireUpdaterLock('owner-old', old), true);
  assert.equal(await getUpdaterLock(), null, 'an expired lock is not reported as held');
  assert.equal(await acquireUpdaterLock('owner-new', now), true);
  assert.equal((await getUpdaterLock())?.owner, 'owner-new');
  await releaseUpdaterLock('owner-new');
  assert.equal(await getUpdaterLock(), null);
});

test.after(async () => {
  const g = globalThis as typeof globalThis & { __jobvantaPglite?: { close?: () => Promise<void> } };
  await g.__jobvantaPglite?.close?.();
  fs.rmSync(tempDir, { recursive: true, force: true });
});
