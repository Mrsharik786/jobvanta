import type {
  EducationLevel,
  EmploymentType,
  ExperienceLevel,
  NormalizedJob,
  WorkplaceType,
} from '../types';
import { inferRemoteScope } from '../remote-prefs';
import { buildDedupeKey } from '../company';
import { canonicalizeSkillList, extractSkills } from './taxonomy';
import { normalizeWhitespace, slugify, truncate } from '../utils';

const FX_TO_USD: Record<string, number> = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  CAD: 0.73,
  AUD: 0.66,
  INR: 0.012,
  CHF: 1.12,
  SEK: 0.095,
  PLN: 0.25,
  BRL: 0.19,
  SGD: 0.74,
  JPY: 0.0067,
  ZAR: 0.055,
  MXN: 0.055,
  DKK: 0.145,
  NOK: 0.093,
};

export function annualizeSalary(amount: number | null | undefined, period: string | null | undefined, currency: string | null | undefined): number | null {
  if (amount == null || !Number.isFinite(amount) || amount <= 0) return null;
  const p = (period || 'YEAR').toUpperCase();
  let annual = amount;
  if (p.startsWith('HOUR')) annual = amount * 2080;
  else if (p.startsWith('DAY')) annual = amount * 260;
  else if (p.startsWith('WEEK')) annual = amount * 52;
  else if (p.startsWith('MONTH')) annual = amount * 12;
  const rate = FX_TO_USD[(currency || 'USD').toUpperCase()] ?? 1;
  return Math.round(annual * rate);
}

export function normalizePeriod(raw?: string | null): string {
  const t = (raw || '').toLowerCase();
  if (/hour|hourly|per hour|\/hr/.test(t)) return 'HOUR';
  if (/month|monthly|per month|\/mo/.test(t)) return 'MONTH';
  if (/day|daily|per day/.test(t)) return 'DAY';
  if (/week|weekly|per week/.test(t)) return 'WEEK';
  return 'YEAR';
}

export function inferEmploymentType(text: string, hint?: string | null): EmploymentType {
  const h = `${hint ?? ''} ${text.slice(0, 1200)}`.toLowerCase();
  if (/\b(intern|internship)\b/.test(h)) return 'INTERNSHIP';
  if (/\b(apprentice|apprenticeship)\b/.test(h)) return 'APPRENTICESHIP';
  if (/\b(freelance|freelancer)\b/.test(h)) return 'FREELANCE';
  if (/\b(part[- ]time)\b/.test(h)) return 'PART_TIME';
  if (/\b(contract|contractor|fixed[- ]term|fixed term)\b/.test(h)) return 'CONTRACT';
  if (/\b(temporary|temp role|seasonal)\b/.test(h)) return 'TEMPORARY';
  if (/\b(volunteer)\b/.test(h)) return 'VOLUNTEER';
  if (/\b(full[- ]time|permanent)\b/.test(h)) return 'FULL_TIME';
  return 'OTHER';
}

export function inferWorkplace(
  text: string,
  options?: { remoteHint?: boolean | null; location?: string; workplaceHint?: string | null },
): { isRemote: boolean; workplaceType: WorkplaceType } {
  const hint = (options?.workplaceHint || '').toLowerCase();
  const loc = (options?.location || '').toLowerCase();
  const head = text.slice(0, 600).toLowerCase();
  if (options?.remoteHint === true) return { isRemote: true, workplaceType: 'REMOTE' };
  if (hint.includes('remote')) return { isRemote: true, workplaceType: 'REMOTE' };
  if (hint.includes('hybrid')) return { isRemote: false, workplaceType: 'HYBRID' };
  if (hint.includes('onsite') || hint.includes('on-site') || hint.includes('on site') || hint.includes('office')) {
    return { isRemote: false, workplaceType: 'ONSITE' };
  }
  if (/\b(fully remote|100% remote|remote-first|remote first|work from home|work from anywhere|telecommute|remote position|remote role|remote job)\b/.test(head) || /\bremote\b/.test(loc)) {
    return { isRemote: true, workplaceType: 'REMOTE' };
  }
  if (/\bhybrid\b/.test(head) || /\bhybrid\b/.test(loc)) return { isRemote: false, workplaceType: 'HYBRID' };
  if (/\b(on[- ]?site|in[- ]office|in person)\b/.test(head)) return { isRemote: false, workplaceType: 'ONSITE' };
  return { isRemote: false, workplaceType: 'UNKNOWN' };
}

