import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());
import { parseResumeText } from '../src/lib/resume/parser';
import { buildProfileFromResume, normalizeSettings } from '../src/lib/schemas';
import { EMPTY_PROFILE, type PublicUser } from '../src/lib/types';
import { searchJobs, getFeed, getJobFacets } from '../src/lib/jobs/search';
import { handleAssistantMessage } from '../src/lib/ai/assistant';
import { generateCoverLetter, generateInterviewPrep } from '../src/lib/ai/app-assistant';

const RESUME = `ALEX MORGAN
Austin, TX | alex.morgan@example.com | (512) 555-0142 | linkedin.com/in/alexmorgan

PROFESSIONAL SUMMARY
Customer support professional with 4 years of experience helping customers resolve billing, account, and product issues.

SKILLS
Customer Service, CRM, Zendesk, Salesforce, Microsoft Excel, Communication, Troubleshooting, Data Entry, Scheduling, Administrative Support, Active Listening

EXPERIENCE
Customer Support Specialist | BrightWave Solutions | Austin, TX | Jan 2022 - Present
• Resolved 40+ customer tickets per day while maintaining a 96% satisfaction score.
• Improved first-response time by 25% by creating a shared reply library.
Administrative Assistant | Lakeside Realty | Austin, TX | Jun 2020 - Dec 2021
• Scheduled 20+ appointments weekly and maintained accurate client records.
• Prepared reports in Microsoft Excel and supported front desk operations.

EDUCATION
Associate of Science in Business Administration
Austin Community College, 2020

CERTIFICATIONS
Customer Service Excellence Certificate

LANGUAGES
English (Native), Spanish (Professional)`;

async function main() {
  const parsed = parseResumeText(RESUME);
  console.log('PARSED', JSON.stringify({ name: parsed.name, email: parsed.email, phone: parsed.phone, location: parsed.location, years: parsed.yearsExperience, edu: parsed.education, exp: parsed.experience.map(e => ({t:e.title,c:e.company,s:e.startDate,e:e.endDate,d:(e.description||'').slice(0,60)})), skills: parsed.skills, certs: parsed.certifications, langs: parsed.languages, paths: parsed.careerPaths.map(p => `${p.title}:${p.fit}`), ats: parsed.atsScore }, null, 2));
  const profile = buildProfileFromResume(parsed, { ...EMPTY_PROFILE, location: 'Austin, TX', workPreference: 'ANY' });
  profile.openToWork = true;
  const user: PublicUser = { id: '00000000-0000-4000-8000-000000000000', email: 'alex@example.com', name: parsed.name || 'Alex Morgan', role: 'USER', plan: 'FREE', headline: '', location: 'Austin, TX', phone: '', avatarUrl: null, profile, settings: { notifications: normalizeSettings({}).notifications }, onboarded: true, emailVerified: true, createdAt: new Date().toISOString() };
  const facets = await getJobFacets();
  console.log('FACETS', facets.totalActive, facets.sources, facets.industries.slice(0, 8));
  const res = await searchJobs({ sort: 'match', limit: 5 }, user);
  console.log('TOP MATCHES', res.total, res.jobs.map(j => `${j.match?.score}% ${j.title} @ ${j.companyName} [${j.location}] src=${j.source} salary=${j.salaryMin}-${j.salaryMax} ${j.salaryCurrency}/${j.salaryPeriod}`));
  console.log('TOP REASONS', res.jobs[0]?.match?.reasons, res.jobs[0]?.match?.missingSkills);
  for (const cat of ['recent','near','remote','entry','no-experience','internships','apprenticeships','high-paying','skills','may-qualify'] as const) {
    const f = await getFeed(user, cat, 3);
    console.log('FEED', cat, f.jobs.length, f.jobs.map(j => j.title).slice(0,2), f.message || '');
  }
  const topJob = await import('../src/lib/jobs/search').then(m => m.getJobById(res.jobs[0]!.id, user));
  if (topJob) {
    console.log('DETAIL', topJob.job.title, topJob.job.requirements.slice(0,2));
    const cl = await generateCoverLetter(user, topJob.job); console.log('COVER', cl.provider, cl.content.slice(0, 220).replace(/\n/g,' | '));
    const iv = await generateInterviewPrep(user, topJob.job); console.log('INTERVIEW', iv.questions.length, iv.questions.map(q => q.question));
  }
  for (const q of ['What jobs can I get with my resume?', 'Find jobs that pay at least $25 per hour', 'Find remote jobs I qualify for', 'What careers can I pursue without college?', 'What skills should I learn to earn more?', 'Find internships near me', 'Help me prepare for this interview', 'Find jobs that match my experience']) {
    const r = await handleAssistantMessage(user, q);
    console.log('ASSISTANT', JSON.stringify(q), '=>', r.reply.slice(0, 260).replace(/\n/g, ' '), '| jobs:', r.jobs.length, '| filters:', r.filters.join(', '));
  }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
