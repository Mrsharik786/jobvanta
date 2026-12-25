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
    const probe = buffer.subarray(0, Math.min(buffer.length, 2 * 1024 * 1024)).toString('latin1');
    if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|SubmitForm|ImportData|XFA)\b/.test(probe)) {
      throw new ApiError(400, 'This PDF contains active or embedded content and cannot be processed.', 'UNSAFE_FILE');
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
