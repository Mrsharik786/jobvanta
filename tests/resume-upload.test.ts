import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { validateResumeFile } from '../src/lib/resume/extract';

function pdf(body: string): Buffer {
  return Buffer.from(`%PDF-1.4\n${body}\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`, 'latin1');
}

function rejectCode(buffer: Buffer, filename = 'resume.pdf'): string | undefined {
  try {
    validateResumeFile(buffer, filename, 'application/pdf');
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
}

test('accepts a PDF resume with links and text that mention /JS or /JavaScript', () => {
  const file = pdf(
    [
      '1 0 obj',
      '<</Type /Catalog /Pages 2 0 R>>',
      'endobj',
      '6 0 obj',
      '<</Type /Annot /Subtype /Link /A <</Type /Action /S /URI /URI (https://example.com/JavaScript/JS/Launch)>> /Contents (/S /JavaScript /JS (not code))>>',
      'endobj',
    ].join('\n'),
  );
  assert.equal(validateResumeFile(file, 'resume.pdf', 'application/pdf'), 'pdf');
});

test('accepts a PDF resume whose hex string contains active-looking names', () => {
  const file = pdf(
    '7 0 obj\n<</Type /Annot /Subtype /Link /A <</Type /Action /S /URI /URI (https://example.com/portfolio/JS/)>> /T <2F4A617661536372697074>>\nendobj',
  );
  assert.equal(validateResumeFile(file, 'resume.pdf', 'application/pdf'), 'pdf');
});

test('accepts a PDF resume whose compressed page content contains active-looking text', () => {
  const content = zlib.deflateSync(Buffer.from('BT /F1 12 Tf (JavaScript notes: /JS /JavaScript /Launch) Tj ET', 'latin1'));
  const file = Buffer.concat([
    Buffer.from(`%PDF-1.4\n5 0 obj\n<</Length ${content.length} /Filter /FlateDecode>>\nstream\n`, 'latin1'),
    content,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ]);
  assert.equal(validateResumeFile(file, 'resume.pdf', 'application/pdf'), 'pdf');
});

test('rejects PDF resumes with JavaScript actions, including escaped names and compressed object streams', () => {
  const plain = pdf('1 0 obj\n<</Type /Catalog /OpenAction <</S /JavaScript /JS (app.alert(1))>>>>\nendobj');
  assert.equal(rejectCode(plain), 'UNSAFE_FILE');

  const escaped = pdf('1 0 obj\n<</Type /Catalog /OpenAction <</S /J#61vaScript /JS (app.alert(1))>>>>\nendobj');
  assert.equal(rejectCode(escaped), 'UNSAFE_FILE');

  const packed = zlib.deflateSync(Buffer.from('1 0 <</Type /Catalog /OpenAction <</S /JavaScript /JS (app.alert(1))>>>>', 'latin1'));
  const objectStream = Buffer.concat([
    Buffer.from(`%PDF-1.4\n8 0 obj\n<</Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${packed.length}>>\nstream\n`, 'latin1'),
    packed,
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ]);
  assert.equal(rejectCode(objectStream), 'UNSAFE_FILE');
});

test('rejects PDF resumes with embedded files or XFA forms', () => {
  const embedded = pdf(
    '3 0 obj\n<</Type /Filespec /F (a.txt) /EF <</F 4 0 R /UF 4 0 R>>>>\nendobj\n4 0 obj\n<</Type /EmbeddedFile /Length 5>>\nstream\nhello\nendstream\nendobj',
  );
  assert.equal(rejectCode(embedded), 'UNSAFE_FILE');

  const xfa = pdf('1 0 obj\n<</Type /Catalog /AcroForm <</XFA 2 0 R>>>>\nendobj');
  assert.equal(rejectCode(xfa), 'UNSAFE_FILE');
});
