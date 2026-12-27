import zlib from 'node:zlib';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { ApiError } from '@/lib/errors';
import { normalizeWhitespace } from '@/lib/utils';

export const MAX_RESUME_BYTES = 8 * 1024 * 1024;
export const MAX_RESUME_TEXT = 60000;

export type ResumeKind = 'pdf' | 'docx' | 'txt';

export function detectResumeKind(filename: string, mimeType: string): ResumeKind | null {
  const name = filename.toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (name.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (name.endsWith('.docx') || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  if (name.endsWith('.txt') || mime === 'text/plain') return 'txt';
  return null;
}

/** PDF names that mark scripts, embedded files, or form actions we do not process. */
const PDF_ACTIVE_NAME = /\/(?:JavaScript|JS|Launch|EmbeddedFile|RichMedia|SubmitForm|ImportData|XFA)(?![A-Za-z0-9])/;

/** Skip a PDF literal string "(...)" with nested parentheses and backslash escapes. */
function skipPdfLiteralString(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      i++;
    } else if (c === '(') {
      depth++;
    } else if (c === ')') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return text.length;
}

/**
 * Copy PDF syntax outside strings and comments. Text inside strings (URLs, page
 * text, code samples) is data, not a PDF name, so it must not look like one.
 */
function collectPdfNames(text: string, out: string[]): void {
  let i = 0;
  let chunkStart = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '(') {
      out.push(text.slice(chunkStart, i), ' ');
      i = skipPdfLiteralString(text, i);
      chunkStart = i;
    } else if (c === '<' && text[i + 1] === '<') {
      // Dictionary opener, not a hex string.
      i += 2;
    } else if (c === '<') {
      const end = text.indexOf('>', i + 1);
      out.push(text.slice(chunkStart, i), ' ');
      i = end === -1 ? text.length : end + 1;
      chunkStart = i;
    } else if (c === '%') {
      const nl = text.indexOf('\n', i);
      out.push(text.slice(chunkStart, i), ' ');
      i = nl === -1 ? text.length : nl + 1;
      chunkStart = i;
    } else {
      i++;
    }
  }
  if (chunkStart < text.length) out.push(text.slice(chunkStart));
}

/** Object streams hold dictionaries in a compressed stream, so inflate and keep their syntax. */
function collectObjectStream(data: Buffer, dictText: string, out: string[], budget: { left: number }): void {
  if (budget.left <= 0) return;
  try {
    let text: string;
    if (/\/Filter\b/.test(dictText)) {
      if (!/\/FlateDecode\b|\/Fl\b/.test(dictText)) return;
      text = zlib.inflateSync(data).toString('latin1');
    } else {
      text = data.toString('latin1');
    }
    if (text.length > budget.left) text = text.slice(0, budget.left);
    budget.left -= text.length;
    collectPdfNames(text, out);
  } catch {
    // Unreadable object stream: skip it. The extractor reports unreadable PDFs separately.
  }
}

/**
 * Return PDF dictionary syntax without string contents or stream bodies. Page
 * text, URLs, and compressed content, font, or image streams can hold byte
 * sequences like "/JS" that are not PDF names. Object streams (/Type /ObjStm)
 * hold real dictionaries, so their inflated text is included.
 */
