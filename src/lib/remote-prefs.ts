import type { RemoteScope } from './types';
import { COUNTRY_OPTIONS, REMOTE_REGION_PATTERNS, workFromCountryLocationPattern, workFromCountryPattern, workFromRegionPatterns } from './countries';

export type { RemoteScope } from './types';

/**
 * Client-safe remote-work helpers: eligibility labels, remote preferences, and
 * conservative text readers. Everything here is derived from the listing text
 * or the user's own profile; nothing is inferred from outside data.
 */

export const REMOTE_SCOPES: RemoteScope[] = ['WORLDWIDE', 'REGION', 'COUNTRY', 'UNKNOWN'];

export const REMOTE_SCOPE_LABELS: Record<RemoteScope, string> = {
  WORLDWIDE: 'Worldwide',
  REGION: 'Region limited',
  COUNTRY: 'Country only',
  UNKNOWN: 'Region not stated',
};

export const REMOTE_SCOPE_OPTIONS: Array<{ value: '' | RemoteScope; label: string }> = [
  { value: '', label: 'Any remote eligibility' },
  { value: 'WORLDWIDE', label: 'Worldwide' },
  { value: 'REGION', label: 'Region limited' },
  { value: 'COUNTRY', label: 'Country only' },
  { value: 'UNKNOWN', label: 'Region not stated' },
];

export function isRemoteScope(value: unknown): value is RemoteScope {
  return typeof value === 'string' && (REMOTE_SCOPES as readonly string[]).includes(value);
}

export interface RemoteRegionOption {
  value: string;
  label: string;
}

export const REMOTE_REGION_OPTIONS: RemoteRegionOption[] = [
  { value: '', label: 'No preference' },
  { value: 'worldwide', label: 'Anywhere' },
  { value: 'us', label: 'United States' },
  { value: 'ca', label: 'Canada' },
  { value: 'uk', label: 'United Kingdom' },
  { value: 'eu', label: 'Europe' },
  { value: 'au', label: 'Australia / New Zealand' },
  { value: 'in', label: 'India' },
  { value: 'latam', label: 'Latin America' },
  { value: 'apac', label: 'Asia-Pacific' },
  { value: 'africa', label: 'Africa' },
  { value: 'middle-east', label: 'Middle East' },
];

export function isValidRemoteRegion(value: string): boolean {
  return value === '' || REMOTE_REGION_OPTIONS.some((o) => o.value === value);
}

export function remoteRegionLabel(value: string): string {
  return REMOTE_REGION_OPTIONS.find((o) => o.value === value)?.label ?? '';
}

export const REMOTE_TIMEZONE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'No preference' },
  ...Array.from({ length: 27 }, (_, i) => {
    const offset = i - 12;
    return {
      value: `UTC${offset >= 0 ? '+' : '-'}${Math.abs(offset)}`,
      label: `UTC${offset >= 0 ? '+' : '−'}${Math.abs(offset)}`,
    };
  }),
];

export function isValidRemoteTimeZone(value: string): boolean {
  return value === '' || REMOTE_TIMEZONE_OPTIONS.some((o) => o.value === value);
}

export function remoteTimeZoneLabel(value: string): string {
  return REMOTE_TIMEZONE_OPTIONS.find((o) => o.value === value)?.label ?? '';
}

const COUNTRY_NAMES =
  'united states|usa|u\\.s\\.|united kingdom|england|scotland|wales|northern ireland|canada|australia|new zealand|germany|deutschland|france|netherlands|india|spain|italy|poland|brazil|mexico|singapore|japan|switzerland|sweden|ireland|estonia|portugal|argentina|colombia|philippines|nigeria|kenya|south africa|pakistan|bangladesh|indonesia|ukraine|romania|czechia|czech republic|denmark|norway|finland|austria|belgium|israel|turkey|türkiye|united arab emirates|saudi arabia|south korea|taiwan|hong kong|vietnam|viet nam|thailand|malaysia|chile|peru|egypt|morocco|ghana';

const REGION_WORDS =
  'emea|europe|european union|eu|eea|apac|asia[- ]pacific|asia|latam|latin america|south america|central america|north america|americas|africa|middle east|mena|nordics|dach|anz|benelux|oceania|southeast asia|caribbean';

