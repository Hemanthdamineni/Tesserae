import { describe, it, expect } from 'vitest';
import tool from './pdf-studio.tool';
import { meta } from './pdf-studio.meta';
import { readBookmarks, writeBookmarks } from './pdf-studio.core';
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

    const mergedDoc = await PDFDocument.load(
      new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
    );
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
    const splitDoc = await PDFDocument.load(
      new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
    );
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
    const croppedDoc = await PDFDocument.load(
      new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
    );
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
    const nupDoc = await PDFDocument.load(
      new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
    );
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
    const bookletDoc = await PDFDocument.load(
      new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
    );
    expect(bookletDoc.getPageCount()).toBe(2);
  });

  it('writes the edited bookmark outline in organize mode', async () => {
    const file = new File([await createPdfBlob(3)], 'outline.pdf', { type: 'application/pdf' });
    const outline = JSON.stringify([
      { title: 'Start', page: 2, children: [{ title: 'Detail', page: 3 }] },
      { title: 'End', page: 1 },
    ]);

    const result = await tool.run({
      files: [file],
      options: { mode: 'organize', bookmarks: outline },
    });

    expect(result.outputs.length).toBe(1);
    const out = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    expect(readBookmarks(out)).toEqual([
      { title: 'Start', page: 2, children: [{ title: 'Detail', page: 3, children: [] }] },
      { title: 'End', page: 1, children: [] },
    ]);
  });

  it('keeps the source outline and follows the page plan in organize mode', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3; i++) doc.addPage([400, 600]);
    writeBookmarks(doc, [{ title: 'Second page', page: 2, children: [] }]);
    const bytes = new Uint8Array(await doc.save());
    const file = new File([new Blob([bytes], { type: 'application/pdf' })], 'kept.pdf', {
      type: 'application/pdf',
    });
    const plan = JSON.stringify([
      { source: 3, rotate: 0 },
      { source: 2, rotate: 0 },
      { source: 1, rotate: 0 },
    ]);

    const result = await tool.run({ files: [file], options: { mode: 'organize', plan } });

    const out = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
    expect(readBookmarks(out)).toEqual([{ title: 'Second page', page: 2, children: [] }]);
  });

  it('builds a merged outline with one section per file', async () => {
    const first = new File([await createPdfBlob(2)], 'one.pdf', { type: 'application/pdf' });
    const second = new File([await createPdfBlob(2)], 'two.pdf', { type: 'application/pdf' });

    const result = await tool.run({
      files: [first, second],
      options: { mode: 'merge', outputName: 'joined.pdf' },
    });

    const merged = await PDFDocument.load(
      new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
    );
    expect(readBookmarks(merged)).toEqual([
      { title: 'one', page: 1, children: [] },
      { title: 'two', page: 3, children: [] },
    ]);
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
      expect(content).toContain('LandingPage');
    }

    const templatePath = resolve(process.cwd(), 'src/components/primary/LandingPage.astro');
    expect(existsSync(templatePath)).toBe(true);
    const templateContent = readFileSync(templatePath, 'utf8');
    expect(templateContent).toContain('Your files never leave this device');
  });
});
