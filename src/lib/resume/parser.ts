import type {
  CareerPath,
  EducationEntry,
  EducationLevel,
  ExperienceEntry,
  ParsedResume,
} from '../types';
import {
  canonicalSkill,
  canonicalizeSkillList,
  degreeToLevel,
  deriveCareerPaths,
  extractSkills,
  skillCategory,
} from '../jobs/taxonomy';
import { normalizeWhitespace, truncate } from '../utils';

type SectionKey = 'summary' | 'experience' | 'education' | 'skills' | 'certifications' | 'languages' | 'projects' | 'other';

const SECTION_HEADERS: Array<{ key: SectionKey; re: RegExp }> = [
  { key: 'summary', re: /^(professional\s+)?(summary|profile|professional profile|career profile|objective|career objective|about me|about|personal statement)$/i },
  { key: 'experience', re: /^((professional|relevant|work|employment|career)\s+)?(experience|history|employment history|work history)$/i },
  { key: 'education', re: /^(education|academic background|academic history|education and training|qualifications|academic qualifications)$/i },
  { key: 'skills', re: /^(technical\s+|professional\s+|core\s+|key\s+|job\s+)?(skills|competencies|core competencies|areas of expertise|expertise|technical proficiencies|skill highlights|skills? (and|&) (abilities|interests))$/i },
  { key: 'certifications', re: /^(certifications?|licenses?|licenses? (and|&) certifications?|certifications? (and|&) licenses?|professional certifications?|credentials)$/i },
  { key: 'languages', re: /^(languages?|language skills|spoken languages)$/i },
  { key: 'projects', re: /^(projects?|personal projects|selected projects|portfolio)$/i },
  { key: 'other', re: /^(awards?|honors?|achievements?|volunteer(ing)?( experience)?|publications?|references?|interests?|hobbies|additional information|activities)$/i },
];