const STATE_CODES = 'al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy|on|qc|bc|ab|mb|sk|ns|nb|pe|yt|nt|nu';

const WORLDWIDE_LOCATION_RE = /\b(worldwide|anywhere|global|globally|all locations|all countries|international|everywhere)\b/i;
const REGION_LOCATION_RE = new RegExp(`(^|[^a-z])(${REGION_WORDS})([^a-z]|$)`, 'i');
const COUNTRY_LOCATION_RE = new RegExp(
  `(${COUNTRY_NAMES}|(^|[^a-z0-9])(us|uk|uae)([^a-z0-9]|$)|,\\s*(${STATE_CODES})([^a-z0-9]|$))`,
  'i',
);

const WORLDWIDE_TEXT_RES: RegExp[] = [
  /\bwork from anywhere\b/i,
  /\banywhere in the world\b/i,
  /\bfrom anywhere in the world\b/i,
  /\bremote\s*\((?:worldwide|global|anywhere)\)/i,
  /\b(?:worldwide|global)\s+remote\b/i,
  /\bremote\s+(?:worldwide|globally)\b/i,
  /\bhiring\s+(?:worldwide|globally|anywhere)\b/i,
  /\bopen to (?:candidates|applicants|people)?\s*(?:worldwide|globally|from anywhere|anywhere)\b/i,
  /\bregardless of (?:your )?(?:location|where you live)\b/i,
  /\bno (?:location|geographic|geographical) restrictions?\b/i,
  /\bavailable (?:worldwide|globally)\b/i,
  /\blocation:\s*(?:worldwide|anywhere|global)\b/i,
];

const HIRING_CONTEXT =
  '(?:must (?:be )?(?:based|located|reside|live)|you (?:must|need to|should) (?:be based|be located|reside|live)|(?:candidates?|applicants?) (?:must be )?(?:based|located|residing|reside|live)|open to (?:candidates |applicants )?(?:in|from)|hiring in|hiring (?:only )?in|only hiring in|only (?:open to )?(?:candidates |applicants )?(?:in|from)|residents? of|eligible to work in|authorized to work in|work authorization in|only available in|available only in|restricted to)';

const REGION_CONTEXT_RE = new RegExp(`${HIRING_CONTEXT}[^.]{0,50}\\b(?:${REGION_WORDS})\\b`, 'i');
const COUNTRY_CONTEXT_RE = new RegExp(
  `${HIRING_CONTEXT}[^.]{0,50}(?:\\b(?:${COUNTRY_NAMES})\\b|\\b(?:us|uk|uae)\\b)|\\b(?:us|uk|eu)[- ]based (?:candidates?|applicants?|residents?|only)\\b`,
  'i',
);

function evidenceSnippet(text: string, index: number, length: number): string {
  const before = text.slice(0, index);
  const lineStart = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('. ')) + 1;
  let lineEnd = text.indexOf('\n', index + length);
  if (lineEnd === -1) lineEnd = text.length;
  const dot = text.indexOf('. ', index + length);
  if (dot !== -1 && dot < lineEnd) lineEnd = dot + 1;
  const out = text.slice(lineStart, lineEnd).replace(/\s+/g, ' ').trim();
  return out.length > 200 ? `${out.slice(0, 197).trim()}…` : out;
}

export interface RemoteScopeEvidence {
  scope: RemoteScope;
  /** Words from the listing that set the label. */
  evidence: string | null;
  source: 'location' | 'description' | 'title' | null;
}

function matchEvidence(re: RegExp, source: string, max = 4000): { evidence: string; index: number } | null {
  const slice = source.slice(0, max);
  const m = re.exec(slice);
  if (!m || m.index == null) return null;
  return { evidence: evidenceSnippet(slice, m.index, m[0].length), index: m.index };
}

/**
 * Read remote eligibility from the listing's location text first, then from
 * clear hiring statements in the description. It never guesses: listings that
 * only say "Remote" stay UNKNOWN. The evidence shows the exact listing words.
 */