export function inferMinYears(text: string): number {
  const normalized = text.replace(/\u00a0/g, ' ');
  const patterns = [
    /(\d{1,2})\s*\+?\s*(?:-|–|to)\s*\d{1,2}\s*\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+[a-z/&+ -]{0,40})?experience/gi,
    /(?:at least|minimum(?: of)?|min\.?|requires?|required|need(?:ed)?|must have)\s+(\d{1,2})\s*\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+[a-z/&+ -]{0,40})?experience/gi,
    /(\d{1,2})\s*\+\s*(?:years?|yrs?)(?:\s+of)?(?:\s+[a-z/&+ -]{0,40})?experience/gi,
    /(\d{1,2})\s*(?:years?|yrs?)(?:\s+of)?\s+(?:professional|relevant|related|hands-on|work|industry|proven|demonstrated|prior)?\s*experience/gi,
  ];
  let best = 0;
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(normalized))) {
      const n = parseInt(m[1]!, 10);
      if (Number.isFinite(n) && n >= 0 && n <= 20) best = Math.max(best, n);
    }
  }
  return best;
}

export function inferExperienceLevel(title: string, text: string, minYears: number): ExperienceLevel {
  const t = title.toLowerCase();
  const body = text.toLowerCase();
  if (/\b(intern|internship)\b/.test(t)) return 'INTERNSHIP';
  if (/\b(apprentice|apprenticeship)\b/.test(t)) return 'APPRENTICESHIP';
  if (/\b(entry[- ]level|new grad|graduate program|graduate scheme|trainee|no experience|first job|junior|jr\.?)\b/.test(t)) return 'ENTRY';
  if (/\b(chief|cto|ceo|cfo|coo|vp|vice president|head of|director|partner)\b/.test(t)) return 'EXECUTIVE';
  if (/\b(principal|staff engineer|tech lead|team lead|lead)\b/.test(t)) return 'LEAD';
  if (/\b(senior|sr\.?|architect)\b/.test(t)) return 'SENIOR';
  if (/\b(entry[- ]level|new grad|graduate program|no experience|first job)\b/.test(body.slice(0, 1200))) return 'ENTRY';
  if (minYears >= 6) return 'SENIOR';
  if (minYears >= 2) return 'MID';
  if (minYears === 1) return 'ENTRY';
  if (/\b(junior|jr\.?|trainee)\b/.test(body.slice(0, 500))) return 'ENTRY';
  return 'UNKNOWN';
}

