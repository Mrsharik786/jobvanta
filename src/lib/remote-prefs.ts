import type { RemoteScope } from './types';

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
  const location = (input.location || '').trim();
  if (location) {
    if (WORLDWIDE_LOCATION_RE.test(location)) return 'WORLDWIDE';
    if (REGION_LOCATION_RE.test(location)) return 'REGION';
    if (COUNTRY_LOCATION_RE.test(location)) return 'COUNTRY';
  }
  const text = `${input.title || ''}\n${(input.description || '').slice(0, 4000)}`;
  if (WORLDWIDE_TEXT_RES.some((re) => re.test(text))) return 'WORLDWIDE';
  if (REGION_CONTEXT_RE.test(text)) return 'REGION';
  if (COUNTRY_CONTEXT_RE.test(text)) return 'COUNTRY';
  return 'UNKNOWN';
}

const REGION_MATCH_RES: Record<string, RegExp> = {
  us: new RegExp(
    `(united states|(^|[^a-z0-9])usa([^a-z0-9]|$)|(^|[^a-z0-9])u\\.s\\.|\\bus[- ]based\\b|\\bus[- ]only\\b|\\bremote[- ,(]+us\\b|\\b(?:in|within|across) the us\\b|,\\s*(${STATE_CODES})([^a-z0-9]|$))`,
    'i',
  ),
  ca: new RegExp(`(canada|,\\s*(on|qc|bc|ab|mb|sk|ns|nb|pe|yt|nt|nu)([^a-z0-9]|$))`, 'i'),
  uk: /(united kingdom|england|scotland|wales|northern ireland|(^|[^a-z0-9])uk([^a-z0-9]|$))/i,
  eu: /(europe|european union|emea|eea|(^|[^a-z0-9])eu([^a-z0-9]|$)|europe[- ]based)/i,
  au: /(australia|new zealand|\banz\b)/i,
  in: /(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai)/i,
  latam: /(latam|latin america|south america|central america|brazil|mexico|argentina|colombia|chile|peru)/i,
  apac: /(apac|asia|asia[- ]pacific|southeast asia|oceania|japan|singapore|australia|new zealand|india|korea|taiwan|hong kong|philippines|indonesia|vietnam|thailand|malaysia)/i,
  africa: /(africa|nigeria|kenya|south africa|ghana|egypt|morocco)/i,
  'middle-east': /(middle east|\bmena\b|\bgcc\b|\buae\b|united arab emirates|saudi arabia|israel|turkey|türkiye)/i,
};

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
  for (const m of source.matchAll(/\b(CET|CEST|EET|EEST|WET|WEST|BST|EST|EDT|CST|CDT|MST|MDT|PST|PDT|IST|AEST|AEDT|ACST|JST|SGT|KST|HKT)\b/g)) {
    found.add(m[1]!.toUpperCase());
  }
  return Array.from(found).slice(0, 5);
}
