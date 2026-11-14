import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  parseRange,
  mergePdfDocuments,
  splitByRange,
  splitEveryNPages,
  applyStudioPagePlan,
  cropPdfPages,
  resizePdfPages,
  nUpPdfPages,
  bookletPdfPages,
  halvePdfPages,
} from './pdf-studio.core';

async function createTestDoc(pageCount: number, width = 600, height = 800): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([width, height]);
    page.drawText(`Page ${i}`, { x: 50, y: height - 100 });
  }
  return doc;
}

describe('pdf-studio.core', () => {
  describe('parseRange', () => {
    it('parses ranges and individual pages', () => {
      expect(parseRange('1, 3, 5-7', 10)).toEqual([1, 3, 5, 6, 7]);
      expect(parseRange('all', 5)).toEqual([1, 2, 3, 4, 5]);
      expect(parseRange('even', 6)).toEqual([2, 4, 6]);
      expect(parseRange('odd', 6)).toEqual([1, 3, 5]);
      expect(parseRange('3-', 5)).toEqual([3, 4, 5]);
      expect(parseRange('-3', 5)).toEqual([1, 2, 3]);
    });

    it('ignores out of bound pages gracefully', () => {
      expect(parseRange('0, 2, 99', 5)).toEqual([2]);
    });
  });

  describe('mergePdfDocuments', () => {
    it('merges multiple PDF documents together', async () => {
      const doc1 = await createTestDoc(3);
      const doc2 = await createTestDoc(2);
      const merged = await mergePdfDocuments([doc1, doc2]);
      expect(merged.getPageCount()).toBe(5);
    });

    it('merges 3 PDFs with 300+ pages in < 5 seconds', async () => {
      const doc1 = await createTestDoc(150);
      const doc2 = await createTestDoc(100);
      const doc3 = await createTestDoc(70);

      const start = Date.now();
      const merged = await mergePdfDocuments([doc1, doc2, doc3]);
      const duration = Date.now() - start;

      expect(merged.getPageCount()).toBe(320);
      expect(duration).toBeLessThan(5000); // Benchmark: < 5s, way under 30s threshold
    });
  });

  describe('splitByRange and splitEveryNPages', () => {
    it('extracts specific pages by range string', async () => {
      const doc = await createTestDoc(10);
      const split = await splitByRange(doc, '2, 4-6');
      expect(split.getPageCount()).toBe(4);
    });

    it('splits every N pages into multiple documents', async () => {
      const doc = await createTestDoc(7);
      const chunks = await splitEveryNPages(doc, 3);
      expect(chunks.length).toBe(3);
      expect(chunks[0]!.getPageCount()).toBe(3);
      expect(chunks[1]!.getPageCount()).toBe(3);
      expect(chunks[2]!.getPageCount()).toBe(1);
    });
  });

  describe('applyStudioPagePlan', () => {
    it('reorders, rotates and inserts blank pages', async () => {
      const doc = await createTestDoc(3);
      const plan = [
        { source: 3, rotate: 90 },
        { blank: true },
        { source: 1, rotate: 0 },
      ];
      const result = await applyStudioPagePlan([doc], plan);
      expect(result.getPageCount()).toBe(3);
      expect(result.getPage(0).getRotation().angle).toBe(90);
      expect(result.getPage(1).getRotation().angle).toBe(0);
    });
  });

  describe('cropPdfPages and resizePdfPages', () => {
    it('crops pages with margin', async () => {
      const doc = await createTestDoc(2, 600, 800);
      const cropped = await cropPdfPages(doc, { margin: 50 });
      expect(cropped.getPageCount()).toBe(2);
      const box = cropped.getPage(0).getCropBox();
      expect(box.x).toBe(50);
      expect(box.y).toBe(50);
      expect(box.width).toBe(500);
      expect(box.height).toBe(700);
    });

    it('resizes pages to A4', async () => {
      const doc = await createTestDoc(2, 400, 400);
      const resized = await resizePdfPages(doc, 'a4');
      expect(resized.getPageCount()).toBe(2);
      const { width, height } = resized.getPage(0).getSize();
      expect(Math.round(width)).toBe(595);
      expect(Math.round(height)).toBe(842);
    });
  });

  describe('nUpPdfPages, bookletPdfPages and halvePdfPages', () => {
    it('creates 2-up sheets from pages', async () => {
      const doc = await createTestDoc(4);
      const nup = await nUpPdfPages(doc, 2);
      expect(nup.getPageCount()).toBe(2);
    });

    it('creates 4-up sheets from pages', async () => {
      const doc = await createTestDoc(8);
      const nup = await nUpPdfPages(doc, 4);
      expect(nup.getPageCount()).toBe(2);
    });

    it('creates saddle-stitch booklet sheets', async () => {
      const doc = await createTestDoc(4);
      const booklet = await bookletPdfPages(doc);
      // 4 pages fit onto 2 sheets (front and back of 1 folded sheet)
      expect(booklet.getPageCount()).toBe(2);
    });

    it('halves landscape pages into 2 portrait pages', async () => {
      const doc = await createTestDoc(2, 800, 400);
      const halved = await halvePdfPages(doc);
      expect(halved.getPageCount()).toBe(4);
      expect(halved.getPage(0).getCropBox().width).toBe(400);
    });
  });
});
