import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { convertImagesToPdf, getDpiScale, resolveMargin } from './pdf-image-convert.core';
import tool, { selectedPages } from './pdf-image-convert.tool';
import { meta } from './pdf-image-convert.meta';
import { decodeHeic } from '@/tools/image/heic-codec';
import { installImageMock, type MockHandle } from '@/tools/image/image-mock';
import { PDFDocument } from 'pdf-lib';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { HEIC_PNG } = vi.hoisted(() => {
  // Minimal 1x1 transparent PNG, valid for pdf-lib's embedPng.
  const png = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
    0x42, 0x60, 0x82,
  ]);
  return { HEIC_PNG: png };
});

// The fake canvas sends raw RGBA; pdf-lib needs a real PNG, so the encoder is
// replaced with one that returns valid PNG bytes.
vi.mock('@/lib/image', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/image')>();
  return {
    ...actual,
    encodeCanvas: vi.fn(async () => new Blob([HEIC_PNG], { type: 'image/png' })),
  };
});

// The libheif WASM binary cannot run under jsdom; only the decoder call is
// replaced. Detection, the canvas encode and the PDF assembly stay real.
vi.mock('@/tools/image/heic-codec', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/tools/image/heic-codec')>();
  return { ...actual, decodeHeic: vi.fn() };
});

const decodeMock = vi.mocked(decodeHeic);

let imageMock: MockHandle | undefined;
beforeEach(() => {
  imageMock = installImageMock({ pixelOutput: true });
  decodeMock.mockReset();
});
afterEach(() => {
  imageMock?.restore();
  imageMock = undefined;
});

/** Minimal ISO-BMFF `ftyp` box that declares the HEIC brand. */
function heicBytes(): Uint8Array<ArrayBuffer> {
  const brands = ['heic', 'mif1'];
  const size = 8 + 4 + 4 + brands.length * 4;
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, size);
  bytes.set([0x66, 0x74, 0x79, 0x70], 4); // "ftyp"
  bytes.set([0x68, 0x65, 0x69, 0x63], 8); // major brand "heic"
  view.setUint32(12, 0); // minor version
  brands.forEach((brand, index) => {
    bytes.set(
      [...brand].map((char) => char.charCodeAt(0)),
      16 + index * 4,
    );
  });
  return bytes;
}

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

      const loaded = await PDFDocument.load(
        new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
      );
      expect(loaded.getPageCount()).toBe(2);
    });
  });

  describe('HEIC and TIFF input', () => {
    it('decodes a HEIC file and embeds it as a PDF page', async () => {
      decodeMock.mockResolvedValue({
        width: 2,
        height: 2,
        // Four opaque white RGBA pixels.
        data: new Uint8ClampedArray(16).fill(255),
      });

      const file = new File([heicBytes()], 'camera-export.heic', { type: 'image/heic' });
      const result = await tool.run({
        files: [file],
        options: { direction: 'images-to-pdf', outputName: 'from-heic.pdf' },
      });

      expect(decodeMock).toHaveBeenCalledTimes(1);
      expect(result.outputs).toHaveLength(1);
      const loaded = await PDFDocument.load(
        new Uint8Array(await result.outputs[0]!.blob.arrayBuffer()),
      );
      expect(loaded.getPageCount()).toBe(1);
    });

    it('rejects TIFF with an honest explanation instead of mis-converting it', async () => {
      const tiff = new File([new Uint8Array([0x49, 0x49, 0x2a, 0x00])], 'scan.tiff', {
        type: 'image/tiff',
      });

      await expect(
        tool.run({ files: [tiff], options: { direction: 'images-to-pdf' } }),
      ).rejects.toThrow(/TIFF image, which this converter cannot decode yet/);
      expect(decodeMock).not.toHaveBeenCalled();
    });
  });

  describe('page selection', () => {
    it('reads a range string', () => {
      expect(selectedPages('all', 3)).toEqual([1, 2, 3]);
      expect(selectedPages('2, 1-3', 3)).toEqual([1, 2, 3]);
    });

    it('reads the organiser plan in planned order and skips blanks', () => {
      const plan = JSON.stringify([
        { rotate: 0, blank: false, source: 3 },
        { rotate: 0, blank: true, size: 'a4' },
        { rotate: 0, blank: false, source: 1 },
      ]);
      expect(selectedPages(plan, 3)).toEqual([3, 1]);
    });

    it('ignores out-of-range plan sources', () => {
      expect(selectedPages(JSON.stringify([{ rotate: 0, blank: false, source: 9 }]), 3)).toEqual(
        [],
      );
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
        expect(content).toContain('LandingPage');
      }
    });
  });
});