function cleanLine(line: string): string {
  return line.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function matchHeader(line: string): { key: SectionKey; rest: string } | null {
  if (line.length > 90) return null;
  let text = cleanLine(line);
  if (text.length > 60) return null;
  let rest = '';
  const inline = text.match(/^([A-Za-z][A-Za-z &/]{2,34}):\s*(.+)$/);
  if (inline) {
    text = inline[1]!.trim();
    rest = inline[2]!.trim();
  }
  text = text.replace(/[:•\-–—]+$/g, '').replace(/^[•\-–—*]+\s*/, '').trim();
  for (const h of SECTION_HEADERS) {
    if (h.re.test(text)) return { key: h.key, rest };
  }
  return null;
}

function splitSections(text: string): { sections: Record<SectionKey, string[]>; headerLines: string[] } {
  const sections: Record<SectionKey, string[]> = {
    summary: [],
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    languages: [],
    projects: [],
    other: [],
  };
  const headerLines: string[] = [];
  let current: SectionKey | null = null;
  for (const raw of text.split('\n')) {
    const line = cleanLine(raw);
    if (!line) continue;
    const h = matchHeader(line);
    if (h && (line.length <= 60 || h.rest)) {
      current = h.key;
      headerLines.push(line);
      if (h.rest) sections[current].push(h.rest);
      continue;
    }
    if (current) sections[current].push(line);
  }
  return { sections, headerLines };
}

function isBullet(line: string): boolean {
  return /^[•\-*–—·▪◦]\s*/.test(line);
}

function stripBullet(line: string): string {
  return cleanLine(line.replace(/^[•\-*–—·▪◦]\s*/, ''));
}

function looksLikeCompany(text: string): boolean {
  return /\b(inc|llc|l\.l\.c|ltd|limited|corp|corporation|co\.?|company|group|holdings|gmbh|plc|llp|technologies|technology|solutions|systems|software|labs|health|healthcare|hospital|clinic|bank|financial|capital|partners|consulting|agency|studio|media|university|college|school|institute|foundation|services|retail|stores|hotel|resort|restaurant|cafe|logistics|industries|enterprises|ventures|global|international|center|centre|associates|management)\b/i.test(
    text,
  );
}

function cleanCompany(value: string): { company: string; location?: string } {
  let v = cleanLine(value.replace(/^[|,–—-]+|[|,–—-]+$/g, ''));
  v = v.replace(/^(company|employer)\s*:\s*/i, '');
  if (!v) return { company: 'Company not specified' };
  const companySuffix = v.match(/^(.+?\b(?:inc\.?|llc|ltd\.?|limited|corp\.?|corporation|gmbh|plc|llp|co\.?|company|group))\s*,\s*(.+)$/i);
  if (companySuffix) return { company: companySuffix[1]!.trim(), location: companySuffix[2]!.trim() };
  if (v.length > 70) v = truncate(v, 70);
  return { company: v };
}

const MONTH_NAMES: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

function parseDateToMonth(token: string, isEnd = false): number | null {
  const t = token.trim();
  if (/^(present|current|now)$/i.test(t)) {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  const yearMatch = t.match(/(19|20)\d{2}/);
  if (!yearMatch) return null;
  const year = parseInt(yearMatch[0], 10);
  const monthWord = t.slice(0, yearMatch.index).trim().replace(/[^a-z]/gi, '').toLowerCase();
  let month = isEnd ? 11 : 0;
  if (monthWord && MONTH_NAMES[monthWord] != null) month = MONTH_NAMES[monthWord]!;
  const numeric = t.match(/^(\d{1,2})[/-](\d{4})$/);
  if (numeric) month = Math.min(11, Math.max(0, parseInt(numeric[1]!, 10) - 1));
  return year * 12 + month;
}

const DATE_TOKEN = '(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?\\s*,?\\s*(?:19|20)\\d{2}|\\d{1,2}\\/\\d{4}|(?:19|20)\\d{2})';
const DATE_RANGE_RE = new RegExp(`(${DATE_TOKEN})\\s*(?:-|–|—|to)\\s*(${DATE_TOKEN}|Present|Current|Now)`, 'i');
const DEGREE_RE = /\b(bachelor|master|associate|doctorate|ph\.?\s?d|mba|b\.?s\.?|b\.?a\.?|m\.?s\.?|m\.?a\.?|a\.?a\.?s?\.?|b\.?eng|m\.?eng|b\.?sc|m\.?sc|diploma|certificate|ged|high school diploma|doctor of)\b/i;
const INSTITUTION_RE = /\b(university|college|institute|school|academy|polytechnic|seminary|conservatory|community college|technical college)\b/i;
const ACTION_VERBS = /\b(managed|led|built|created|developed|designed|implemented|improved|increased|reduced|launched|coordinated|organized|organised|supported|handled|resolved|delivered|achieved|exceeded|trained|mentored|supervised|analyzed|analysed|automated|streamlined|collaborated|maintained|prepared|processed|administered|assisted|directed|planned|executed|negotiated|grew|saved|drove|established|produced|completed|earned|served|operated|inspected|recorded|scheduled|presented|authored|tested|deployed|monitored|facilitated|partnered|boosted|cut|won|secured)\b/i;

function extractName(lines: string[], email?: string): string | undefined {
  for (const raw of lines.slice(0, 7)) {
    let line = cleanLine(raw).replace(/^name\s*:\s*/i, '');
    if (!line || line.length > 60) continue;
    if (/@|https?:\/\/|www\.|linkedin|\d|\b(resume|curriculum vitae|vitae|profile)\b/i.test(line)) continue;
    if (matchHeader(line)) continue;
    if (/[|•]/.test(line)) {
      const first = line.split(/[|•]/)[0]!.trim();
      if (first.split(/\s+/).length <= 5 && /^[A-Za-z][A-Za-z.'’\- ]+$/.test(first)) return first;
      continue;
    }
    const words = line.split(/\s+/);
    if (words.length >= 1 && words.length <= 5 && /^[A-Za-z][A-Za-z.'’\- ]+$/.test(line) && line.length >= 2) {
      return line;
    }
  }
  if (email) {
    const local = email.split('@')[0] ?? '';
    if (/^[a-z]+[._-][a-z]+$/i.test(local)) {
      return local.split(/[._-]/).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    }
  }
  return undefined;
}

function extractContact(text: string) {
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  let phone: string | undefined;
  for (const raw of text.split('\n').slice(0, 12)) {
    const line = cleanLine(raw);
    const phoneLabel = line.match(/(?:phone|mobile|tel|telephone|cell)\s*:?\s*([+\d().\-\s]{7,24})/i);
    const candidate = phoneLabel?.[1] ?? line;
    const match = candidate.match(/(\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3}[\s.-]\s?\d{3,4}(?:[\s.-]\d{2,4})?/) || candidate.match(/(\+\d{1,3}[\s.-]?\d{6,14})/);
    if (match) {
      const digits = match[0].replace(/\D/g, '');
      if (digits.length >= 9 && digits.length <= 15 && !/^(19|20)\d{2}[\s.-]/.test(match[0].trim())) {
        phone = cleanLine(match[0]);
        break;
      }
    }
  }
  const linkedin = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/[A-Za-z0-9_%\-./]+/i)?.[0];
  const urls = text.match(/(?:https?:\/\/)?(?:www\.)?[A-Za-z0-9-]+\.(?:com|io|dev|me|net|org|co|app|portfolio)\/[A-Za-z0-9_%\-./]*/gi) ?? [];
  const website = urls.find((u) => !/linkedin\.com|email|mailto/i.test(u));
  let location: string | undefined;
  for (const raw of text.split('\n').slice(0, 12)) {
    const line = cleanLine(raw);
    if (/@|https?:\/\/|www\.|linkedin/i.test(line)) continue;
    const labeled = line.match(/(?:location|address|based in)\s*:\s*([A-Za-zÀ-ÿ.'’\- ]+,\s*[A-Za-zÀ-ÿ.'’\- ]+(?:,\s*[A-Za-zÀ-ÿ.'’\- ]+)?)/i);
    if (labeled) {
      location = cleanLine(labeled[1]!);
      break;
    }
    const cleaned = line.replace(/^[•|]\s*|\s*[|•]$/g, '').trim();
    if (/^[A-Za-zÀ-ÿ.'’\- ]{2,40},\s*[A-Za-zÀ-ÿ.'’\- ]{2,40}(?:,\s*[A-Za-zÀ-ÿ.'’\- ]{2,40})?$/.test(cleaned) && !DEGREE_RE.test(cleaned)) {
      if (cleaned.split(' ').length <= 8) {
        location = cleaned;
        break;
      }
    }
  }
  return { email, phone, linkedin, website, location };
}

function splitRoleLine(text: string): string[] {
  return text
    .split(/\s*\|\s*|\s*[•]\s*|\s+[—–]\s+|\s+-\s+|\s{2,}/)
    .map((p) => cleanLine(p).replace(/^[,|–—-]+|[,|–—-]+$/g, ''))
    .filter(Boolean);
}

function parseExperience(lines: string[]): { entries: ExperienceEntry[]; yearsExperience: number } {
  const cleaned = lines.map(cleanLine).filter(Boolean);
  // Ignore a leading summary-like sentence without a date.
  const anchors: Array<{ index: number; start: number | null; end: number | null; current: boolean; text: string }> = [];
  for (let i = 0; i < cleaned.length; i++) {
    const line = cleaned[i]!;
    const m = line.match(DATE_RANGE_RE);
    if (!m) continue;
    anchors.push({
      index: i,
      start: parseDateToMonth(m[1]!),
      end: parseDateToMonth(m[2]!, true),
      current: /^(present|current|now)$/i.test(m[2]!),
      text: m[0],
    });
  }

  const entries: ExperienceEntry[] = [];
  const spans: Array<{ from: number; to: number }> = [];

  if (anchors.length === 0) {
    // No dates found. Parse simple title/company pairs only when clearly present.
    const nonBullets = cleaned.map((line, index) => ({ line, index })).filter(({ line }) => !isBullet(line));
    for (let i = 0; i + 1 < nonBullets.length; i += 2) {
      const a = nonBullets[i]!;
      const b = nonBullets[i + 1]!;
      if (DEGREE_RE.test(a.line)) break;
      const parts = splitRoleLine(a.line);
      let title = a.line;
      let company = b.line;
      if (parts.length >= 2) {
        title = parts[0]!;
        company = parts[1]!;
      } else if (/\bat\b/i.test(a.line)) {
        [title, company] = a.line.split(/\s+at\s+/i) as [string, string];
      }
      if (title.length > 80 || company.length > 80) continue;
      entries.push({ title: cleanLine(title), company: cleanCompany(company).company, description: '' });
    }
    return { entries: entries.slice(0, 20), yearsExperience: 0 };
  }

  for (let a = 0; a < anchors.length; a++) {
    const anchor = anchors[a]!;
    const line = cleaned[anchor.index]!;
    const range = line.match(DATE_RANGE_RE)!;
    let pre = cleanLine(line.replace(range[0], '').replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, ''));
    let title = '';
    let company = '';
    let location: string | undefined;
    let spanFrom = anchor.index;

    const assignFromParts = (parts: string[], fallbackLine?: string) => {
      if (parts.length >= 2) {
        title = parts[0]!;
        const comp = cleanCompany(parts[1]!);
        company = comp.company;
        location = parts[2] ? cleanLine(parts.slice(2).join(', ')) : comp.location;
      } else if (parts.length === 1) {
        const part = parts[0]!;
        if (looksLikeCompany(part) && fallbackLine) {
          company = cleanCompany(part).company;
          title = fallbackLine;
        } else {
          title = part;
          company = fallbackLine || '';
        }
      }
    };

    const prev = anchor.index - 1 >= 0 ? cleaned[anchor.index - 1]! : '';
    const prev2 = anchor.index - 2 >= 0 ? cleaned[anchor.index - 2]! : '';
    const prevIsUsable = (line: string | undefined, idx: number) =>
      Boolean(line) && idx >= 0 && !isBullet(line!) && !DATE_RANGE_RE.test(line!) && !/^(experience|employment|work history)$/i.test(line!);

    if (pre) {
      const atSplit = pre.match(/^(.+?)\s+at\s+(.+)$/i);
      if (atSplit && !/[|•]/.test(atSplit[1]!)) {
        title = cleanLine(atSplit[1]!);
        const comp = cleanCompany(atSplit[2]!.replace(/[,|–—-]\s*$/, ''));
        company = comp.company;
        location = comp.location;
      } else {
        const parts = splitRoleLine(pre);
        if (parts.length >= 2) {
          assignFromParts(parts);
        } else if (prevIsUsable(prev, anchor.index - 1)) {
          if (looksLikeCompany(pre)) {
            company = cleanCompany(pre).company;
            title = prev;
            spanFrom = anchor.index - 1;
          } else {
            title = pre;
            const comp = cleanCompany(prev);
            company = comp.company;
            location = comp.location;
            spanFrom = anchor.index - 1;
          }
        } else {
          title = pre;
        }
      }
    } else {
      // Date sits on its own line (or after a separator): pull role/company from nearby lines.
      if (prevIsUsable(prev, anchor.index - 1)) {
        if (/^(.+?)\s+at\s+(.+)$/i.test(prev)) {
          const [t, c] = prev.split(/\s+at\s+/i) as [string, string];
          title = cleanLine(t);
          const comp = cleanCompany(c);
          company = comp.company;
          location = comp.location;
          spanFrom = anchor.index - 1;
        } else {
          const prevParts = splitRoleLine(prev);
          if (prevParts.length >= 2) {
            assignFromParts(prevParts);
            spanFrom = anchor.index - 1;
          } else if (prevIsUsable(prev2, anchor.index - 2) && !DATE_RANGE_RE.test(prev2)) {
            if (looksLikeCompany(prev2) && !looksLikeCompany(prev)) {
              company = cleanCompany(prev2).company;
              title = prev;
            } else if (looksLikeCompany(prev)) {
              title = prev2;
              const comp = cleanCompany(prev);
              company = comp.company;
              location = comp.location;
            } else {
              title = prev2;
              company = cleanCompany(prev).company;
            }
            spanFrom = anchor.index - 2;
          } else {
            if (looksLikeCompany(prev)) {
              company = cleanCompany(prev).company;
              title = 'Role not specified';
            } else {
              title = prev;
            }
            spanFrom = anchor.index - 1;
          }
        }
      }
    }

    if (!title && !company) {
      // Last resort: use the line without the date.
      title = cleanLine(pre) || 'Role not specified';
    }
    if (!company) company = 'Company not specified';
    // Separate a location from title text only if clearly a comma suffix.
    if (!location && title.includes(' — ')) {
      const [t, ...rest] = title.split(' — ');
      title = t!;
      location = rest.join(' — ');
    }

    // Description lines: between this anchor and the start of the next anchor.
    let endIdx = cleaned.length;
    if (a + 1 < anchors.length) {
      const next = anchors[a + 1]!;
      // The next anchor might consume up to two lines above it.
      endIdx = next.index;
      for (let k = 1; k <= 2; k++) {
        const candidate = cleaned[next.index - k];
        if (candidate && !isBullet(candidate) && !DATE_RANGE_RE.test(candidate)) endIdx = next.index - k;
        else break;
      }
    }
    const descLines: string[] = [];
    for (let k = anchor.index + 1; k < endIdx; k++) {
      const textLine = cleaned[k];
      if (textLine) descLines.push(stripBullet(textLine));
    }

    entries.push({
      title: cleanLine(title).slice(0, 140) || 'Role not specified',
      company: cleanCompany(company).company.slice(0, 140),
      location: location ? cleanLine(location).slice(0, 120) : undefined,
      startDate: range[1]!.trim(),
      endDate: anchor.current ? 'Present' : range[2]!.trim(),
      current: anchor.current,
      description: truncate(descLines.join('\n'), 1400),
    });
    spans.push({ from: spanFrom, to: endIdx });
  }

  // Calculate total experience from merged date intervals.
  const nowMonth = new Date().getFullYear() * 12 + new Date().getMonth();
  const intervals = anchors
    .map((an) => ({ start: an.start, end: an.current ? nowMonth : (an.end ?? an.start) }))
    .filter((iv): iv is { start: number; end: number } => iv.start != null && iv.end != null && iv.end >= iv.start)
    .map((iv) => ({ start: Math.min(iv.start, iv.end), end: Math.max(iv.start, iv.end) }))
    .sort((a, b) => a.start - b.start);
  let totalMonths = 0;
  let curStart: number | null = null;
  let curEnd: number | null = null;
  for (const iv of intervals) {
    if (curStart == null || curEnd == null) {
      curStart = iv.start;
      curEnd = iv.end;
    } else if (iv.start <= curEnd + 1) {
      curEnd = Math.max(curEnd, iv.end);
    } else {
      totalMonths += curEnd - curStart + 1;
      curStart = iv.start;
      curEnd = iv.end;
    }
  }
  if (curStart != null && curEnd != null) totalMonths += curEnd - curStart + 1;
  const years = Math.min(50, Math.round((totalMonths / 12) * 10) / 10);
  return { entries: entries.slice(0, 20), yearsExperience: years };
}

function extractDegreeText(part: string, institution: string): string {
  let degree = cleanLine(part);
  const yearMatch = degree.match(/(?:19|20)\d{2}(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|present))?/i);
  degree = degree.replace(yearMatch?.[0] ?? '', '');
  if (institution) degree = degree.replace(new RegExp(institution.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '');
  degree = degree.replace(/\b(gpa|grade|honors|honours|graduated|expected|major|minor)\b.*$/i, '');
  degree = degree.replace(/\s*[|,–—]\s*$/g, '').replace(/^[\s|,–—:-]+/g, '').trim();
  return truncate(degree || 'Degree', 130);
}

function parseEducation(lines: string[]): EducationEntry[] {
  const cleaned = lines.map(stripBullet).filter(Boolean);
  const usedAsInstitution = new Set<number>();
  const entries: EducationEntry[] = [];
  let pendingInstitution = '';
  for (let i = 0; i < cleaned.length; i++) {
    const line = cleaned[i]!;
    const hasDegree = DEGREE_RE.test(line);
    const hasInst = INSTITUTION_RE.test(line);
    const yearRegex = /(?:19|20)\d{2}(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|present))?/i;
    const yearMatch = line.match(yearRegex);
    const year = yearMatch?.[0]?.replace(/\s+/g, ' ') ?? '';

    if (hasDegree && hasInst) {
      const parts = line.split(/\s*[|•]\s*|\s+[—–]\s+|\s+-\s+|,\s+(?=[A-Z])/).map(cleanLine).filter(Boolean);
      const degreePart = parts.find((p) => DEGREE_RE.test(p)) ?? line;
      const instPart = parts.find((p) => INSTITUTION_RE.test(p)) ?? line;
      const instYear = instPart.match(yearRegex)?.[0]?.replace(/\s+/g, ' ') ?? year;
      entries.push({
        degree: extractDegreeText(degreePart, instPart),
        institution: truncate(cleanLine(instPart.replace(yearRegex, '').replace(/^[\s,|–—-]+|[\s,|–—-]+$/g, '').replace(/^(university|college|institute|school)\s*:\s*/i, '')), 130),
        year: year || instYear,
      });
      pendingInstitution = '';
    } else if (hasDegree) {
      let institution = pendingInstitution;
      let instYear = '';
      pendingInstitution = '';
      if (!institution) {
        for (let j = i + 1; j <= Math.min(cleaned.length - 1, i + 3); j++) {
          if (cleaned[j] && INSTITUTION_RE.test(cleaned[j]!) && !DEGREE_RE.test(cleaned[j]!)) {
            institution = cleaned[j]!;
            usedAsInstitution.add(j);
            instYear = institution.match(yearRegex)?.[0]?.replace(/\s+/g, ' ') ?? '';
            break;
          }
        }
      } else {
        instYear = institution.match(yearRegex)?.[0]?.replace(/\s+/g, ' ') ?? '';
        for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
          if (cleaned[j] === institution) usedAsInstitution.add(j);
        }
      }
      const instClean = cleanCompany(institution.replace(yearRegex, '')).company;
      entries.push({
        degree: extractDegreeText(line, institution),
        institution: truncate(cleanLine(instClean || institution || 'Institution not specified').replace(/[,\s]+$/, ''), 130),
        year: year || instYear,
      });
    } else if (hasInst && !usedAsInstitution.has(i)) {
      pendingInstitution = line;
    }
  }
  // De-duplicate by institution + degree
  const seen = new Set<string>();
  return entries.filter((e) => {
    const key = `${e.degree.toLowerCase()}|${e.institution.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 10);
}

function parseLanguages(lines: string[], fullText: string): string[] {
  const out: string[] = [];
  const source = lines.length > 0 ? lines.join(', ') : (fullText.match(/(?:languages?|language skills)\s*:\s*([^\n]+)/i)?.[1] ?? '');
  if (!source) return out;
  const known = ['English', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Mandarin', 'Cantonese', 'Chinese', 'Arabic', 'Hindi', 'Urdu', 'Bengali', 'Punjabi', 'Russian', 'Japanese', 'Korean', 'Vietnamese', 'Tagalog', 'Polish', 'Turkish', 'Dutch', 'Swedish', 'Norwegian', 'Danish', 'Greek', 'Hebrew', 'Persian', 'Farsi', 'Swahili', 'Indonesian', 'Malay', 'Thai', 'Romanian', 'Czech', 'Ukrainian', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Hausa', 'Yoruba', 'Somali', 'Amharic'];
  for (const part of source.split(/[,;|•·\n]/).map((p) => stripBullet(p)).filter(Boolean)) {
    const cleaned = cleanLine(part).replace(/^(languages?)\s*:\s*/i, '');
    if (!cleaned || cleaned.length > 50) continue;
    const first = cleaned.split(/[\s(–—-]/)[0] ?? '';
    if (known.some((k) => k.toLowerCase() === first.toLowerCase() || cleaned.toLowerCase().startsWith(k.toLowerCase() + ' '))) {
      out.push(cleaned.replace(/^and\s+/i, ''));
    } else if (/\b(native|fluent|proficient|conversational|basic|intermediate|advanced|beginner|bilingual|working proficiency|professional)\b/i.test(cleaned)) {
      out.push(cleaned.replace(/^and\s+/i, ''));
    }
  }
  return Array.from(new Set(out)).slice(0, 12);
}

function parseCertifications(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    let line = stripBullet(raw).replace(/^(certifications?|licenses?|credentials?)\s*:\s*/i, '');
    if (!line || line.length < 3) continue;
    line = line.replace(/\s+[|–—]\s+.*(?:19|20)\d{2}.*$/, '').trim();
    if (line.length > 160) continue;
    out.push(line);
  }
  return Array.from(new Set(out)).slice(0, 15);
}

function parseSummary(lines: string[], fallback: { name?: string; years: number; latestTitle?: string; skills: string[]; experienceCount: number }): string {
  if (lines.length > 0) {
    const text = lines.join(' ').replace(/^(summary|profile|objective|about)\s*:\s*/i, '').trim();
    if (text.length >= 30) return truncate(text, 1200);
  }
  const skills = fallback.skills.slice(0, 5);
  const skillText = skills.length > 0 ? ` Key skills include ${skills.slice(0, -1).join(', ')}${skills.length > 1 ? ' and ' : ''}${skills[skills.length - 1]}.` : '';
  if (fallback.experienceCount > 0 && fallback.latestTitle) {
    const yearsText = fallback.years > 0 ? `${fallback.years % 1 === 0 ? fallback.years : fallback.years.toFixed(1)} year${fallback.years === 1 ? '' : 's'} of` : '';
    return truncate(`Professional with ${yearsText ? yearsText + ' ' : ''}experience, most recently as ${fallback.latestTitle}.${skillText}`, 1200);
  }
  if (skills.length > 0) {
    return truncate(`Skills-focused candidate with demonstrated strengths in ${skills.slice(0, -1).join(', ')}${skills.length > 1 ? ' and ' : ''}${skills[skills.length - 1]}.${fallback.experienceCount ? '' : ' Early-career profile; add work experience to strengthen it.'}`, 1200);
  }
  return '';
}

function parseRawSkillsTokens(lines: string[]): string[] {
  const tokens: string[] = [];
  for (const raw of lines) {
    let line = stripBullet(raw).replace(/^[A-Za-z /&]{2,28}:\s*/, '');
    for (let part of line.split(/[,;|•·]/)) {
      part = cleanLine(part).replace(/^(and|or)\s+/i, '').replace(/^[•\-–—]\s*/, '').trim();
      if (part.length < 2 || part.length > 45) continue;
      if (part.split(/\s+/).length > 5) continue;
      if (/\b(experience|responsible|knowledge|ability|skills?)\b/i.test(part) && part.split(/\s+/).length > 3) continue;
      tokens.push(part);
    }
  }
  return tokens;
}

export function parseResumeText(text: string, method = 'local'): ParsedResume {
  const normalized = normalizeWhitespace(text);
  const lines = normalized.split('\n').map(cleanLine).filter(Boolean);
  const { sections } = splitSections(normalized);
  const contact = extractContact(normalized);
  const name = extractName(lines, contact.email);

  const exp = parseExperience(sections.experience);
  const education = parseEducation(sections.education);
  let highestEducation: EducationLevel = 'UNKNOWN';
  const ranks: EducationLevel[] = ['DOCTORATE', 'MASTER', 'BACHELOR', 'ASSOCIATE', 'HIGH_SCHOOL'];
  for (const level of ranks) {
    if (education.some((e) => degreeToLevel(`${e.degree} ${e.institution}`) === level)) {
      highestEducation = level;
      break;
    }
  }
  if (highestEducation === 'UNKNOWN') {
    // Fall back to degree mentions only inside the education section (not job requirements).
    for (const level of ranks) {
      if (education.some((e) => degreeToLevel(e.degree) === level)) {
        highestEducation = level;
        break;
      }
    }
  }

  const rawSkillTokens = parseRawSkillsTokens(sections.skills);
  const dictionarySkills = extractSkills(normalized);
  const skills: string[] = [];
  const seenSkills = new Set<string>();
  const addSkill = (value: string) => {
    const canonical = canonicalSkill(value);
    const key = canonical.toLowerCase();
    if (!key || seenSkills.has(key)) return;
    seenSkills.add(key);
    skills.push(canonical);
  };
  const sectionCanonical = canonicalizeSkillList(rawSkillTokens);
  for (const name of sectionCanonical) {
    if (skillCategory(name)) addSkill(name);
  }
  for (const token of rawSkillTokens) {
    if (skills.length >= 45) break;
    if (!skillCategory(canonicalSkill(token))) addSkill(token);
  }
  for (const name of dictionarySkills) {
    if (skills.length >= 50) break;
    addSkill(name);
  }

  const technicalSkills: string[] = [];
  const professionalSkills: string[] = [];
  const transferableSkills: string[] = [];
  for (const skill of skills) {
    const cat = skillCategory(skill);
    if (cat === 'technical') technicalSkills.push(skill);
    else if (cat === 'transferable') transferableSkills.push(skill);
    else if (cat === 'professional' || cat === 'license' || cat === 'domain') professionalSkills.push(skill);
    else {
      // Unknown/custom tokens: treat tool-like tokens as technical, otherwise professional.
      if (/\b(sql|api|python|java|script|cloud|data|software|system|excel|office|crm|pos|ehr|emr|cad|html|css|aws|azure|linux|network|machine)\b/i.test(skill)) technicalSkills.push(skill);
      else professionalSkills.push(skill);
    }
  }

  const languages = parseLanguages(sections.languages, normalized);
  if (languages.length > 0 && !seenSkills.has('multilingual') && languages.length >= 2) {
    // Keep languages separate; do not infer fluency.
  }
  const certifications = parseCertifications(sections.certifications);
  const summary = parseSummary(sections.summary, {
    name,
    years: exp.yearsExperience,
    latestTitle: exp.entries[0]?.title,
    skills,
    experienceCount: exp.entries.length,
  });

  const careerPaths: CareerPath[] = deriveCareerPaths({
    skills,
    technicalSkills,
    professionalSkills,
    transferableSkills,
    experience: exp.entries,
    summary,
  });

  // Transparent, heuristic resume checklist. It is not a guarantee of ATS performance.
  const atsNotes: string[] = [];
  let atsScore = 0;
  if (contact.email) atsScore += 10; else atsNotes.push('Add a professional email address.');
  if (contact.phone) atsScore += 7; else atsNotes.push('Add a phone number so recruiters can reach you.');
  if (contact.location) atsScore += 5; else atsNotes.push('Add your city and country or region.');
  if (contact.linkedin || contact.website) atsScore += 4; else atsNotes.push('Add a LinkedIn profile or portfolio link.');
  if (summary.length >= 80) atsScore += 10; else atsNotes.push('Write a short professional summary with your target role and strengths.');
  if (skills.length >= 8) atsScore += 14;
  else if (skills.length >= 4) { atsScore += 9; atsNotes.push('List more relevant skills, tools, and certifications.'); }
  else { atsScore += 3; atsNotes.push('Add a dedicated skills section with at least 6 relevant skills.'); }
  const datedExp = exp.entries.filter((e) => e.startDate && e.endDate).length;
  if (datedExp >= 2) atsScore += 18;
  else if (datedExp === 1) { atsScore += 12; atsNotes.push('Add another work experience entry if you have one.'); }
  else { atsNotes.push('Add work experience with job title, company, and dates.'); }
  const expText = exp.entries.map((e) => e.description ?? '').join(' ');
  if (/\d+(\.\d+)?\s?(%|percent|\$|€|£)?/.test(expText)) atsScore += 8; else atsNotes.push('Add measurable results such as percentages, revenue, volume, or time saved.');
  if (ACTION_VERBS.test(expText)) atsScore += 8; else if (datedExp > 0) atsNotes.push('Start experience bullets with action verbs such as managed, built, or improved.');
  if (education.length > 0) atsScore += 8; else atsNotes.push('Add your education, training, or relevant certifications.');
  if (certifications.length > 0 || languages.length > 0) atsScore += 4;
  if (normalized.length >= 1200 && normalized.length <= 14000) atsScore += 6; else if (normalized.length < 1200) atsNotes.push('Your resume is short. Add more detail about your experience and results.');
  atsScore = Math.max(0, Math.min(100, atsScore));

  return {
    name,
    email: contact.email,
    phone: contact.phone,
    location: contact.location,
    linkedin: contact.linkedin,
    website: contact.website,
    summary,
    skills,
    technicalSkills,
    professionalSkills,
    transferableSkills,
    experience: exp.entries,
    education,
    certifications,
    languages,
    careerPaths,
    yearsExperience: exp.yearsExperience,
    highestEducation,
    atsScore,
    atsNotes: atsNotes.slice(0, 10),
    parseMethod: method,
  };
}

