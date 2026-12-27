'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Building2 } from 'lucide-react';
import { companySlug } from '@/lib/company';
import { timeAgo } from '@/lib/utils';
import { CompanyAvatar, EmptyState } from './ui';
import { FollowCompanyButton } from './FollowCompanyButton';

export interface FollowedCompanyItem {
  companyKey: string;
  companyName: string;
  createdAt: string;
  remoteJobs: number;
  newestJobTitle: string | null;
  newestJobAt: string | null;
}

/** Signed-in list of followed companies. Unfollowing removes the company from the list. */
export function FollowedCompaniesList({ companies: initial, signedIn }: { companies: FollowedCompanyItem[]; signedIn: boolean }) {
  const [companies, setCompanies] = useState(initial);

  if (companies.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        title="You do not follow any companies yet"
        description="Open a remote company page and select Follow company, or use the bell button next to a company in the Nomad Center. JOBVANTA sends an alert when a new remote job from that company is discovered."
        action={<Link href="/nomad" className="btn btn-primary btn-sm">Find remote companies</Link>}
      />
    );
  }

  return (
    <div className="space-y-3">
      {companies.map((company) => (
        <article key={company.companyKey} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <CompanyAvatar name={company.companyName} />
            <div className="min-w-0">
              <Link href={`/nomad/companies/${companySlug(company.companyName)}`} className="block truncate font-display text-sm font-bold text-ink hover:text-brand hover:underline">
                {company.companyName}
              </Link>
              <p className="mt-0.5 truncate text-xs text-muted">
                {company.remoteJobs > 0
                  ? `${company.remoteJobs} active remote job${company.remoteJobs === 1 ? '' : 's'}`
                  : 'No active remote jobs right now'}
                {company.newestJobTitle ? ` · Newest: ${company.newestJobTitle}` : ''}
              </p>
              <p className="text-[11px] text-muted">
                {company.newestJobAt ? `Newest listing found ${timeAgo(company.newestJobAt)}` : `Followed ${timeAgo(company.createdAt)}`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link href={`/nomad?company=${encodeURIComponent(company.companyName)}`} className="btn btn-secondary btn-sm">
              See remote jobs
            </Link>
            <FollowCompanyButton
              companyName={company.companyName}
              initialFollowed
              signedIn={signedIn}
              onChanged={(followed) => {
                if (!followed) setCompanies((prev) => prev.filter((item) => item.companyKey !== company.companyKey));
              }}
            />
          </div>
        </article>
      ))}
    </div>
  );
}