export function explainRemoteScope(input: {
  location?: string | null;
  description?: string | null;
  title?: string | null;
}): RemoteScopeEvidence {
  const location = (input.location || '').trim();
  if (location) {
    if (WORLDWIDE_LOCATION_RE.test(location)) return { scope: 'WORLDWIDE', evidence: location.slice(0, 200), source: 'location' };
    if (REGION_LOCATION_RE.test(location)) return { scope: 'REGION', evidence: location.slice(0, 200), source: 'location' };
    if (COUNTRY_LOCATION_RE.test(location)) return { scope: 'COUNTRY', evidence: location.slice(0, 200), source: 'location' };
  }
  const description = input.description || '';
  const title = input.title || '';
  for (const re of WORLDWIDE_TEXT_RES) {
    const inDesc = matchEvidence(re, description);
    if (inDesc) return { scope: 'WORLDWIDE', evidence: inDesc.evidence, source: 'description' };
    const inTitle = matchEvidence(re, title, 180);
    if (inTitle) return { scope: 'WORLDWIDE', evidence: inTitle.evidence, source: 'title' };
  }
  const regionDesc = matchEvidence(REGION_CONTEXT_RE, description);
  if (regionDesc) return { scope: 'REGION', evidence: regionDesc.evidence, source: 'description' };
  const regionTitle = matchEvidence(REGION_CONTEXT_RE, title, 180);
  if (regionTitle) return { scope: 'REGION', evidence: regionTitle.evidence, source: 'title' };
  const countryDesc = matchEvidence(COUNTRY_CONTEXT_RE, description);
  if (countryDesc) return { scope: 'COUNTRY', evidence: countryDesc.evidence, source: 'description' };
  const countryTitle = matchEvidence(COUNTRY_CONTEXT_RE, title, 180);
  if (countryTitle) return { scope: 'COUNTRY', evidence: countryTitle.evidence, source: 'title' };
  return { scope: 'UNKNOWN', evidence: null, source: null };
}

/**
 * Read remote eligibility from the listing's location text first, then from
 * clear hiring statements in the description. It never guesses: listings that
 * only say "Remote" stay UNKNOWN.
 */
export function inferRemoteScope(input: {
  location?: string | null;
  description?: string | null;
  title?: string | null;
}): RemoteScope {
  return explainRemoteScope(input).scope;
}

const REGION_MATCH_RES: Record<string, RegExp> = Object.fromEntries(
  Object.entries(REMOTE_REGION_PATTERNS).map(([key, pattern]) => [key, new RegExp(pattern, 'i')]),
);

/** True when the listing text mentions the user's saved remote region. */
export function remoteRegionMatches(
  regionValue: string,
  job: { location?: string | null; title?: string | null; description?: string | null; remoteScope?: RemoteScope | null },
): boolean {
  if (!regionValue || regionValue === 'worldwide') return true;
  if (job.remoteScope === 'WORLDWIDE') return true;
  const re = REGION_MATCH_RES[regionValue];
  if (!re) return true;
  const loc = job.location || '';
  if (WORLDWIDE_LOCATION_RE.test(loc)) return true;
  return re.test(`${loc}\n${job.title || ''}\n${(job.description || '').slice(0, 3000)}`);
}

/** Find time zone references written in a listing. Used only as a note, not a score. */
export function detectTimeZoneHints(text: string): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const source = text.slice(0, 6000);
  for (const m of source.matchAll(/\b(?:UTC|GMT)\s*([+-])\s*(\d{1,2})(?::\d{2})?\b/gi)) {
    found.add(`UTC${m[1]}${m[2]}`);
  }
  for (const m of source.matchAll(/\b(CET|CEST|EET|EEST|WET|WEST|BST|EST|EDT|MST|MDT|PST|PDT|AEST|AEDT|ACST|ACDT|JST|SGT|KST|HKT|NZST|NZDT)\b/g)) {
    found.add(m[1]!.toUpperCase());
  }
  return Array.from(found).slice(0, 5);
}

