export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'J'
  );
}

export function normalizeWhitespace(text: string): string {
  return text.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  bull: '•',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  eacute: 'é',
  egrave: 'è',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  szlig: 'ß',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  times: '×',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Convert untrusted HTML into readable plain text. The result is rendered as text, never as HTML. */
export function htmlToText(html: string): string {
  if (!html) return '';
  let text = html;
  text = text.replace(/<(script|style|noscript|template|svg)[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');
  text = text.replace(/<\s*(br|hr)\s*\/?>/gi, '\n');
  text = text.replace(/<\s*\/\s*(p|div|section|article|h[1-6]|tr|table|blockquote)\s*>/gi, '\n\n');
  text = text.replace(/<\s*li[^>]*>/gi, '\n• ');
  text = text.replace(/<\s*\/\s*li\s*>/gi, '\n');
  text = text.replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text);
  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, index, arr) => line.length > 0 || (index > 0 && arr[index - 1].length > 0));
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

export function parseCommaList(input: string | string[] | null | undefined): string[] {
  const arr = Array.isArray(input) ? input : (input ?? '').split(/[,\n;]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const value = String(raw).trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value.slice(0, 80));
  }
  return out.slice(0, 60);
}

export function parseOptionalDate(value: unknown): Date | null {
  if (!value) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function asDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function timeAgo(value: Date | string | null | undefined): string {
  const d = asDate(value);
  if (!d) return 'Recently';
  const diff = Date.now() - d.getTime();
  const future = diff < 0;
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const fmt = (n: number, unit: string) => (future ? `in ${n} ${unit}${n === 1 ? '' : 's'}` : `${n} ${unit}${n === 1 ? '' : 's'} ago`);
  if (mins < 1) return 'Just now';
  if (mins < 60) return fmt(mins, 'min');
  const hours = Math.round(mins / 60);
  if (hours < 24) return fmt(hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 30) return fmt(days, 'day');
  const months = Math.round(days / 30);
  if (months < 12) return fmt(months, 'month');
  return fmt(Math.round(months / 12), 'year');
}

export function formatDate(value: Date | string | null | undefined, opts?: Intl.DateTimeFormatOptions): string {
  const d = asDate(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat('en-US', opts ?? { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

export function formatDateTime(value: Date | string | null | undefined): string {
  const d = asDate(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
}

export function toDateInput(value: Date | string | null | undefined): string {
  const d = asDate(value);
  if (!d) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toDateTimeInput(value: Date | string | null | undefined): string {
  const d = asDate(value);
  if (!d) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const CURRENCY_SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', CAD: 'CA$', AUD: 'A$', INR: '₹' };

export function formatMoney(amount: number | null | undefined, currency = 'USD'): string {
  if (amount == null || Number.isNaN(amount)) return '';
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const rounded = amount >= 1000 ? Math.round(amount) : Math.round(amount * 100) / 100;
  return `${symbol}${rounded.toLocaleString('en-US')}`;
}

export function formatSalary(job: {
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryRaw?: string | null;
}): string {
  const currency = job.salaryCurrency || 'USD';
  const period = job.salaryPeriod || 'YEAR';
  const suffix: Record<string, string> = { YEAR: '/yr', HOUR: '/hr', MONTH: '/mo', DAY: '/day', WEEK: '/wk' };
  if (job.salaryMin && job.salaryMax) {
    // A source can state one figure as both min and max; show it once, not as "X – X".
    if (job.salaryMin === job.salaryMax) return `${formatMoney(job.salaryMin, currency)}${suffix[period] ?? ''}`;
    return `${formatMoney(job.salaryMin, currency)} – ${formatMoney(job.salaryMax, currency)}${suffix[period] ?? ''}`;
  }
  if (job.salaryMin) return `From ${formatMoney(job.salaryMin, currency)}${suffix[period] ?? ''}`;
  if (job.salaryMax) return `Up to ${formatMoney(job.salaryMax, currency)}${suffix[period] ?? ''}`;
  if (job.salaryRaw) return job.salaryRaw.slice(0, 60);
  return '';
}

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  FULL_TIME: 'Full-time',
  PART_TIME: 'Part-time',
  CONTRACT: 'Contract',
  FREELANCE: 'Freelance',
  INTERNSHIP: 'Internship',
  APPRENTICESHIP: 'Apprenticeship',
  TEMPORARY: 'Temporary',
  VOLUNTEER: 'Volunteer',
  OTHER: 'Other',
};

export const EXPERIENCE_LABELS: Record<string, string> = {
  ENTRY: 'Entry level',
  MID: 'Mid level',
  SENIOR: 'Senior',
  LEAD: 'Lead',
  EXECUTIVE: 'Executive',
  INTERNSHIP: 'Internship',
  APPRENTICESHIP: 'Apprenticeship',
  UNKNOWN: 'Not specified',
};

export const WORKPLACE_LABELS: Record<string, string> = {
  REMOTE: 'Remote',
  HYBRID: 'Hybrid',
  ONSITE: 'On-site',
  UNKNOWN: 'Workplace not specified',
};

export const EDUCATION_LABELS: Record<string, string> = {
  NONE: 'No formal education required',
  HIGH_SCHOOL: 'High school / GED',
  ASSOCIATE: 'Associate degree',
  BACHELOR: 'Bachelor’s degree',
  MASTER: 'Master’s degree',
  DOCTORATE: 'Doctorate',
  UNKNOWN: 'No degree requirement stated',
};

export const SOURCE_LABELS: Record<string, string> = {
  greenhouses: 'Greenhouse · Company career site',
  greenhouse: 'Greenhouse · Company career site',
  lever: 'Lever · Company career site',
  ashby: 'Ashby · Company career site',
  arbeitnow: 'Arbeitnow',
  remoteok: 'Remote OK · Remote-first board',
  himalayas: 'Himalayas · Remote-first board',
  weworkremotely: 'We Work Remotely · Remote-first board',
  adzuna: 'Adzuna',
  usajobs: 'USAJOBS · Government',
  workday: 'Workday · Company career site',
  smartrecruiters: 'SmartRecruiters · Company career site',
  workable: 'Workable · Company career site',
  recruitee: 'Recruitee · Company career site',
  personio: 'Personio · Company career site',
  teamtailor: 'Teamtailor · Company career site',
  employer: 'Posted on JOBVANTA',
  partner: 'Licensed partner feed',
};

export function relativeDeadlineLabel(value: Date | string | null | undefined): string {
  const d = asDate(value);
  if (!d) return '';
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000);
  if (days < 0) return `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

export function excerptLines(text: string, maxLines = 4): string {
  return text.split('\n').filter(Boolean).slice(0, maxLines).join(' ');
}