export function inferEducationRequirement(text: string): EducationLevel {
  const t = text.toLowerCase();
  if (/\b(no degree required|degree not required|no college degree|no degree necessary|does not require a degree|no formal degree|high school diploma or ged|high school diploma or equivalent|hs diploma|ged required|ged preferred)\b/.test(t)) {
    return 'HIGH_SCHOOL';
  }
  if (/\b(no degree|no college|degree is not required|not require a degree)\b/.test(t)) return 'NONE';
  if (/\b(ph\.?d|doctorate|doctoral degree|doctor of philosophy)\b/.test(t)) return 'DOCTORATE';
  if (/\b(master'?s? degree|mba|master of|m\.s\.|m\.a\.)\b/.test(t)) return 'MASTER';
  if (/\b(associate'?s? degree|associate degree)\b/.test(t)) return 'ASSOCIATE';
  if (/\b(bachelor'?s? degree|bachelors degree|undergraduate degree|four-year degree|bs\/ba|ba\/bs|b\.s\.|b\.a\.|bachelor)\b/.test(t)) return 'BACHELOR';
  if (/\b(high school diploma|high school|ged|secondary school)\b/.test(t)) return 'HIGH_SCHOOL';
  return 'UNKNOWN';
}

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/[, ]/g, '').toLowerCase();
  if (!cleaned) return null;
  if (cleaned.endsWith('k')) {
    const n = parseFloat(cleaned.slice(0, -1));
    return Number.isFinite(n) ? Math.round(n * 1000) : null;
  }
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function currencyFromSymbol(symbol: string): string {
  if (/€/.test(symbol)) return 'EUR';
  if (/£/.test(symbol)) return 'GBP';
  if (/C\$|CAD/i.test(symbol)) return 'CAD';
  if (/A\$|AUD/i.test(symbol)) return 'AUD';
  if (/₹|INR/i.test(symbol)) return 'INR';
  return 'USD';
}

/**
 * Extract a compensation range from text only when a currency amount and a pay
 * context are both present. Returns null when no explicit salary exists.
 */
export function extractSalaryFromText(text: string): {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryRaw: string | null;
} | null {
  if (!text) return null;
  const flat = text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').slice(0, 12000);
  const money = '(?:US\\$|USD|C\\$|CAD|A\\$|AUD|\\$|€|£|₹)\\s?';
  const number = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?\\s?[kK]|\\d+(?:\\.\\d+)?';
  const rangeRe = new RegExp(
    `(${money})(${number})(?:\\s?[kK])?\\s*(?:-|–|—|to)\\s*(?:US\\$|USD|C\\$|CAD|A\\$|AUD|\\$|€|£|₹)?\\s?(${number})(?:\\s?[kK])?`,
    'g',
  );
  const singleRe = new RegExp(`(${money})(${number})(?:\\s?[kK])?`, 'g');
  const contextRe = /(salary|compensation|pay range|pay rate|base pay|base salary|hourly|per hour|per year|annual|annually|per annum|\/hr|\/year|wage|earning|remuneration)/i;
  const periodRe = /(per hour|hourly|\/hr|an hour|per year|annual|annually|per annum|\/year|per month|monthly|\/mo|per day|daily)/i;

  type Candidate = { min: number; max: number | null; currency: string; raw: string; index: number; period: string };
  const candidates: Candidate[] = [];

  let m: RegExpExecArray | null;
  while ((m = rangeRe.exec(flat))) {
    const around = flat.slice(Math.max(0, m.index - 90), Math.min(flat.length, m.index + m[0].length + 90));
    if (!contextRe.test(around)) continue;
    const min = parseAmount(m[2]!);
    const max = parseAmount(m[3]!);
    if (!min || !max || max < min) continue;
    const periodCtx = around.match(periodRe)?.[1] ?? '';
    const currency = currencyFromSymbol(m[1]!);
    const period = periodCtx ? normalizePeriod(periodCtx) : min < 200 && max < 300 ? 'HOUR' : 'YEAR';
    candidates.push({ min, max, currency, raw: m[0].trim(), index: m.index, period });
  }
  if (candidates.length > 0) {
    // Prefer a candidate near explicit salary words; otherwise the first range.
    const best = candidates.find((c) => /(salary|compensation|pay range|base pay|base salary|pay rate|wage)/i.test(flat.slice(Math.max(0, c.index - 120), c.index + 120))) ?? candidates[0]!;
    // The range regex loses trailing "k" on the first amount when both use "k".
    let min = best.min;
    const rawRange = flat.slice(best.index, best.index + best.raw.length);
    const maxHasK = /k\s*$/i.test(rawRange);
    if (maxHasK && min < 1000) min *= 1000;
    const period = best.period;
    return {
      salaryMin: Math.round(min),
      salaryMax: Math.round(best.max ?? min),
      salaryCurrency: best.currency,
      salaryPeriod: period,
      salaryRaw: best.raw,
    };
  }

  // Single explicit hourly rate, e.g. "$25 per hour" or "$28.50/hr".
  const hourlyRe = new RegExp(`(${money})(${number})\\s*(?:/\\s*(?:hr|hour)|per hour|an hour|hourly)`, 'gi');
  const hourly = hourlyRe.exec(flat);
  if (hourly) {
    const amount = parseAmount(hourly[2]!);
    if (amount && amount >= 5 && amount <= 500) {
      return {
        salaryMin: Math.round(amount * 100) / 100,
        salaryMax: null,
        salaryCurrency: currencyFromSymbol(hourly[1]!),
        salaryPeriod: 'HOUR',
        salaryRaw: hourly[0].trim(),
      };
    }
  }

  // Single annual figure near salary context, e.g. "salary of $120,000".
  const singleCtx = new RegExp(`(salary|compensation|pay|base pay|wage)[^.$€£]{0,50}(${money})(${number})`, 'gi');
  const sc = singleCtx.exec(flat);
  if (sc) {
    const amount = parseAmount(sc[3]!);
    if (amount && amount >= 10000) {
      return {
        salaryMin: Math.round(amount),
        salaryMax: null,
        salaryCurrency: currencyFromSymbol(sc[2]!),
        salaryPeriod: 'YEAR',
        salaryRaw: sc[0].trim(),
      };
    }
  }

  return null;
}

export function extractRequirements(text: string): { requirements: string[]; benefits: string[] } {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^[\s•\-*–—·]+/, '').trim())
    .filter((l) => l.length >= 22 && l.length <= 320);
  const requirementRe = /\b(require[ds]?|requirements|qualifications?|must have|you have|you bring|what you bring|what we.re looking for|minimum|proven experience|years? of experience|bachelor|master|degree|certif|licen[cs]e|proficien|experience (with|in)|knowledge of|ability to|skills? in|familiarity with|hands-on)\b/i;
  const benefitRe = /\b(benefits?|we offer|perks|why join|what we offer|paid time off|pto|health insurance|dental|vision|401\(k\)|retirement|parental leave|equity|wellness|learning budget|remote stipend|flexible schedule|employee assistance)\b/i;
  const requirements: string[] = [];
  const benefits: string[] = [];
  for (const line of lines) {
    if (requirements.length < 10 && requirementRe.test(line) && !/^about (us|the team|the company)/i.test(line)) requirements.push(line);
    else if (benefits.length < 8 && benefitRe.test(line)) benefits.push(line);
  }
  return { requirements: Array.from(new Set(requirements)), benefits: Array.from(new Set(benefits)) };
}

const CATEGORY_RULES: Array<{ label: string; re: RegExp }> = [
  { label: 'Healthcare', re: /\b(nurse|nursing|clinical|patient|medical|healthcare|phlebotom|caregiver|home health|pharmac|dental|therapist|hospital)\b/i },
  { label: 'Technology', re: /\b(software|engineer|developer|data|devops|cloud|security|machine learning|it support|technology|technical|platform|infrastructure|qa)\b/i },
  { label: 'Customer Support', re: /\b(customer (service|support|success)|client support|call center|contact center|support representative|help desk)\b/i },
  { label: 'Sales', re: /\b(sales|account executive|account manager|business development|revenue|partnerships)\b/i },
  { label: 'Marketing', re: /\b(marketing|seo|content|social media|growth|brand|communications|copywriter)\b/i },
  { label: 'Finance & Accounting', re: /\b(accounting|accountant|finance|financial|bookkeep|payroll|audit|tax|treasury|billing|revenue operations)\b/i },
  { label: 'Human Resources', re: /\b(human resources|recruiter|recruiting|talent|people operations|employee experience)\b/i },
  { label: 'Design', re: /\b(designer|design|ux|ui|creative|graphic|illustrat)\b/i },
  { label: 'Education', re: /\b(teacher|teaching|tutor|instructor|educator|education|curriculum|academic)\b/i },
  { label: 'Retail & Hospitality', re: /\b(retail|store|cashier|barista|server|restaurant|hotel|hospitality|food service|cook|kitchen|guest services|housekeep)\b/i },
  { label: 'Logistics & Warehouse', re: /\b(warehouse|logistics|forklift|shipping|receiving|supply chain|driver|delivery|inventory|procurement)\b/i },
  { label: 'Legal', re: /\b(legal|counsel|paralegal|attorney|lawyer|compliance)\b/i },
  { label: 'Skilled Trades', re: /\b(electrician|plumber|hvac|welder|mechanic|automotive|construction|carpenter|maintenance technician)\b/i },
  { label: 'Operations', re: /\b(operations|project manager|program manager|coordinator|office manager|administrative|facilities)\b/i },
];

export function inferIndustry(title: string, text: string, hint?: string | null): string {
  const combined = `${hint ?? ''} ${title} ${text.slice(0, 1500)}`;
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(combined)) return rule.label;
  }
  return 'General';
}

export function buildFingerprint(companyName: string, title: string, location: string): string {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|co|plc)\.?\b/g, '')
      .replace(/\b(senior|sr|junior|jr|lead|staff|principal)\b/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const city = (location || '').split(',')[0] ?? '';
  return `${slugify(norm(companyName))}|${slugify(norm(title))}|${slugify(norm(city))}`;
}

