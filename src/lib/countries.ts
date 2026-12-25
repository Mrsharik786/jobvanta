/**
 * Client-safe country helpers. Country filters match the listing location
 * text (estimated, not a stored field). Patterns work in both POSIX
 * (PostgreSQL ~*) and JavaScript regex, so they avoid \b.
 */
export const COUNTRY_OPTIONS: Array<{ value: string; label: string; pattern: string }> = [
  { value: 'us', label: 'United States', pattern: '(united states|(^|[^a-z0-9])usa([^a-z0-9]|$)|(^|[^a-z0-9])u\\.s\\.|,\\s*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)([^a-z0-9]|$))' },
  { value: 'ca', label: 'Canada', pattern: '(canada|,\\s*(on|qc|bc|ab|mb|sk|ns|nb|pe|yt|nt|nu)([^a-z0-9]|$))' },
  { value: 'uk', label: 'United Kingdom', pattern: '(united kingdom|(^|[^a-z0-9])uk([^a-z0-9]|$)|england|scotland|wales|northern ireland)' },
  { value: 'au', label: 'Australia', pattern: '(australia|,\\s*(nsw|vic|qld|wa|sa|tas|act|nt)([^a-z0-9]|$))' },
  { value: 'de', label: 'Germany', pattern: '(germany|deutschland|berlin|munich|münchen|frankfurt|hamburg)' },
  { value: 'fr', label: 'France', pattern: '(france|paris|lyon|marseille|toulouse)' },
  { value: 'nl', label: 'Netherlands', pattern: '(netherlands|amsterdam|rotterdam|utrecht)' },
  { value: 'in', label: 'India', pattern: '(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai|gurgaon|noida|kolkata)' },
  { value: 'es', label: 'Spain', pattern: '(spain|españa|espana|madrid|barcelona|valencia)' },
  { value: 'it', label: 'Italy', pattern: '(italy|italia|milan|rome|roma|turin)' },
  { value: 'pl', label: 'Poland', pattern: '(poland|polska|warsaw|warszawa|krakow|kraków|wroclaw|wrocław)' },
  { value: 'br', label: 'Brazil', pattern: '(brazil|brasil|são paulo|sao paulo|rio de janeiro)' },
  { value: 'mx', label: 'Mexico', pattern: '(mexico|méxico|mexico city|guadalajara|monterrey)' },
  { value: 'sg', label: 'Singapore', pattern: '(singapore)' },
  { value: 'jp', label: 'Japan', pattern: '(japan|tokyo|osaka)' },
  { value: 'ch', label: 'Switzerland', pattern: '(switzerland|zurich|zürich|geneva|basel)' },
  { value: 'se', label: 'Sweden', pattern: '(sweden|stockholm|gothenburg)' },
  { value: 'ie', label: 'Ireland', pattern: '(ireland|dublin|galway|cork)' },
];

export function countryLabel(value: string): string {
  return COUNTRY_OPTIONS.find((c) => c.value === value)?.label ?? value;
}

/** Remote-search region keys that include each country. */
export const COUNTRY_REMOTE_REGIONS: Record<string, string[]> = {
  us: ['us'],
  ca: ['ca'],
  uk: ['uk'],
  au: ['au'],
  de: ['eu'],
  fr: ['eu'],
  nl: ['eu'],
  in: ['in', 'apac'],
  es: ['eu'],
  it: ['eu'],
  pl: ['eu'],
  br: ['latam'],
  mx: ['latam'],
  sg: ['apac'],
  jp: ['apac'],
  ch: ['eu'],
  se: ['eu'],
  ie: ['eu'],
};

/** Region text patterns, shared by matching and SQL filters. */
export const REMOTE_REGION_PATTERNS: Record<string, string> = {
  us: `(united states|(^|[^a-z0-9])usa([^a-z0-9]|$)|(^|[^a-z0-9])u\\.s\\.|(^|[^a-z0-9])us[- ]based|(^|[^a-z0-9])us[- ]only|remote[- ,(]+us|(in|within|across) the us|,\\s*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)([^a-z0-9]|$))`,
  ca: `(canada|,\\s*(on|qc|bc|ab|mb|sk|ns|nb|pe|yt|nt|nu)([^a-z0-9]|$))`,
  uk: `(united kingdom|england|scotland|wales|northern ireland|(^|[^a-z0-9])uk([^a-z0-9]|$))`,
  eu: `(europe|european union|emea|eea|(^|[^a-z0-9])eu([^a-z0-9]|$)|europe[- ]based)`,
  au: `(australia|new zealand|(^|[^a-z0-9])anz([^a-z0-9]|$))`,
  in: `(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai)`,
  latam: `(latam|latin america|south america|central america|brazil|mexico|argentina|colombia|chile|peru)`,
  apac: `(apac|asia|asia[- ]pacific|southeast asia|oceania|japan|singapore|australia|new zealand|india|korea|taiwan|hong kong|philippines|indonesia|vietnam|thailand|malaysia)`,
  africa: `(africa|nigeria|kenya|south africa|ghana|egypt|morocco)`,
  'middle-east': `(middle east|(^|[^a-z0-9])mena([^a-z0-9]|$)|(^|[^a-z0-9])gcc([^a-z0-9]|$)|(^|[^a-z0-9])uae([^a-z0-9]|$)|united arab emirates|saudi arabia|israel|turkey|türkiye)`,
};

/** Extra region names that also cover a country (for example, North America covers the US). */
const COUNTRY_REGION_EXTRAS: Record<string, string[]> = {
  us: ['north america|north american|americas'],
  ca: ['north america|north american|americas'],
  mx: ['north america|north american|americas'],
  br: ['south america|americas'],
  sg: ['asia[- ]pacific|southeast asia'],
  jp: ['asia[- ]pacific'],
  ie: ['european union|emea|eea'],
};

/** Text patterns that mean a listing may accept applicants from this country. */
export function workFromRegionPatterns(countryCode: string): string[] {
  const keys = COUNTRY_REMOTE_REGIONS[countryCode] ?? [];
  const patterns = keys.map((key) => REMOTE_REGION_PATTERNS[key]).filter((p): p is string => Boolean(p));
  for (const extra of COUNTRY_REGION_EXTRAS[countryCode] ?? []) patterns.push(`(${extra})`);
  return patterns;
}

/**
 * Country patterns for work-from checks. "US Only" and "Remote - US" are common
 * listing locations, so the US patterns include clear applicant phrases. The
 * full-text pattern avoids a bare "us" (which could be the pronoun).
 */
export function workFromCountryPattern(countryCode: string): string | null {
  const country = COUNTRY_OPTIONS.find((c) => c.value === countryCode);
  if (!country) return null;
  if (countryCode === 'us') {
    return `(${country.pattern}|(^|[^a-z0-9])us[- ](only|based|residents?|citizens?)|remote[- ,(]+us([^a-z0-9]|$)|(in|within|across) the us)`;
  }
  return country.pattern;
}

export function workFromCountryLocationPattern(countryCode: string): string | null {
  if (countryCode !== 'us') return workFromCountryPattern(countryCode);
  return `(${COUNTRY_OPTIONS.find((c) => c.value === 'us')!.pattern}|(^|[^a-z0-9])us([^a-z0-9]|$))`;
}

export function workFromSqlPattern(countryCode: string): string | null {
  const countryPattern = workFromCountryPattern(countryCode);
  if (!countryPattern) return null;
  const parts = [countryPattern, ...workFromRegionPatterns(countryCode)];
  return `(${parts.join('|')})`;
}
