import { and, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { chatMessages, jobs } from '@/db/schema';
import { callAI, getAIProviderInfo, logAIUsage } from './provider';
import { isProfileMatchable } from '@/lib/jobs/match';
import { getJobById, searchJobs, type JobSearchParams } from '@/lib/jobs/search';
import { jobRowsToRecords } from '@/lib/jobs/convert';
import { canonicalSkill, skillCategory } from '@/lib/jobs/taxonomy';
import type { JobWithMatch, PublicUser } from '@/lib/types';
import { formatSalary, truncate } from '@/lib/utils';

export interface AssistantJobCard {
  id: string;
  title: string;
  companyName: string;
  location: string;
  workplaceType: string;
  employmentType: string;
  salaryText: string;
  matchScore: number | null;
  sourceName: string;
  matchedSkills: string[];
  link: string;
}

export interface AssistantReply {
  reply: string;
  jobs: AssistantJobCard[];
  filters: string[];
  provider: string;
  label: string;
  usedAI: boolean;
  meta?: Record<string, unknown>;
}

function toCard(job: JobWithMatch): AssistantJobCard {
  return {
    id: job.id,
    title: job.title,
    companyName: job.companyName,
    location: job.location,
    workplaceType: job.workplaceType,
    employmentType: job.employmentType,
    salaryText: formatSalary(job),
    matchScore: job.match?.score ?? null,
    sourceName: job.sourceName,
    matchedSkills: job.match?.matchedSkills.slice(0, 5) ?? [],
    link: `/jobs/${job.id}`,
  };
}

interface ParsedQuery {
  kind: 'search' | 'skills-advice' | 'career-no-degree' | 'interview' | 'help';
  params: JobSearchParams;
  filters: string[];
  missingLocation?: boolean;
  targetJobId?: string | null;
}

function parseSalary(message: string, lower: string): { annual: number | null; label: string | null; consumed: string[] } {
  const consumed: string[] = [];
  const currency = /(?:£|gbp)/i.test(message) ? 1.27 : /(?:€|eur)/i.test(message) ? 1.08 : /cad/i.test(message) ? 0.73 : /aud/i.test(message) ? 0.66 : 1;
  const hasPayContext = /\b(pay|pays|paying|salary|salaries|wage|earn|earning|make|making|minimum|at least|over|above|more than)\b|\$/i.test(lower);
  if (!hasPayContext) return { annual: null, label: null, consumed };

  const hourly = lower.match(/(?:\$\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:dollars?|usd|bucks)?)\s*(?:\/|per\s+|an?\s+)(?:hour|hr)\b/);
  if (hourly) {
    const value = parseFloat((hourly[1] || hourly[2] || '').replace(/,/g, ''));
    if (Number.isFinite(value) && value > 0) {
      consumed.push(hourly[0]);
      return { annual: Math.round(value * 2080 * currency), label: `Pay at least $${value}/hour (about $${Math.round(value * 2080).toLocaleString('en-US')}/year)`, consumed };
    }
  }
  const annualRange = lower.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/|per\s+|a\s+)(?:year|yr|annum)\b/);
  if (annualRange) {
    let value = parseFloat(annualRange[1]!.replace(/,/g, ''));
    if (annualRange[2]) value *= 1000;
    if (Number.isFinite(value) && value > 0) {
      consumed.push(annualRange[0]);
      return { annual: Math.round(value * currency), label: `Pay at least $${value.toLocaleString('en-US')}/year`, consumed };
    }
  }
  const money = lower.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/);
  if (money) {
    let value = parseFloat(money[1]!.replace(/,/g, ''));
    if (money[2]) value *= 1000;
    const after = lower.slice((money.index ?? 0) + money[0].length, (money.index ?? 0) + money[0].length + 28);
    if (Number.isFinite(value) && value > 0) {
      consumed.push(money[0]);
      if (/hour|hr\b/.test(after)) {
        return { annual: Math.round(value * 2080 * currency), label: `Pay at least $${value}/hour (about $${Math.round(value * 2080).toLocaleString('en-US')}/year)`, consumed };
      }
      if (/month|\bmo\b/.test(after)) {
        return { annual: Math.round(value * 12 * currency), label: `Pay at least $${value.toLocaleString('en-US')}/month`, consumed };
      }
      if (value < 300 && !money[2] && /\b(hour|hourly)\b/.test(lower)) {
        return { annual: Math.round(value * 2080 * currency), label: `Pay at least $${value}/hour (about $${Math.round(value * 2080).toLocaleString('en-US')}/year)`, consumed };
      }
      return { annual: Math.round(value * currency), label: `Pay at least $${value.toLocaleString('en-US')}${money[2] ? 'k' : ''}/year`, consumed };
    }
  }
  const bare = lower.match(/(?:at least|minimum(?: of)?|over|above|more than)\s+([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/|per\s+|an?\s+)?(hour|hr|year|annum)?/);
  if (bare) {
    let value = parseFloat(bare[1]!.replace(/,/g, ''));
    if (bare[2]) value *= 1000;
    if (Number.isFinite(value) && value > 0) {
      consumed.push(bare[0]);
      const period = bare[3] || '';
      if (/hour|hr/.test(period) || (value <= 300 && /hour|hr/.test(lower))) {
        return { annual: Math.round(value * 2080 * currency), label: `Pay at least $${value}/hour (about $${Math.round(value * 2080).toLocaleString('en-US')}/year)`, consumed };
      }
      return { annual: Math.round(value * currency), label: `Pay at least $${value.toLocaleString('en-US')}${bare[2] ? 'k' : ''}/year`, consumed };
    }
  }
  return { annual: null, label: null, consumed };
}