export function inferSkillsForJob(input: {
  title: string;
  description: string;
  tags?: string[];
  existingRequired?: string[];
  existingPreferred?: string[];
}): { required: string[]; preferred: string[] } {
  const titleSkills = extractSkills(input.title);
  const tagSkills = extractSkills((input.tags ?? []).join(' '));
  // Only read skill signals from substantive description lines. Boilerplate
  // (benefits, legal text, company marketing) is not a skill requirement.
  const noisy = /\b(equal opportunity|all qualified applicants|without regard to|compensation|salary range|benefits|perks|we offer|about (us|the company|the team)|our mission|privacy|background check|accommodation|hiring process|interview process|why join|life at|working at|we.re hiring|we are hiring|join us|join our team|how we hire|what we do)\b/i;
  const segments = input.description
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 15 && s.length <= 700 && !noisy.test(s));
  const bodySkills = extractSkills(segments.join('\n'));
  const preferredSet = new Set(canonicalizeSkillList(input.existingPreferred ?? []));
  const requiredSet = new Set(canonicalizeSkillList(input.existingRequired ?? []));

  // Split sentences to see whether a skill is described as preferred or required.
  const sentences = segments.filter((s) => s.length > 8 && s.length < 500);
  for (const skill of bodySkills) {
    const mention = sentences.find((sentence) => new RegExp(`(^|[^a-z0-9])${escapeRegex(skill)}([^a-z0-9]|$)`, 'i').test(sentence));
    if (mention && /\b(preferred|nice to have|bonus|plus|desirable|desired|advantageous|a plus)\b/i.test(mention) && !/\b(required|must have)\b/i.test(mention)) {
      preferredSet.add(skill);
    } else {
      requiredSet.add(skill);
    }
  }
  for (const skill of [...titleSkills, ...tagSkills]) requiredSet.add(skill);
  for (const skill of preferredSet) requiredSet.delete(skill);
  return { required: Array.from(requiredSet), preferred: Array.from(preferredSet) };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface RawJobInput {
  source: string;
  sourceName: string;
  sourceId: string;
  sourceUrl: string;
  applicationUrl: string;
  title: string;
  companyName: string;
  companyLogo?: string | null;
  description: string;
  location?: string;
  tags?: string[];
  department?: string;
  categoryHint?: string | null;
  employmentTypeHint?: string | null;
  workplaceHint?: string | null;
  remoteHint?: boolean | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryRaw?: string | null;
  postedAt?: Date | null;
  expiresAt?: Date | null;
  requirements?: string[];
  benefits?: string[];
  skillsRequired?: string[];
  skillsPreferred?: string[];
  educationHint?: string | null;
  experienceHint?: string | null;
  minYearsHint?: number | null;
}

