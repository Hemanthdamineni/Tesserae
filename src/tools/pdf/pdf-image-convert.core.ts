/**
 * Pure core for PDF & Image Converter (pdf-image-convert).
 *
 * Implements:
 * 1. Images → PDF:
 *    - Embeds JPG and PNG directly via pdf-lib.
 *    - Normalizes raw raster images into standard pages.
 *    - Supports Page Sizes: 'fit', 'a4', 'letter', 'a3', 'legal'.
 *    - Supports Margins: 'none' (0), 'small' (20), 'large' (40).
 *    - Supports Orientation: 'auto', 'portrait', 'landscape'.
 *    - Supports Layout: 'one-per-page' vs 'fit-many' (2x2 grid).
 *
 * 2. PDF → Images options & math:
 *    - Target formats: 'jpeg', 'png', 'webp'.
 *    - DPI scaling: 72 DPI (1x), 150 DPI (~2.08x), 300 DPI (~4.16x).
 *    - Page range filtering.
 */
import { PDFDocument } from 'pdf-lib';
import { ToolError } from '@/lib/types';
import { parseRange } from './pdf-studio.core';

export interface ImageInputItem {
  name: string;
  bytes: Uint8Array;
  type?: string;
  width?: number;
  height?: number;
}

export interface ImagesToPdfOptions {
  pageSize?: 'fit' | 'a4' | 'letter' | 'a3' | 'legal';
  margin?: 'none' | 'small' | 'large' | number;
  orientation?: 'auto' | 'portrait' | 'landscape';
  layout?: 'one-per-page' | 'fit-many';
}

export interface PdfToImagesOptions {
  format?: 'jpeg' | 'png' | 'webp';
  dpi?: 72 | 150 | 300;
  pages?: string;
  quality?: number; // 1-100
}

export const PAPER_DIMENSIONS: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  a3: [841.89, 1190.55],
  legal: [612, 1008],
};

export function getDpiScale(dpi: number = 150): number {
  if (dpi <= 72) return 1.0;
  if (dpi <= 150) return 150 / 72; // ~2.083x
  return 300 / 72; // ~4.167x
}

/**
 * Determine margin in PDF points.
 */
export function resolveMargin(marginOption?: 'none' | 'small' | 'large' | number): number {
  if (typeof marginOption === 'number') return Math.max(0, marginOption);
  switch (marginOption) {
    case 'none':
      return 0;
    case 'large':
      return 40;
    case 'small':
    default:
      return 20;
  }
}

/**
 * Build a PDF document from an array of image buffers.
 */
export async function convertImagesToPdf(
  images: ImageInputItem[],
  options: ImagesToPdfOptions = {},
): Promise<PDFDocument> {
  if (images.length === 0) {
    throw new ToolError('No images provided for PDF conversion.');
  }

  const doc = await PDFDocument.create();
  const pageSize = options.pageSize || 'a4';
  const marginPt = resolveMargin(options.margin);
  const layout = options.layout || 'one-per-page';

  if (layout === 'one-per-page') {
    for (let i = 0; i < images.length; i++) {
      const item = images[i]!;
      let embeddedImage;

      try {
        if (item.type === 'image/jpeg' || /\.jpe?g$/i.test(item.name)) {
          embeddedImage = await doc.embedJpg(item.bytes);
        } else {
          // Default to PNG embedding
          embeddedImage = await doc.embedPng(item.bytes);
        }
      } catch {
        throw new ToolError(
          `Could not embed image "${item.name}". Ensure it is a valid JPEG or PNG file.`,
          'Convert the image to PNG or JPEG format first.',
        );
      }

      const imgW = embeddedImage.width;
      const imgH = embeddedImage.height;

      let sheetW: number;
      let sheetH: number;

      if (pageSize === 'fit') {
        sheetW = imgW + marginPt * 2;
        sheetH = imgH + marginPt * 2;
      } else {
        const standard = PAPER_DIMENSIONS[pageSize] || PAPER_DIMENSIONS.a4!;
        let [w, h] = standard;

        const orientation = options.orientation || 'auto';
        if (orientation === 'landscape' || (orientation === 'auto' && imgW > imgH)) {
          sheetW = Math.max(w, h);
          sheetH = Math.min(w, h);
        } else {
          sheetW = Math.min(w, h);
          sheetH = Math.max(w, h);
        }
      }

      const page = doc.addPage([sheetW, sheetH]);
      const availW = Math.max(10, sheetW - marginPt * 2);
      const availH = Math.max(10, sheetH - marginPt * 2);

      const scale = Math.min(availW / imgW, availH / imgH, pageSize === 'fit' ? 1 : Infinity);
      const drawW = imgW * scale;
      const drawH = imgH * scale;

      const drawX = marginPt + (availW - drawW) / 2;
      const drawY = marginPt + (availH - drawH) / 2;

      page.drawImage(embeddedImage, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });
    }
  } else {
    // 'fit-many' layout: 2x2 grid (up to 4 images per sheet)
    const standard = PAPER_DIMENSIONS[pageSize === 'fit' ? 'a4' : pageSize] || PAPER_DIMENSIONS.a4!;
    const [sheetW, sheetH] = standard;
    const cellW = (sheetW - marginPt * 3) / 2;
    const cellH = (sheetH - marginPt * 3) / 2;

    for (let i = 0; i < images.length; i += 4) {
      const page = doc.addPage([sheetW, sheetH]);
      const chunk = images.slice(i, i + 4);

      const slots = [
        { x: marginPt, y: sheetH - marginPt - cellH }, // Top-left
        { x: marginPt * 2 + cellW, y: sheetH - marginPt - cellH }, // Top-right
        { x: marginPt, y: marginPt }, // Bottom-left
        { x: marginPt * 2 + cellW, y: marginPt }, // Bottom-right
      ];

      for (let s = 0; s < chunk.length; s++) {
        const item = chunk[s]!;
        const slot = slots[s]!;
        let embedded;
        try {
          if (item.type === 'image/jpeg' || /\.jpe?g$/i.test(item.name)) {
            embedded = await doc.embedJpg(item.bytes);
          } else {
            embedded = await doc.embedPng(item.bytes);
          }
        } catch {
          continue;
        }

        const scale = Math.min(cellW / embedded.width, cellH / embedded.height);
        const w = embedded.width * scale;
        const h = embedded.height * scale;

        page.drawImage(embedded, {
          x: slot.x + (cellW - w) / 2,
          y: slot.y + (cellH - h) / 2,
          width: w,
          height: h,
        });
      }
    }
  }

  return doc;
}

export { parseRange };
