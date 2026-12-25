import type { Metadata } from 'next';
import { VerifyEmailClient } from '@/components/PasswordResetForms';

export const metadata: Metadata = { title: 'Verify email' };
export const dynamic = 'force-dynamic';

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const sp = await searchParams;
  const token = typeof sp.token === 'string' ? sp.token.trim().slice(0, 200) : '';
  return <VerifyEmailClient token={token} />;
}