export function normalizeJob(raw: RawJobInput): NormalizedJob {
  const description = normalizeWhitespace(raw.description || '').slice(0, 14000);
  const title = normalizeWhitespace(raw.title || 'Untitled role').slice(0, 180);
  const companyName = normalizeWhitespace(raw.companyName || 'Unknown company').slice(0, 160);
  const location = normalizeWhitespace(raw.location || 'Location not specified').slice(0, 200);
  const plainForSignals = `${title}\n${description.slice(0, 5000)}\n${(raw.tags ?? []).join(' ')}`;

  const workplace = inferWorkplace(plainForSignals, {
    remoteHint: raw.remoteHint,
    location,
    workplaceHint: raw.workplaceHint,
  });
  const employmentType = inferEmploymentType(`${title} ${description}`, raw.employmentTypeHint);
  const inferredYears = inferMinYears(`${description}\n${(raw.requirements ?? []).join('\n')}`);
  const minYears = raw.minYearsHint != null ? raw.minYearsHint : inferredYears;
  const experienceLevel = (raw.experienceHint as ExperienceLevel | null) || inferExperienceLevel(title, description, minYears);
  const educationRequirement = (raw.educationHint as EducationLevel | null) || inferEducationRequirement(`${description}`);

  const parsedSalary = extractSalaryFromText(description);
  const salaryMin = raw.salaryMin ?? parsedSalary?.salaryMin ?? null;
  const salaryMax = raw.salaryMax ?? parsedSalary?.salaryMax ?? null;
  const salaryCurrency = raw.salaryCurrency ?? parsedSalary?.salaryCurrency ?? null;
  const salaryPeriod = raw.salaryPeriod ?? parsedSalary?.salaryPeriod ?? null;
  const salaryRaw = raw.salaryRaw ?? parsedSalary?.salaryRaw ?? null;

  const reqBenefits = raw.requirements && raw.benefits ? { requirements: raw.requirements, benefits: raw.benefits } : extractRequirements(description);
  const skills = inferSkillsForJob({
    title,
    description,
    tags: [...(raw.tags ?? []), raw.department ?? '', raw.categoryHint ?? ''],
    existingRequired: raw.skillsRequired,
    existingPreferred: raw.skillsPreferred,
  });

  const industry = inferIndustry(title, description, raw.categoryHint || raw.department);
  const category = raw.department?.trim() || raw.categoryHint?.trim() || industry;

  const excerpt = description ? truncate(description, 220) : '';
  const remoteScope = workplace.isRemote || workplace.workplaceType === 'REMOTE'
    ? inferRemoteScope({ location, description, title })
    : 'UNKNOWN';

  return {
    source: raw.source,
    sourceName: raw.sourceName,
    sourceId: raw.sourceId,
    sourceUrl: raw.sourceUrl,
    applicationUrl: raw.applicationUrl,
    title,
    companyName,
    companyLogo: raw.companyLogo ?? null,
    description,
    location,
    isRemote: workplace.isRemote,
    workplaceType: workplace.workplaceType,
    remoteScope,
    employmentType,
    experienceLevel,
    educationRequirement,
    minYears,
    // The jobs table stores whole currency units; keep cents out of the stored
    // columns but annualize from the exact amount above.
    salaryMin: salaryMin != null ? Math.round(salaryMin) : null,
    salaryMax: salaryMax != null ? Math.round(salaryMax) : null,
    salaryCurrency,
    salaryPeriod,
    salaryRaw,
    salaryAnnualUsdMin: annualizeSalary(salaryMin, salaryPeriod, salaryCurrency),
    salaryAnnualUsdMax: annualizeSalary(salaryMax ?? salaryMin, salaryPeriod, salaryCurrency),
    skillsRequired: skills.required,
    skillsPreferred: skills.preferred,
    requirements: (raw.requirements ?? reqBenefits.requirements).slice(0, 10),
    benefits: (raw.benefits ?? reqBenefits.benefits).slice(0, 8),
    industry,
    category,
    tags: Array.from(new Set((raw.tags ?? []).map((t) => t.trim()).filter(Boolean))).slice(0, 20),
    postedAt: raw.postedAt ?? null,
    expiresAt: raw.expiresAt ?? null,
    fingerprint: buildFingerprint(companyName, title, location),
    dedupeKey: buildDedupeKey(companyName, title, location),
  };
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export { FX_TO_USD };
