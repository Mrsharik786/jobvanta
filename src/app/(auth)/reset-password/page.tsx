import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/PasswordResetForms';

export const metadata: Metadata = { title: 'Reset password' };
export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const sp = await searchParams;
  const token = typeof sp.token === 'string' ? sp.token.trim().slice(0, 200) : '';
  return <ResetPasswordForm token={token} />;
}