/** Known UTC offsets (in whole hours) for clear time zone names. Ambiguous names (CST, IST) are left out. */
export const TIMEZONE_ABBREVIATION_OFFSETS: Record<string, number[]> = {
  WET: [0, 1],
  WEST: [1],
  BST: [1],
  CET: [1, 2],
  CEST: [2],
  EET: [2, 3],
  EEST: [3],
  EST: [-5],
  EDT: [-4],
  MST: [-7],
  MDT: [-6],
  PST: [-8],
  PDT: [-7],
  AEST: [10, 11],
  AEDT: [11],
  ACST: [9, 10],
  ACDT: [10, 11],
  JST: [9],
  KST: [9],
  HKT: [8],
  SGT: [8],
  NZST: [12],
  NZDT: [13],
};

export function utcOffsetHours(value: string): number | null {
  const m = /^UTC([+-])(\d{1,2})$/.exec((value || '').trim());
  if (!m) return null;
  const n = Number(m[1] === '-' ? -1 : 1) * Number(m[2]);
  return Number.isFinite(n) && n >= -12 && n <= 14 ? n : null;
}

/** True when the text mentions a time zone within the tolerance (hours) of the target. */
export function timeZoneOverlapMatches(targetValue: string, text: string, tolerance = 2): boolean {
  const target = utcOffsetHours(targetValue);
  if (target == null || !text) return false;
  for (const hint of detectTimeZoneHints(text)) {
    const direct = utcOffsetHours(hint);
    if (direct != null && Math.abs(direct - target) <= tolerance) return true;
    const offsets = TIMEZONE_ABBREVIATION_OFFSETS[hint];
    if (offsets && offsets.some((o) => Math.abs(o - target) <= tolerance)) return true;
  }
  return false;
}

/** SQL regex (PostgreSQL ~*) that matches time zone mentions near the target. */
export function timeZoneSqlPattern(targetValue: string, tolerance = 2): string | null {
  const target = utcOffsetHours(targetValue);
  if (target == null) return null;
  const allowed: number[] = [];
  for (let o = Math.max(-12, target - tolerance); o <= Math.min(14, target + tolerance); o += 1) allowed.push(o);
  const parts: string[] = [];
  for (const off of allowed) {
    const sign = off < 0 ? '-' : '\\+';
    parts.push(`(UTC|GMT)\\s*${sign}\\s*0?${Math.abs(off)}([^0-9]|$)`);
  }
  for (const [abbr, offsets] of Object.entries(TIMEZONE_ABBREVIATION_OFFSETS)) {
    if (offsets.some((o) => allowed.includes(o))) parts.push(`(^|[^A-Za-z])${abbr}([^A-Za-z]|$)`);
  }
  return `(${parts.join('|')})`;
}

export type RemoteWorkFit = 'ELIGIBLE' | 'CHECK';

/**
 * Read whether a remote listing appears open to applicants from a country.
 * ELIGIBLE means the listing says worldwide or names the user's country or
 * region. CHECK means the listing does not state its hiring region. Null means
 * the listing names a different region only (so it is hidden when filtering).
 */
export function remoteWorkFit(
  job: { location?: string | null; title?: string | null; description?: string | null; remoteScope?: RemoteScope | null },
  countryCode: string,
): RemoteWorkFit | null {
  const country = COUNTRY_OPTIONS.find((c) => c.value === countryCode);
  if (!country) return null;
  const scope = job.remoteScope || 'UNKNOWN';
  if (scope === 'WORLDWIDE') return 'ELIGIBLE';
  if (scope === 'UNKNOWN') return 'CHECK';
  const loc = job.location || '';
  if (WORLDWIDE_LOCATION_RE.test(loc)) return 'ELIGIBLE';
  const text = `${loc}\n${job.title || ''}\n${(job.description || '').slice(0, 4000)}`;
  const countryPattern = workFromCountryPattern(countryCode) ?? country.pattern;
  const locationPattern = workFromCountryLocationPattern(countryCode) ?? country.pattern;
  if (new RegExp(locationPattern, 'i').test(loc) || new RegExp(countryPattern, 'i').test(text)) return 'ELIGIBLE';
  if (scope === 'REGION') {
    for (const pattern of workFromRegionPatterns(countryCode)) {
      if (new RegExp(pattern, 'i').test(text)) return 'ELIGIBLE';
    }
  }
  return null;
}

export function remoteWorkFitLabel(fit: RemoteWorkFit, countryName: string): string {
  return fit === 'ELIGIBLE' ? `Open to ${countryName}` : 'Check hiring region';
}
