import path from 'node:path';
import fs from 'node:fs';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import * as schema from './schema';

export type Database = PgDatabase<any, typeof schema>;

type DbGlobal = typeof globalThis & {
  __jobsterDbPromise?: Promise<Database>;
  __jobsterPool?: Pool;
  __jobsterPglite?: PGlite;
};

const g = globalThis as DbGlobal;

async function createDb(): Promise<Database> {
  const migrationsFolder = path.join(process.cwd(), 'drizzle');
  const url = process.env.DATABASE_URL?.trim();

  if (url) {
    const needsSsl = /sslmode=(require|verify-ca|verify-full)/i.test(url) || /render\.com|neon\.tech|supabase\.co/i.test(url);
    const pool = new Pool({
      connectionString: url,
      max: Number(process.env.DATABASE_POOL_MAX || 10),
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
    g.__jobsterPool = pool;
    const db = drizzlePg(pool, { schema, casing: 'snake_case' });
    await migratePg(db, { migrationsFolder });
    return db as unknown as Database;
  }

  // Local development / preview: real PostgreSQL engine compiled to WebAssembly.
  // Data is stored in .data/pg and survives restarts.
  const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), '.data', 'pg');
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  g.__jobsterPglite = client;
  const db = drizzlePglite(client, { schema, casing: 'snake_case' });
  await migratePglite(db, { migrationsFolder });
  return db as unknown as Database;
}

export function getDb(): Promise<Database> {
  if (!g.__jobsterDbPromise) {
    g.__jobsterDbPromise = createDb().catch((err) => {
      g.__jobsterDbPromise = undefined;
      throw err;
    });
  }
  return g.__jobsterDbPromise;
}

export { schema };