function pdfDictionaryProbe(buffer: Buffer): string {
  const raw = buffer.toString('latin1');
  const parts: string[] = [];
  const budget = { left: 2 * 1024 * 1024 };
  let segmentStart = 0;
  let dictStart = 0;
  let i = raw.indexOf('stream', segmentStart);
  while (i !== -1) {
    let k = i + 6;
    while (raw[k] === ' ' || raw[k] === '\t') k++;
    const eolLen = raw[k] === '\r' && raw[k + 1] === '\n' ? 2 : raw[k] === '\n' || raw[k] === '\r' ? 1 : 0;
    let p = i - 1;
    while (p >= segmentStart && (raw[p] === '\n' || raw[p] === '\r' || raw[p] === ' ' || raw[p] === '\t')) p--;
    // A stream keyword follows a dictionary (>>) and a line break. "endstream" fails this check.
    if (eolLen === 0 || p < segmentStart + 1 || raw[p] !== '>' || raw[p - 1] !== '>') {
      i = raw.indexOf('stream', i + 6);
      continue;
    }
    collectPdfNames(raw.slice(segmentStart, i), parts);
    const dictText = parts.slice(dictStart).join('');
    const dataStart = k + eolLen;
    const endIdx = raw.indexOf('endstream', dataStart);
    const dataEnd = endIdx === -1 ? raw.length : endIdx;
    if (/\/Type\s*\/ObjStm\b/.test(dictText)) {
      collectObjectStream(buffer.subarray(dataStart, dataEnd), dictText, parts, budget);
    }
    dictStart = parts.length;
    const nextStart = endIdx === -1 ? raw.length : endIdx + 9;
    segmentStart = nextStart;
    i = raw.indexOf('stream', nextStart);
  }
  collectPdfNames(raw.slice(segmentStart), parts);
  // Decode #xx escapes in PDF names (for example /J#61vaScript) before matching.
  return parts.join('').replace(/#([0-9A-Fa-f]{2})/g, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/** Reject executable or embedded active content in uploaded documents. */
export function validateResumeFile(buffer: Buffer, filename: string, mimeType: string): ResumeKind {
  const kind = detectResumeKind(filename, mimeType);
  if (!kind) throw new ApiError(400, 'Only PDF, DOCX, and TXT resumes are accepted.', 'BAD_FILE_TYPE');
  if (buffer.length === 0) throw new ApiError(400, 'The uploaded file is empty.', 'EMPTY_FILE');
  if (buffer.length > MAX_RESUME_BYTES) throw new ApiError(400, 'Resume files must be 8 MB or smaller.', 'FILE_TOO_LARGE');

  if (kind === 'pdf') {
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new ApiError(400, 'This file is not a valid PDF document.', 'BAD_FILE');
    }
    if (PDF_ACTIVE_NAME.test(pdfDictionaryProbe(buffer))) {
      throw new ApiError(
        400,
        'This PDF contains active or embedded content (scripts, attachments, or special form data) and cannot be processed. Print it again with "Save as PDF", or upload the DOCX version.',
        'UNSAFE_FILE',
      );
    }
  } else if (kind === 'docx') {
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new ApiError(400, 'This file is not a valid DOCX document.', 'BAD_FILE');
    }
    const probe = buffer.toString('latin1');
    if (!probe.includes('word/')) throw new ApiError(400, 'This DOCX file does not contain a Word document.', 'BAD_FILE');
    if (/vbaProject\.bin/i.test(probe) || filename.toLowerCase().endsWith('.docm')) {
      throw new ApiError(400, 'Macro-enabled documents are not accepted. Save the file as DOCX and try again.', 'UNSAFE_FILE');
    }
  } else {
    // Plain text: reject binary payloads and null bytes.
    if (buffer.includes(0)) throw new ApiError(400, 'This text file contains binary data.', 'BAD_FILE');
    const sample = buffer.subarray(0, Math.min(buffer.length, 8000)).toString('utf8');
    const control = (sample.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g) || []).length;
    if (sample.length > 0 && control / sample.length > 0.02) {
      throw new ApiError(400, 'This text file does not look like a readable resume.', 'BAD_FILE');
    }
  }
  return kind;
}

function sanitizeExtractedText(text: string): string {
  return normalizeWhitespace(
    text
      .replace(/\u0000/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n'),
  ).slice(0, MAX_RESUME_TEXT);
}

export async function extractResumeText(buffer: Buffer, filename: string, mimeType: string): Promise<{ text: string; kind: ResumeKind }> {
  const kind = validateResumeFile(buffer, filename, mimeType);
  let text = '';
  try {
    if (kind === 'txt') {
      text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    } else if (kind === 'docx') {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value || '';
    } else {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      if (pdf.numPages > 40) throw new ApiError(400, 'PDF resumes with more than 40 pages are not supported.', 'TOO_MANY_PAGES');
      const result = await extractText(pdf, { mergePages: true });
      const rawText = result.text as unknown;
      text = Array.isArray(rawText) ? rawText.map(String).join('\n') : String(rawText ?? '');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('Resume text extraction failed', error);
    throw new ApiError(422, 'We could not read text from this file. Try a different PDF/DOCX export, or paste your resume as TXT.', 'EXTRACTION_FAILED');
  }
  const clean = sanitizeExtractedText(text);
  if (clean.replace(/\s/g, '').length < 40) {
    throw new ApiError(422, 'This resume has almost no readable text. Scanned image PDFs are not supported; upload a text-based file.', 'NO_TEXT');
  }
  return { text: clean, kind };
}
