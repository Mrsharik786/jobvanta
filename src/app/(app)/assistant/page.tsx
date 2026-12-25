import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getChatHistory } from '@/lib/ai/assistant';
import { getAIProviderInfo } from '@/lib/ai/provider';
import { AppShell } from '@/components/AppShell';
import { AssistantChat } from '@/components/AssistantChat';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'AI Career Assistant' };
export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  const user = await requireUser();
  if (user.role === 'EMPLOYER') redirect('/employer');
  if (user.role === 'ADMIN') redirect('/admin');
  const history = await getChatHistory(user.id, 40);
  const info = getAIProviderInfo();
  const messages = history.map((m) => ({
    id: m.id,
    role: m.role as 'user' | 'assistant',
    content: m.content,
    jobs: Array.isArray(m.jobs) ? (m.jobs as Array<{ id: string; title: string; companyName: string; location: string; workplaceType: string; employmentType: string; salaryText: string; matchScore: number | null; sourceName: string; matchedSkills: string[]; link: string }>) : [],
  }));

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Your career copilot"
        title="AI Career Assistant"
        description="Ask about live jobs, salaries, career changes, skill gaps, or interview preparation. The assistant queries real listings and grounds its answers in your profile."
      />
      <AssistantChat initialMessages={messages} providerLabel={info.label} aiConfigured={info.configured} />
    </AppShell>
  );
}
