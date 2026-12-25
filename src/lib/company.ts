import { COUNTRY_OPTIONS, REMOTE_REGION_PATTERNS } from './countries';

/** Client-safe company helpers for company pages, follows, and duplicate detection. */

/** Normalized company name: ignores case, legal suffixes, punctuation, and web domains. */
export function companyKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/\.(com|io|co|ai|org|net|app|dev|jobs|careers)\b/g, '')
    .replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|plc|co)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** URL slug for a public remote company page. */
export function companySlug(name: string): string {
  return companyKey(name).replace(/\s+/g, '-').slice(0, 80) || 'company';
}

function titleForKey(title: string): string {
  return (title || '')
    .toLowerCase()
    .replace(/\((?:[^)]*\b(?:remote|hybrid|onsite|on-site|worldwide|anywhere|full[- ]time|part[- ]time)\b[^)]*)\)/g, ' ')
    .replace(/\[(?:[^\]]*\b(?:remote|hybrid|onsite|on-site|worldwide|anywhere|full[- ]time|part[- ]time)\b[^\]]*)\]/g, ' ')
    .replace(/\b(?:fully remote|remote position|remote role|work from home|work from anywhere)\b/g, ' ')
    .replace(/\b(?:remote|worldwide|anywhere)\b/g, ' ')
    .replace(/\bsr\.?\b/g, 'senior')
    .replace(/\bjr\.?\b/g, 'junior')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function locationBucket(location: string): string {
  const loc = (location || '').toLowerCase().trim();
  if (!loc || /\b(remote|worldwide|anywhere|global|globally|all locations|location not specified|international|flexible)\b/.test(loc)) return 'anywhere';
  // Country aliases that also live in the region patterns (US Only, UK, Canada,
  // Australia, India) map to the same bucket as their full country name.
  for (const code of ['us', 'ca', 'uk', 'au', 'in']) {
    const country = COUNTRY_OPTIONS.find((c) => c.value === code);
    const regionPattern = REMOTE_REGION_PATTERNS[code];
    if ((country && new RegExp(country.pattern, 'i').test(loc)) || (regionPattern && new RegExp(regionPattern, 'i').test(loc))) {
      return `country:${code}`;
    }
  }
  for (const country of COUNTRY_OPTIONS) {
    if (new RegExp(country.pattern, 'i').test(loc)) return `country:${country.value}`;
  }
  for (const [key, pattern] of Object.entries(REMOTE_REGION_PATTERNS)) {
    if (['us', 'ca', 'uk', 'au', 'in'].includes(key)) continue;
    if (new RegExp(pattern, 'i').test(loc)) return `region:${key}`;
  }
  const city = loc.split(',')[0] ?? '';
  return `place:${city.replace(/[^a-z0-9]+/g, ' ').trim()}`;
}

/**
 * Conservative cross-source duplicate key. It matches the same company, role,
 * and hiring location written in different ways (for example "Remote" and
 * "Worldwide", or "Acme, Inc." and "acme.com"), but keeps different locations
 * or seniority levels apart.
 */
export function buildDedupeKey(companyName: string, title: string, location: string): string {
  return `${companyKey(companyName)}|${titleForKey(title)}|${locationBucket(location)}`;
}