const ROLE_STOPWORDS = new Set([
  'find', 'show', 'me', 'jobs', 'job', 'role', 'roles', 'position', 'positions', 'work', 'working', 'want', 'need', 'needs', 'looking',
  'for', 'that', 'which', 'with', 'my', 'i', 'im', 'i\'m', 'can', 'get', 'qualify', 'qualified', 'fits', 'fit', 'match', 'matches',
  'matching', 'experience', 'resume', 'cv', 'profile', 'opportunities', 'opportunity', 'good', 'great', 'best', 'suitable', 'right', 'now',
  'currently', 'please', 'help', 'at', 'least', 'pay', 'pays', 'paying', 'per', 'hour', 'year', 'month', 'remote', 'near', 'around', 'in',
  'a', 'an', 'the', 'to', 'of', 'on', 'and', 'or', 'is', 'are', 'do', 'does', 'what', 'where', 'how', 'who', 'mine', 'from', 'as', 'by',
  'be', 'any', 'some', 'also', 'more', 'into', 'about', 'there', 'their', 'have', 'has', 'would', 'should', 'could', 'will', 'not', 'no',
  'without', 'college', 'degree', 'entry', 'level', 'new', 'first', 'time', 'paying', 'salary', 'salaries', 'wage', 'earn', 'earning',
  'make', 'making', 'dollar', 'dollars', 'usd', 'hourly', 'full', 'part', 'time', 'internship', 'internships', 'intern', 'apprenticeship',
  'apprenticeships', 'apprentice', 'opportunity', 'open', 'available', 'using', 'based', 'hire', 'hiring', 'company', 'companies',
]);

const ROLE_SYNONYMS: Record<string, string> = {
  nurses: 'nurse', teachers: 'teacher', developers: 'developer', engineers: 'engineer', accountants: 'accountant', drivers: 'driver',
  assistants: 'assistant', receptionists: 'receptionist', cashiers: 'cashier', baristas: 'barista', welders: 'welder', electricians: 'electrician',
  plumbers: 'plumber', technicians: 'technician', designers: 'designer', managers: 'manager', analysts: 'analyst', writers: 'writer', cooks: 'cook',
  servers: 'server', tutors: 'tutor', caregivers: 'caregiver', cleaners: 'cleaner', warehouse: 'warehouse', programmes: 'program',
};

