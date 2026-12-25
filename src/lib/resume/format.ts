import type { EducationEntry, ExperienceEntry } from '../types';

export interface ResumeTextInput {
  name: string;
  email?: string;
  phone?: string;
  location?: string;
  summary?: string;
  skills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  certifications: string[];
  languages: string[];
}

/** Format resume facts as a clean plain-text document. Used for builder, downloads and previews. */
export function formatResumeText(input: ResumeTextInput): string {
  const lines: string[] = [];
  lines.push((input.name || 'Resume').trim());
  if (input.location) lines.push(input.location.trim());
  const contact = [input.email, input.phone].filter(Boolean).join(' | ');
  if (contact) lines.push(contact);
  lines.push('');

  if (input.summary?.trim()) {
    lines.push('PROFESSIONAL SUMMARY');
    lines.push(input.summary.trim());
    lines.push('');
  }
  if (input.skills.length > 0) {
    lines.push('SKILLS');
    lines.push(input.skills.join(', '));
    lines.push('');
  }
  if (input.experience.length > 0) {
    lines.push('EXPERIENCE');
    for (const exp of input.experience) {
      const dates = [exp.startDate, exp.current ? 'Present' : exp.endDate].filter(Boolean).join(' - ');
      const parts = [exp.title, exp.company, exp.location, dates].filter(Boolean);
      lines.push(parts.join(' | '));
      if (exp.description) {
        for (const raw of exp.description.split('\n')) {
          const item = raw.replace(/^[•\-*]\s*/, '').trim();
          if (item) lines.push(`• ${item}`);
        }
      }
      lines.push('');
    }
  }
  if (input.education.length > 0) {
    lines.push('EDUCATION');
    for (const edu of input.education) {
      const degree = [edu.degree, edu.field && !edu.degree.toLowerCase().includes(edu.field.toLowerCase()) ? edu.field : ''].filter(Boolean).join(', ');
      lines.push([degree, edu.institution, edu.location, edu.year].filter(Boolean).join(' | '));
    }
    lines.push('');
  }
  if (input.certifications.length > 0) {
    lines.push('CERTIFICATIONS');
    for (const cert of input.certifications) lines.push(`• ${cert}`);
    lines.push('');
  }
  if (input.languages.length > 0) {
    lines.push('LANGUAGES');
    lines.push(input.languages.join(', '));
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}
