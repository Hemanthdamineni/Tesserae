import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import tool from './pdf-to-office.tool';

async function makeTestPdf(): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([500, 500]);
  page.drawText('Sample text for conversion test', { x: 50, y: 400, size: 14, font });
  const bytes = await doc.save();
  return new File([bytes as unknown as BlobPart], 'test-doc.pdf', { type: 'application/pdf' });
}

describe('pdf-to-office tool module', () => {
  it('runs conversion on uploaded PDF and returns output file', async () => {
    const file = await makeTestPdf();
    const progress: number[] = [];

    const result = await tool.run({
      files: [file],
      options: { targetFormat: 'docx', tableDetection: true, pageBreaks: true },
      onProgress: (v) => progress.push(v),
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]?.filename).toBe('test-doc.docx');
    expect(result.outputs[0]?.blob.type).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(result.outputs[0]?.blob.size).toBeGreaterThan(500);
    expect(result.stats?.filesConverted).toBe(1);
    expect(progress.at(-1)).toBe(1);
  });

  it('rejects empty file inputs', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/No PDF file provided/i);
  });

  it('honors cancellation abort signal', async () => {
    const controller = new AbortController();
    controller.abort();
    const file = await makeTestPdf();

    await expect(
      tool.run({ files: [file], options: {}, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