const NON_LOCATION_WORDS = new Set([
  'healthcare', 'tech', 'technology', 'marketing', 'finance', 'retail', 'hospitality', 'sales', 'it', 'customer', 'service', 'support',
  'education', 'engineering', 'design', 'operations', 'logistics', 'writing', 'data', 'software', 'remote', 'general', 'entry', 'this', 'that',
  'which', 'my', 'field', 'the', 'a', 'an', 'one', 'any', 'all', 'areas', 'roles', 'jobs', 'companies', 'positions',
]);

function parseQuery(message: string, profileLocation: string): ParsedQuery {
  const lower = message.toLowerCase();
  const filters: string[] = [];

  const wantsSkillsAdvice = /\b(what|which)\s+skills?\s+(should|can|do)\s+i\s+(learn|study|build|develop)|\bskills?\s+to\s+learn\b|\bupskill\b|\blearn\b.*\b(earn|salary|more|pay)\b|\bhow\s+can\s+i\s+(earn|make)\s+more\b/i.test(lower);
  if (wantsSkillsAdvice) return { kind: 'skills-advice', params: {}, filters: [] };

  const wantsNoDegree = /\b(without|no)\s+(a\s+)?(college|degree|university)\b|\bcareers?\b.*\b(without|no)\b.*\b(college|degree)\b|\bwhat\s+can\s+i\s+do\s+without\b/i.test(lower);
  if (wantsNoDegree) return { kind: 'career-no-degree', params: {}, filters: ['No degree required'] };

  const wantsInterview = /\b(interview|interviews)\b/.test(lower) && /\b(prepare|prep|practice|questions?|ready|help)\b/.test(lower);
  if (wantsInterview) return { kind: 'interview', params: {}, filters: [] };

  const params: JobSearchParams = { sort: 'match', page: 1, limit: 6 };
  const salary = parseSalary(message, lower);
  if (salary.annual) {
    params.minSalaryAnnual = salary.annual;
    if (salary.label) filters.push(salary.label);
  }

  const isRemote = /\b(remote|work from home|wfh|telecommute|from home)\b/.test(lower);
  if (isRemote) {
    params.workplace = 'REMOTE';
    filters.push('Remote only');
  }

  const isInternship = /\binternships?\b|\bintern\b/.test(lower) && !/no internships?/.test(lower);
  const isApprenticeship = /\bapprenticeships?\b|\bapprentice\b/.test(lower);
  if (isInternship) {
    params.category = 'internships';
    filters.push('Internships');
  } else if (isApprenticeship) {
    params.category = 'apprenticeships';
    filters.push('Apprenticeships');
  } else if (/\bentry[- ]level\b|\bfirst job\b|\bno experience\b|\bgraduate\b|\bjunior\b|\bbeginner\b/.test(lower)) {
    params.category = 'entry';
    filters.push('Entry level / no experience required');
  }

  if (/\b(no degree|without (a )?degree|without college|no college|degree not required)\b/.test(lower)) {
    params.noDegree = true;
    filters.push('No degree required');
  }

  const nearMe = /\b(near me|nearby|close to me|around me|in my area|where i live)\b/.test(lower);
  let location = '';
  let locMatch: RegExpMatchArray | null = null;
  if (nearMe) {
    location = profileLocation.trim();
    if (!location) return { kind: 'search', params: {}, filters, missingLocation: true };
  } else {
    locMatch = message.match(/\b(?:in|near|around|within)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'\-]+?)(?=\s+(?:that|which|paying|with|for|as|and|jobs?|roles?|positions?|opportunities?|work)\b|[?.!,]|$)/i);
    if (locMatch) {
      const candidate = locMatch[1]!.trim().replace(/\s+/g, ' ');
      const words = candidate.toLowerCase().split(/\s+/);
      if (candidate.length >= 2 && candidate.length <= 50 && !words.every((w) => NON_LOCATION_WORDS.has(w))) {
        location = candidate;
      }
    }
  }
  if (location) {
    params.location = location;
    filters.push(`Location: ${location}`);
  }

  let remainder = message;
  if (salary.consumed.length) {
    for (const piece of salary.consumed) {
      if (piece) remainder = remainder.replace(new RegExp(piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' ');
    }
  }
  remainder = remainder
    .replace(/\b(?:near me|nearby|close to me|around me|in my area|where i live)\b/gi, ' ')
    .replace(/\b(?:in|near|around)\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'\-]+?(?=\s+(?:that|which|paying|with|for|as|and|jobs?|roles?|positions?|opportunities?|work)\b|[?.!,]|$)/gi, ' ');
  if (locMatch && location && locMatch[0].toLowerCase().includes(location.toLowerCase())) {
    remainder = remainder.replace(locMatch[0], ' ');
  }
  const tokens = remainder
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !ROLE_STOPWORDS.has(t) && !/^\d+$/.test(t))
    .map((t) => ROLE_SYNONYMS[t] ?? t)
    .slice(0, 6);
  if (tokens.length > 0) {
    params.q = tokens.join(' ');
  }
  return { kind: 'search', params, filters };
}

function compactProfile(user: PublicUser): string {
  const p = user.profile;
  return JSON.stringify({
    name: user.name,
    location: p.location || user.location,
    yearsExperience: p.yearsExperience,
    highestEducation: p.highestEducation,
    skills: [...p.skills, ...p.technicalSkills, ...p.professionalSkills].slice(0, 24),
    desiredTitle: p.desiredTitle,
    workPreference: p.workPreference,
    desiredSalaryMin: p.desiredSalaryMin,
    desiredSalaryPeriod: p.desiredSalaryPeriod,
    careerPaths: p.careerPaths.map((c) => c.title),
    latestRole: p.experience[0] ? `${p.experience[0].title} at ${p.experience[0].company}` : null,
    hasResumeData: Boolean(p.skills.length || p.experience.length || p.education.length),
  }).slice(0, 3000);
}

function currencyPeriodLabel(annual: number): string {
  if (annual % 2080 === 0 && annual / 2080 < 300) return `$${annual / 2080}/hour`;
  return `$${annual.toLocaleString('en-US')}/year`;
}

async function fallbackSearchReply(user: PublicUser, parsed: ParsedQuery, jobs: JobWithMatch[], total: number, profileUsed: boolean): Promise<string> {
  const p = user.profile;
  const filterText = parsed.filters.length ? parsed.filters.join(' · ') : 'your search';
  const lines: string[] = [];
  if (parsed.missingLocation) {
    return 'I can search near you, but your profile does not have a location yet. Add your city and country in Settings or Profile, then ask me again. You can also ask for remote jobs.';
  }
  if (jobs.length === 0) {
    if (!profileUsed && (parsed.params.q || parsed.params.workplace || parsed.params.minSalaryAnnual)) {
      lines.push(`I could not find active listings that match ${filterText}${parsed.params.q ? ` for “${parsed.params.q}”` : ''}. Try fewer filters, a wider location, or a lower pay threshold.`);
    } else {
      lines.push(`I could not find active listings for ${filterText}${parsed.params.q ? ` (“${parsed.params.q}”)` : ''}. Try fewer filters or a different role keyword.`);
    }
    if (p.skills.length || p.experience.length) lines.push('Your profile is still on file, so I can rank any new search by your skills and experience.');
    else lines.push('Upload a resume or add skills in your profile so I can rank jobs by fit.');
    return lines.join(' ');
  }
  const top = jobs[0]!;
  lines.push(`I found ${total} active listing${total === 1 ? '' : 's'} for ${filterText}${parsed.params.q ? ` (“${parsed.params.q}”)` : ''}.`);
  if (profileUsed) lines.push(`I ranked them against your profile. The closest match is ${top.title} at ${top.companyName}${top.match ? ` (${top.match.score}% match)` : ''}.`);
  else {
    lines.push(`The newest listing is ${top.title} at ${top.companyName}.`);
    lines.push('Your profile has no resume details yet, so I cannot rank fit. Upload a resume or add skills to unlock match scores.');
  }
  if (jobs.some((j) => j.match?.missingSkills.length)) lines.push('Open a job to see which requirements you meet and which ones are missing.');
  lines.push('Match scores are estimates from your profile, not a guarantee of eligibility.');
  return lines.join(' ');
}

async function skillsAdvice(user: PublicUser, providerState: { provider: string; label: string; usedAI: boolean }): Promise<AssistantReply> {
  const started = Date.now();
  const userSkills = new Set([...user.profile.skills, ...user.profile.technicalSkills, ...user.profile.professionalSkills].map((s) => canonicalSkill(s).toLowerCase()));
  const result = await searchJobs({ sort: 'salary', limit: 48, page: 1, minSalaryAnnual: 60000 }, user);
  const counts = new Map<string, { count: number; examples: string[] }>();
  const generic = new Set(['Communication', 'Teamwork', 'Problem Solving', 'Time Management', 'Adaptability', 'Leadership', 'Attention to Detail', 'Organization', 'Work Ethic', 'Customer Focus', 'Interpersonal Skills', 'Analytical Thinking', 'Creativity', 'Decision Making', 'Active Listening', 'Presentation Skills', 'Organizational Skills']);
  for (const job of result.jobs) {
    for (const skill of job.skillsRequired) {
      const key = canonicalSkill(skill);
      if (userSkills.has(key.toLowerCase()) || generic.has(key)) continue;
      const cat = skillCategory(key);
      if (cat === 'transferable') continue;
      const entry = counts.get(key) ?? { count: 0, examples: [] };
      entry.count += 1;
      if (entry.examples.length < 2) entry.examples.push(`${job.title} at ${job.companyName}`);
      counts.set(key, entry);
    }
  }
  const ranked = Array.from(counts.entries()).sort((a, b) => b[1].count - a[1].count).slice(0, 8);
  const cardJobs = result.jobs.slice(0, 4).map(toCard);
  if (result.total === 0) {
    return { reply: 'I could not find active listings with disclosed pay of $60,000 or more in the current index. As listings arrive, ask me again and I will compare their required skills with your profile.', jobs: [], filters: ['Pay $60,000+/year'], provider: 'local', label: providerState.label, usedAI: false };
  }
  const topPay = result.jobs[0]?.salaryAnnualUsdMax ? ` up to $${Math.round(result.jobs[0].salaryAnnualUsdMax / 1000)}k` : '';
  let reply: string;
  if (ranked.length === 0) {
    reply = `I checked ${result.total} active listings paying $60,000 or more${topPay ? ` (top listed range${topPay})` : ''}. I did not find required skills missing from your profile. Add more detail to your resume if your skills list is short, or explore the higher-paying roles below.`;
  } else {
    const skillLines = ranked.map(([skill, info], i) => `${i + 1}. ${skill} — requested in ${info.count} of these listings (e.g., ${info.examples.join('; ')})`).join('\n');
    reply = `I checked ${result.total} active listings paying $60,000 or more${topPay ? ` (top listed range${topPay})` : ''} and compared their required skills with your profile. The most requested skills not yet in your profile are:\n\n${skillLines}\n\nThese are real requirements from current listings. Pick one and look for a short course, certificate, or practice project that builds it. I have not verified which courses are best.`;
  }
  return { reply, jobs: cardJobs, filters: ['Pay $60,000+/year', 'Skills gap from active listings'], provider: 'local', label: providerState.label, usedAI: false };
}

async function careerWithoutDegree(user: PublicUser, providerState: { provider: string; label: string; usedAI: boolean }): Promise<AssistantReply> {
  const result = await searchJobs({ noDegree: true, sort: 'match', limit: 6, page: 1 }, user);
  const broad = await searchJobs({ noDegree: true, sort: 'recent', limit: 48, page: 1 }, user);
  const catCounts = new Map<string, number>();
  for (const job of broad.jobs) catCounts.set(job.category || job.industry || 'General', (catCounts.get(job.category || job.industry || 'General') ?? 0) + 1);
  const topCats = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const paths = user.profile.careerPaths.slice(0, 3);
  const lines: string[] = [];
  if (paths.length) {
    lines.push(`Based on your resume, your strongest career directions are: ${paths.map((p) => p.title).join(', ')}.`);
  } else {
    lines.push('You do not need a college degree to start a strong career. Focus on roles that hire for skills, certifications, and demonstrated ability.');
  }
  if (broad.total > 0) {
    lines.push(`In the current JOBVANTA index, ${broad.total} active listings state no degree requirement or only a high-school diploma/GED. The largest groups${topCats.length ? ` are ${topCats.map(([c, n]) => `${c} (${n})`).join(', ')}` : ''}.`);
    if (result.jobs[0]) {
      const top = result.jobs[0];
      lines.push(`Your closest current match is ${top.title} at ${top.companyName}${top.match ? ` (${top.match.score}% match)` : ''}.`);
    }
  } else {
    lines.push('There are no active listings in the current index that explicitly state no degree requirement. Many employers still hire without a degree when you show the right skills. Ask me to find jobs by role or skill.');
  }
  lines.push('Always read each listing’s full requirements. “No degree stated” can still mean equivalent experience or a certification is expected.');
  return {
    reply: lines.join(' '),
    jobs: result.jobs.slice(0, 4).map(toCard),
    filters: ['No degree required / high-school diploma only'],
    provider: 'local',
    label: providerState.label,
    usedAI: false,
  };
}

async function interviewReply(user: PublicUser, targetJobId: string | null | undefined, providerState: { provider: string; label: string; usedAI: boolean }): Promise<AssistantReply> {
  let target: JobWithMatch | null = null;
  if (targetJobId) {
    const found = await getJobById(targetJobId, user);
    if (found) target = found.job;
  }
  if (!target) {
    const searched = await searchJobs({ sort: 'match', limit: 1, page: 1 }, user);
    target = searched.jobs[0] ?? null;
  }
  if (!target) {
    return {
      reply: 'I can help you prepare once there is a job to focus on. Upload your resume so I can rank suitable jobs, then open a job and choose “Prepare for interview” for role-specific questions and answer suggestions built from your real experience.',
      jobs: [],
      filters: [],
      provider: 'local',
      label: providerState.label,
      usedAI: false,
    };
  }
  const match = target.match;
  const topSkills = match?.matchedSkills.slice(0, 3).join(', ') || 'your listed skills';
  const gapSkills = match?.missingSkills.slice(0, 2).join(', ');
  return {
    reply: `Let’s prepare for ${target.title} at ${target.companyName}. Open the job and use “Prepare for interview” to get role-specific practice questions with suggested answers based only on your experience.\n\n1. Start with a 60–90 second “Tell me about yourself” answer that connects your real background to ${target.skillsRequired.slice(0, 3).join(', ') || 'the role'}.\n2. Prepare one specific STAR example for each of these strengths: ${topSkills}.${gapSkills ? `\n3. Be honest about gaps. This role mentions ${gapSkills}; prepare a direct answer that connects to your closest real strength and a concrete learning plan.` : '\n3. Review the full job description and pick two questions to ask the interviewer.'}\n\nI cannot guarantee interview outcomes, and practice answers should always use your real examples.`,
    jobs: [toCard(target)],
    filters: match ? [`Selected match: ${match.score}%`] : [],
    provider: 'local',
    label: providerState.label,
    usedAI: false,
  };
}

export async function handleAssistantMessage(user: PublicUser, message: string, jobId?: string | null): Promise<AssistantReply> {
  const started = Date.now();
  const info = getAIProviderInfo();
  const providerState = { provider: info.configured ? info.provider : 'local', label: info.configured ? `${info.label}${info.model ? ` · ${info.model}` : ''}` : info.label, usedAI: false };
  const profileLocation = user.profile.location || user.location || user.profile.preferredLocations[0] || '';
  const parsed = parseQuery(message, profileLocation);
  let jobs: JobWithMatch[] = [];
  let total = 0;
  let profileUsed = false;
  let fallback = '';
  let filters = parsed.filters;
  let meta: Record<string, unknown> = {};

  if (parsed.kind === 'skills-advice') {
    const res = await skillsAdvice(user, providerState);
    await logAIUsage({ userId: user.id, operation: 'assistant', provider: 'local', model: 'Rules-based search', durationMs: Date.now() - started });
    return res;
  }
  if (parsed.kind === 'career-no-degree') {
    const res = await careerWithoutDegree(user, providerState);
    await logAIUsage({ userId: user.id, operation: 'assistant', provider: 'local', model: 'Rules-based search', durationMs: Date.now() - started });
    return res;
  }
  if (parsed.kind === 'interview') {
    const res = await interviewReply(user, jobId, providerState);
    await logAIUsage({ userId: user.id, operation: 'assistant', provider: 'local', model: 'Rules-based search', durationMs: Date.now() - started });
    return res;
  }

  if (parsed.missingLocation) {
    fallback = await fallbackSearchReply(user, parsed, [], 0, false);
  } else {
    const canMatch = isProfileMatchable(user.profile);
    const searchParams = { ...parsed.params, sort: canMatch ? ('match' as const) : ('recent' as const) };
    const result = await searchJobs(searchParams, user);
    jobs = result.jobs;
    total = result.total;
    profileUsed = result.profileUsed;
    meta = { params: parsed.params, resultCount: result.total, profileUsed };
    fallback = await fallbackSearchReply(user, parsed, jobs, total, profileUsed);
  }

  let reply = fallback;
  let usedAI = false;
  let provider = 'local';
  let label = 'Built-in search + analysis';

  if (info.configured) {
    const jobList = jobs.map((j) => ({
      title: j.title,
      company: j.companyName,
      location: j.location,
      pay: formatSalary(j) || 'not stated',
      match: j.match?.score ?? null,
      matchedSkills: j.match?.matchedSkills.slice(0, 5) ?? [],
      missingSkills: j.match?.missingSkills.slice(0, 5) ?? [],
      link: `/jobs/${j.id}`,
    }));
    const result = await callAI({
      userId: user.id,
      operation: 'assistant',
      system:
        'You are JOBVANTA’s career assistant. Answer using ONLY the real search results and candidate profile supplied. Never invent job listings, employers, salaries, or candidate qualifications. Never promise an interview or job offer. If there are zero jobs, say so and suggest relaxing a filter. Keep the answer concise (max 180 words). Use natural, encouraging English. Return plain text.',
      maxTokens: 450,
      temperature: 0.4,
      prompt: `User question: ${message}
Interpreted filters: ${filters.join(', ') || 'none'}
Total active matches: ${total}
Candidate profile: ${compactProfile(user)}
Search results (real listings): ${JSON.stringify(jobList)}

Write the reply now. Mention that scores are estimates from the profile and not a guarantee when you discuss fit.`,
    });
    if (result?.text) {
      reply = result.text;
      usedAI = true;
      provider = result.provider;
      label = `${info.label}${result.model ? ` · ${result.model}` : ''}`;
    }
  }
  if (!usedAI) {
    await logAIUsage({ userId: user.id, operation: 'assistant', provider: 'local', model: 'Rules-based search', durationMs: Date.now() - started });
  }
  return { reply, jobs: jobs.map(toCard), filters, provider, label, usedAI, meta };
}

export async function saveChatMessage(userId: string, role: 'user' | 'assistant', content: string, jobs?: AssistantJobCard[], meta?: Record<string, unknown>): Promise<string | null> {
  try {
    const db = await getDb();
    const inserted = await db
      .insert(chatMessages)
      .values({ userId, role, content: content.slice(0, 8000), jobs: jobs ?? null, meta: meta ?? null })
      .returning({ id: chatMessages.id });
    return inserted[0]?.id ?? null;
  } catch (error) {
    console.error('Failed to save chat message', error);
    return null;
  }
}

export async function getChatHistory(userId: string, limit = 40) {
  const db = await getDb();
  const rows = await db.select().from(chatMessages).where(eq(chatMessages.userId, userId)).orderBy(sql`${chatMessages.createdAt} asc`).limit(limit);
  return rows;
}

export async function clearChatHistory(userId: string): Promise<void> {
  const db = await getDb();
  await db.delete(chatMessages).where(eq(chatMessages.userId, userId));
}

export { inArray, jobs, and, jobRowsToRecords, truncate, currencyPeriodLabel };
