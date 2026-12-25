import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Create your account' };
export const dynamic = 'force-dynamic';

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === 'ADMIN' ? '/admin' : user.role === 'EMPLOYER' ? '/employer' : '/home');
  const sp = await searchParams;
  return <AuthForm mode="register" initialRole={sp.role === 'employer' ? 'EMPLOYER' : 'USER'} />;
}
