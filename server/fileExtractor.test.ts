import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanExtractedText,
  detectDocumentKind,
  extractDocumentTextFromBuffer,
} from './fileExtractor';

// Minimal valid single-page PDF containing the literal text "Hello Zelora PDF"
function buildMinimalTestPdf(): Buffer {
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    '4 0 obj\n<< /Length 49 >>\nstream\nBT /F1 16 Tf 36 72 Td (Hello Zelora PDF) Tj ET\nendstream\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }
  const xrefOffset = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, 'utf8');
}

test('detectDocumentKind identifies PDF, DOCX, and plain text accurately', () => {
  assert.equal(detectDocumentKind('report.pdf', 'application/pdf'), 'pdf');
  assert.equal(detectDocumentKind('proposal.DOCX', 'application/octet-stream'), 'docx');
  assert.equal(
    detectDocumentKind(
      'notes',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ),
    'docx'
  );
  assert.equal(detectDocumentKind('app.ts', 'text/plain'), 'text');
});

test('cleanExtractedText strips null bytes and truncates safely', () => {
  const cleaned = cleanExtractedText(
    'Hello\u0000 World from Zelora AI\r\n\r\n\r\n\r\n\r\nExtra trailing content',
    20
  );
  assert.equal(cleaned.truncated, true);
  assert.equal(cleaned.text.includes('\u0000'), false);
  assert.equal(cleaned.text.includes('truncated'), true);
});

test('extractDocumentTextFromBuffer extracts real readable text from a PDF buffer', async () => {
  const pdfBuf = buildMinimalTestPdf();
  const result = await extractDocumentTextFromBuffer({
    buffer: pdfBuf,
    fileName: 'sample.pdf',
    mimeType: 'application/pdf',
  });
  assert.equal(result.detectedType, 'pdf');
  assert.equal(result.pageCount, 1);
  assert.equal(result.text.includes('Hello Zelora PDF'), true);
});

test('extractDocumentTextFromBuffer rejects corrupted PDF buffers with a clear message', async () => {
  await assert.rejects(
    () =>
      extractDocumentTextFromBuffer({
        buffer: Buffer.from('not-a-valid-pdf-binary', 'utf8'),
        fileName: 'broken.pdf',
        mimeType: 'application/pdf',
      }),
    /Could not read this PDF file/i
  );
});
