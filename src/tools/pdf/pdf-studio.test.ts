import { describe, it, expect } from 'vitest';
import tool from './pdf-studio.tool';
import { meta } from './pdf-studio.meta';
import { PDFDocument } from 'pdf-lib';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

async function createPdfBlob(pages = 3): Promise<Blob> {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([400, 600]);
    page.drawText(`Sample Page ${i}`);
  }
  const bytes = await doc.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

describe('pdf-studio tool', () => {
  it('has valid metadata and primary: true', () => {
    expect(meta.id).toBe('pdf-studio');
    expect(meta.primary).toBe(true);
    expect(meta.category).toBe('pdf');
    expect(meta.options?.length).toBeGreaterThanOrEqual(5);
  });

  it('runs merge mode across multiple PDF files', async () => {
    const blob1 = await createPdfBlob(2);
    const blob2 = await createPdfBlob(3);
    const file1 = new File([blob1], 'doc1.pdf', { type: 'application/pdf' });
    const file2 = new File([blob2], 'doc2.pdf', { type: 'application/pdf' });

    const result = await tool.run({
      files: [file1, file2],
      options: { mode: 'merge', outputName: 'test-merged.pdf' },
    });

    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]!.filename).toBe('test-merged.pdf');
    expect(result.stats?.mode).toBe('merge');
    expect(result.stats?.inputFiles).toBe(2);

    const mergedDoc = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    expect(mergedDoc.getPageCount()).toBe(5);
  });

  it('runs split mode by page range', async () => {
    const blob = await createPdfBlob(6);
    const file = new File([blob], 'source.pdf', { type: 'application/pdf' });

    const result = await tool.run({
      files: [file],
      options: { mode: 'split', range: '2-4', outputName: 'extracted.pdf' },
    });

    expect(result.outputs.length).toBe(1);
    const splitDoc = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    expect(splitDoc.getPageCount()).toBe(3);
  });

  it('runs crop mode with margins', async () => {
    const blob = await createPdfBlob(2);
    const file = new File([blob], 'crop.pdf', { type: 'application/pdf' });

    const result = await tool.run({
      files: [file],
      options: { mode: 'crop', cropMargin: 30 },
    });

    expect(result.outputs.length).toBe(1);
    const croppedDoc = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    const box = croppedDoc.getPage(0).getCropBox();
    expect(box.x).toBe(30);
    expect(box.y).toBe(30);
  });

  it('runs n-up mode (2 pages per sheet)', async () => {
    const blob = await createPdfBlob(4);
    const file = new File([blob], 'nup.pdf', { type: 'application/pdf' });

    const result = await tool.run({
      files: [file],
      options: { mode: 'nup', nUpLayout: 2 },
    });

    expect(result.outputs.length).toBe(1);
    const nupDoc = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    expect(nupDoc.getPageCount()).toBe(2);
  });

  it('runs booklet mode with saddle-stitch imposition', async () => {
    const blob = await createPdfBlob(4);
    const file = new File([blob], 'booklet.pdf', { type: 'application/pdf' });

    const result = await tool.run({
      files: [file],
      options: { mode: 'booklet' },
    });

    expect(result.outputs.length).toBe(1);
    const bookletDoc = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    expect(bookletDoc.getPageCount()).toBe(2);
  });

  it('provides all 9 landing pages required by TODOS.md', () => {
    const landingPages = [
      'merge-pdf.astro',
      'split-pdf.astro',
      'organize-pdf.astro',
      'rotate-pdf.astro',
      'remove-pdf-pages.astro',
      'extract-pdf-pages.astro',
      'crop-pdf.astro',
      'n-up-pdf.astro',
      'pdf-booklet.astro',
    ];

    for (const page of landingPages) {
      const pagePath = resolve(process.cwd(), 'src/pages', page);
      expect(existsSync(pagePath), `Landing page ${page} must exist in src/pages`).toBe(true);
      const content = readFileSync(pagePath, 'utf8');
      expect(content).toContain('PdfLandingPage');
    }

    const templatePath = resolve(process.cwd(), 'src/components/primary/PdfLandingPage.astro');
    expect(existsSync(templatePath)).toBe(true);
    const templateContent = readFileSync(templatePath, 'utf8');
    expect(templateContent).toContain('Your files never leave this device');
  });
});
