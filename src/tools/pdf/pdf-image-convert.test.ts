import { describe, it, expect } from 'vitest';
import {
  convertImagesToPdf,
  getDpiScale,
  resolveMargin,
} from './pdf-image-convert.core';
import tool from './pdf-image-convert.tool';
import { meta } from './pdf-image-convert.meta';
import { PDFDocument } from 'pdf-lib';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Minimal 1x1 transparent PNG bytes
const MINIMAL_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

describe('pdf-image-convert', () => {
  it('has valid metadata and primary: true', () => {
    expect(meta.id).toBe('pdf-image-convert');
    expect(meta.primary).toBe(true);
    expect(meta.category).toBe('pdf');
  });

  describe('core functions', () => {
    it('calculates DPI scales accurately', () => {
      expect(getDpiScale(72)).toBe(1.0);
      expect(getDpiScale(150)).toBeCloseTo(2.083, 2);
      expect(getDpiScale(300)).toBeCloseTo(4.167, 2);
    });

    it('resolves margins correctly', () => {
      expect(resolveMargin('none')).toBe(0);
      expect(resolveMargin('small')).toBe(20);
      expect(resolveMargin('large')).toBe(40);
      expect(resolveMargin(35)).toBe(35);
    });

    it('converts images to PDF with A4 page size', async () => {
      const items = [
        { name: 'img1.png', bytes: MINIMAL_PNG, type: 'image/png' },
        { name: 'img2.png', bytes: MINIMAL_PNG, type: 'image/png' },
      ];
      const doc = await convertImagesToPdf(items, { pageSize: 'a4', margin: 'none' });
      expect(doc.getPageCount()).toBe(2);

      const page1 = doc.getPage(0);
      const { width, height } = page1.getSize();
      expect(Math.round(width)).toBe(595);
      expect(Math.round(height)).toBe(842);
    });

    it('converts images to PDF with fit-to-image dimensions', async () => {
      const items = [{ name: 'img1.png', bytes: MINIMAL_PNG, type: 'image/png' }];
      const doc = await convertImagesToPdf(items, { pageSize: 'fit', margin: 'none' });
      expect(doc.getPageCount()).toBe(1);
      const { width, height } = doc.getPage(0).getSize();
      expect(width).toBe(1);
      expect(height).toBe(1);
    });

    it('arranges multiple images onto single sheet with fit-many layout', async () => {
      const items = [
        { name: 'img1.png', bytes: MINIMAL_PNG, type: 'image/png' },
        { name: 'img2.png', bytes: MINIMAL_PNG, type: 'image/png' },
        { name: 'img3.png', bytes: MINIMAL_PNG, type: 'image/png' },
      ];
      const doc = await convertImagesToPdf(items, { layout: 'fit-many' });
      // 3 images fit onto 1 A4 page (4 slots max)
      expect(doc.getPageCount()).toBe(1);
    });
  });

  describe('tool runner', () => {
    it('converts image files to PDF output via tool.run()', async () => {
      const file1 = new File([MINIMAL_PNG], 'photo1.png', { type: 'image/png' });
      const file2 = new File([MINIMAL_PNG], 'photo2.png', { type: 'image/png' });

      const result = await tool.run({
        files: [file1, file2],
        options: { direction: 'images-to-pdf', outputName: 'my-gallery.pdf' },
      });

      expect(result.outputs.length).toBe(1);
      expect(result.outputs[0]!.filename).toBe('my-gallery.pdf');

      const loaded = await PDFDocument.load(new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()));
      expect(loaded.getPageCount()).toBe(2);
    });
  });

  describe('landing pages', () => {
    it('provides all 6 landing pages required by TODOS.md', () => {
      const landingPages = [
        'jpg-to-pdf.astro',
        'image-to-pdf.astro',
        'png-to-pdf.astro',
        'heic-to-pdf.astro',
        'pdf-to-jpg.astro',
        'pdf-to-png.astro',
      ];

      for (const page of landingPages) {
        const pagePath = resolve(process.cwd(), 'src/pages', page);
        expect(existsSync(pagePath), `Landing page ${page} must exist in src/pages`).toBe(true);
        const content = readFileSync(pagePath, 'utf8');
        expect(content).toContain('PdfLandingPage');
      }
    });
  });
});
