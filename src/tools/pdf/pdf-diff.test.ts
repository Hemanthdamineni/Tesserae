import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import tool from './pdf-diff.tool';
import { makePdf } from './pdf-test-helpers';

async function makeTextPdf(lines: string[], name = 'text.pdf'): Promise<File> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  lines.forEach((line, index) => {
    page.drawText(line, { x: 20, y: 250 - index * 20, size: 12, font });
  });
  const bytes = await doc.save();
  return new File([bytes.slice().buffer], name, { type: 'application/pdf' });
}

describe('pdf-diff', () => {
  it('reports no changes for identical PDFs', async () => {
    const lines = ['alpha', 'beta', 'gamma'];
    const result = await tool.run({
      files: [await makeTextPdf(lines, 'a.pdf'), await makeTextPdf(lines, 'b.pdf')],
      options: {},
    });
    expect(result.stats).toMatchObject({ pages: 1, changedPages: 0, added: 0, removed: 0 });
    expect(result.report?.render).toBe('diff');
    expect(result.report?.output).toContain('No text differences');
    expect(result.outputs[0]?.filename).toBe('pdf-diff.txt');
  });

  it('counts one removed and one added line for a changed line', async () => {
    const result = await tool.run({
      files: [
        await makeTextPdf(['alpha', 'beta', 'gamma'], 'a.pdf'),
        await makeTextPdf(['alpha', 'BETA', 'gamma'], 'b.pdf'),
      ],
      options: {},
    });
    expect(result.stats).toMatchObject({ pages: 1, changedPages: 1, added: 1, removed: 1 });
    expect(result.report?.output).toContain('Page 1: 1 line added, 1 line removed');
    expect(result.report?.output).toContain('-beta');
    expect(result.report?.output).toContain('+BETA');
  });

  it('rejects a PDF with no text layer', async () => {
    await expect(
      tool.run({ files: [await makeTextPdf(['alpha']), await makePdf()], options: {} }),
    ).rejects.toThrow(/no text layer/i);
  });
});
