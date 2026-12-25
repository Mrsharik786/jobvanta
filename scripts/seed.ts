import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());
import { eq } from 'drizzle-orm';
import { getDb } from '../src/db';
import { users } from '../src/db/schema';
import { hashPassword, isAdminEmail } from '../src/lib/auth';
import { DEFAULT_SETTINGS, EMPTY_PROFILE } from '../src/lib/types';

async function main() {
  const db = await getDb();
  const email = (process.env.ADMIN_EMAIL || 'admin@jobvanta.local').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existing[0]) {
    if (existing[0].role !== 'ADMIN' && (isAdminEmail(email) || process.env.FORCE_ADMIN === 'true')) {
      await db.update(users).set({ role: 'ADMIN', emailVerifiedAt: existing[0].emailVerifiedAt ?? new Date(), updatedAt: new Date() }).where(eq(users.id, existing[0].id));
      console.log(`Upgraded ${email} to ADMIN.`);
    } else {
      console.log(`Admin account already exists: ${email}`);
    }
    return;
  }

  if (!password || password.length < 8) {
    console.warn('ADMIN_PASSWORD is missing or shorter than 8 characters. Set it in .env.local and run npm run db:seed again.');
    return;
  }

  await db.insert(users).values({
    name: 'JOBVANTA Admin',
    email,
    passwordHash: hashPassword(password),
    role: 'ADMIN',
    profile: { ...EMPTY_PROFILE, openToWork: false, searchable: false },
    settings: { ...DEFAULT_SETTINGS },
    onboarded: true,
    emailVerifiedAt: new Date(),
  });
  console.log(`Created admin account: ${email}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
