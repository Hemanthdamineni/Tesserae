/**
 * Pure, unit-testable core for `pdf-studio`.
 *
 * Implements all page manipulation and extraction capabilities:
 * - Multi-document page reordering, rotation, deletion, blank page insertion
 * - Split by range (single, ranges, even/odd, reverse)
 * - Split every N pages
 * - Multi-PDF merging
 * - Page cropping (margin or box)
 * - Page resizing (A4, Letter, A3, Legal, custom with scaling/centering)
 * - Pages-per-sheet (2-up and 4-up)
 * - Booklet imposition (saddle-stitch folding order)
 * - Halve pages (split 2-page landscape spreads into individual pages)
 * - Embedded image extraction (detect image XObjects in PDF streams)
 */
import {
  PDFDocument,
  degrees,
  PDFName,
  PDFDict,
  PDFRawStream,
  decodePDFRawStream,
  type PDFPage,
  type PDFEmbeddedPage,
} from 'pdf-lib';
import { ToolError } from '@/lib/types';

export interface StudioPageEntry {
  /** 1-based source page number. Omitted for blank pages. */
  source?: number;
  /** 0-based source file index when merging multiple documents. Defaults to 0. */
  fileIndex?: number;
  /** Clockwise rotation (0, 90, 180, 270). */
  rotate?: number;
  /** True if blank page. */
  blank?: boolean;
  /** Optional custom width in points. */
  width?: number;
  /** Optional custom height in points. */
  height?: number;
}

export const STANDARD_PAGE_SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  'a4-landscape': [841.89, 595.28],
  letter: [612, 792],
  'letter-landscape': [792, 612],
  a3: [841.89, 1190.55],
  legal: [612, 1008],
};

/**
 * Parse a human-entered page range string into 1-based page indices.
 * Supports:
 * - "1, 3, 5-8"
 * - "5-" (5 to end)
 * - "-4" (1 to 4)
 * - "even" / "odd"
 * - "all"
 */
export function parseRange(rangeStr: string, totalPages: number): number[] {
  if (totalPages <= 0) return [];
  const str = (rangeStr || 'all').trim().toLowerCase();
  if (str === 'all' || str === '*') {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (str === 'even') {
    const pages: number[] = [];
    for (let i = 2; i <= totalPages; i += 2) pages.push(i);
    return pages;
  }
  if (str === 'odd') {
    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i += 2) pages.push(i);
    return pages;
  }

  const selected = new Set<number>();
  const parts = str.split(/[,;\s]+/).filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      let start = startStr ? parseInt(startStr, 10) : 1;
      let end = endStr ? parseInt(endStr, 10) : totalPages;
      if (isNaN(start)) start = 1;
      if (isNaN(end)) end = totalPages;
      if (start < 1) start = 1;
      if (end > totalPages) end = totalPages;
      for (let i = start; i <= end; i++) {
        selected.add(i);
      }
    } else {
      const p = parseInt(part, 10);
      if (!isNaN(p) && p >= 1 && p <= totalPages) {
        selected.add(p);
      }
    }
  }

  return Array.from(selected).sort((a, b) => a - b);
}

/**
 * Merge multiple PDF documents into a single document.
 */
export async function mergePdfDocuments(
  docs: PDFDocument[],
  onProgress?: (ratio: number) => void,
): Promise<PDFDocument> {
  if (docs.length === 0) {
    throw new ToolError('No documents provided to merge.');
  }
  const merged = await PDFDocument.create();
  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i]!;
    const indices = doc.getPageIndices();
    const copiedPages = await merged.copyPages(doc, indices);
    for (const page of copiedPages) {
      merged.addPage(page);
    }
    onProgress?.((i + 1) / docs.length);
  }
  return merged;
}

/**
 * Split a PDF by range into a single new PDF document.
 */
export async function splitByRange(
  doc: PDFDocument,
  rangeStr: string,
): Promise<PDFDocument> {
  const total = doc.getPageCount();
  const pagesToKeep = parseRange(rangeStr, total);
  if (pagesToKeep.length === 0) {
    throw new ToolError('No matching pages found for the specified range.', 'Verify page numbers.');
  }

  const result = await PDFDocument.create();
  // 0-based page indices
  const copied = await result.copyPages(doc, pagesToKeep.map((p) => p - 1));
  for (const page of copied) {
    result.addPage(page);
  }
  return result;
}

/**
 * Split a PDF every N pages into separate PDF documents.
 */
export async function splitEveryNPages(
  doc: PDFDocument,
  n: number,
): Promise<PDFDocument[]> {
  const step = Math.max(1, Math.floor(n));
  const total = doc.getPageCount();
  const results: PDFDocument[] = [];

  for (let start = 0; start < total; start += step) {
    const end = Math.min(start + step, total);
    const chunkIndices = Array.from({ length: end - start }, (_, i) => start + i);
    const chunkDoc = await PDFDocument.create();
    const copied = await chunkDoc.copyPages(doc, chunkIndices);
    for (const page of copied) {
      chunkDoc.addPage(page);
    }
    results.push(chunkDoc);
  }

  return results;
}

/**
 * Reorder, rotate, delete, or insert blank pages.
 */
export async function applyStudioPagePlan(
  docs: PDFDocument[],
  plan: StudioPageEntry[],
): Promise<PDFDocument> {
  if (plan.length === 0) {
    throw new ToolError('Page plan cannot be empty.');
  }
  const result = await PDFDocument.create();

  for (let i = 0; i < plan.length; i++) {
    const entry = plan[i]!;
    if (entry.blank) {
      const width = entry.width || STANDARD_PAGE_SIZES.a4![0]!;
      const height = entry.height || STANDARD_PAGE_SIZES.a4![1]!;
      const page = result.addPage([width, height]);
      if (entry.rotate) {
        page.setRotation(degrees(entry.rotate));
      }
    } else {
      const fileIndex = entry.fileIndex ?? 0;
      const sourceDoc = docs[fileIndex];
      if (!sourceDoc) {
        throw new ToolError(`Referenced file index ${fileIndex} does not exist.`);
      }
      const pageIndex = (entry.source ?? 1) - 1;
      if (pageIndex < 0 || pageIndex >= sourceDoc.getPageCount()) {
        throw new ToolError(`Page ${entry.source} is out of bounds for document ${fileIndex + 1}.`);
      }
      const [copied] = await result.copyPages(sourceDoc, [pageIndex]);
      if (!copied) continue;
      if (entry.rotate) {
        const currentRot = copied.getRotation().angle;
        copied.setRotation(degrees((currentRot + entry.rotate) % 360));
      }
      result.addPage(copied);
    }
  }

  return result;
}

/**
 * Crop PDF pages by margins or custom crop bounds.
 */
export async function cropPdfPages(
  doc: PDFDocument,
  options: {
    margin?: number; // uniform margin in pt
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  },
): Promise<PDFDocument> {
  const { margin = 0, top, right, bottom, left } = options;
  const mTop = top ?? margin;
  const mRight = right ?? margin;
  const mBottom = bottom ?? margin;
  const mLeft = left ?? margin;

  const out = await PDFDocument.create();
  const pages = await out.copyPages(doc, doc.getPageIndices());

  for (const page of pages) {
    const { width, height } = page.getSize();
    const newX = Math.max(0, mLeft);
    const newY = Math.max(0, mBottom);
    const newWidth = Math.max(10, width - mLeft - mRight);
    const newHeight = Math.max(10, height - mTop - mBottom);

    page.setCropBox(newX, newY, newWidth, newHeight);
    out.addPage(page);
  }

  return out;
}

/**
 * Resize all pages in a document to a target size (e.g. A4, Letter).
 */
export async function resizePdfPages(
  doc: PDFDocument,
  targetSize: [number, number] | string,
  fit: 'fit' | 'stretch' | 'center' = 'fit',
): Promise<PDFDocument> {
  const size: [number, number] =
    typeof targetSize === 'string'
      ? STANDARD_PAGE_SIZES[targetSize.toLowerCase()] || STANDARD_PAGE_SIZES.a4!
      : targetSize;

  const [targetW, targetH] = size;
  const out = await PDFDocument.create();
  const originalPages = doc.getPages();

  // Ensure every source page has content stream so embedding succeeds
  for (const p of originalPages) {
    p.drawLine({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 0 },
      opacity: 0,
    });
  }

  const embeddedPages = await out.embedPages(originalPages);

  for (let i = 0; i < embeddedPages.length; i++) {
    const embedded = embeddedPages[i]!;
    const newPage = out.addPage([targetW, targetH]);

    const origW = embedded.width;
    const origH = embedded.height;

    let drawW = targetW;
    let drawH = targetH;
    let drawX = 0;
    let drawY = 0;

    if (fit === 'fit') {
      const scale = Math.min(targetW / origW, targetH / origH);
      drawW = origW * scale;
      drawH = origH * scale;
      drawX = (targetW - drawW) / 2;
      drawY = (targetH - drawH) / 2;
    } else if (fit === 'center') {
      drawW = origW;
      drawH = origH;
      drawX = (targetW - drawW) / 2;
      drawY = (targetH - drawH) / 2;
    }

    newPage.drawPage(embedded, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });
  }

  return out;
}

/**
 * 2-up or 4-up page layout imposition.
 */
export async function nUpPdfPages(
  doc: PDFDocument,
  layout: 2 | 4,
): Promise<PDFDocument> {
  const pages = doc.getPages();
  for (const p of pages) {
    p.drawLine({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, opacity: 0 });
  }

  const out = await PDFDocument.create();
  const embedded = await out.embedPages(pages);

  if (layout === 2) {
    // 2 pages per sheet (A4 Landscape)
    const [sheetW, sheetH] = STANDARD_PAGE_SIZES['a4-landscape']!;
    const halfW = sheetW / 2;

    for (let i = 0; i < embedded.length; i += 2) {
      const sheet = out.addPage([sheetW, sheetH]);
      const leftPage = embedded[i]!;
      const rightPage = embedded[i + 1];

      // Draw left
      const scaleL = Math.min((halfW - 20) / leftPage.width, (sheetH - 20) / leftPage.height);
      const wL = leftPage.width * scaleL;
      const hL = leftPage.height * scaleL;
      sheet.drawPage(leftPage, {
        x: (halfW - wL) / 2,
        y: (sheetH - hL) / 2,
        width: wL,
        height: hL,
      });

      // Draw right if exists
      if (rightPage) {
        const scaleR = Math.min((halfW - 20) / rightPage.width, (sheetH - 20) / rightPage.height);
        const wR = rightPage.width * scaleR;
        const hR = rightPage.height * scaleR;
        sheet.drawPage(rightPage, {
          x: halfW + (halfW - wR) / 2,
          y: (sheetH - hR) / 2,
          width: wR,
          height: hR,
        });
      }
    }
  } else {
    // 4 pages per sheet (A4 Portrait)
    const [sheetW, sheetH] = STANDARD_PAGE_SIZES.a4!;
    const halfW = sheetW / 2;
    const halfH = sheetH / 2;

    for (let i = 0; i < embedded.length; i += 4) {
      const sheet = out.addPage([sheetW, sheetH]);
      const slots = [
        { page: embedded[i], x: 0, y: halfH }, // Top-left
        { page: embedded[i + 1], x: halfW, y: halfH }, // Top-right
        { page: embedded[i + 2], x: 0, y: 0 }, // Bottom-left
        { page: embedded[i + 3], x: halfW, y: 0 }, // Bottom-right
      ];

      for (const slot of slots) {
        if (!slot.page) continue;
        const scale = Math.min((halfW - 16) / slot.page.width, (halfH - 16) / slot.page.height);
        const w = slot.page.width * scale;
        const h = slot.page.height * scale;
        sheet.drawPage(slot.page, {
          x: slot.x + (halfW - w) / 2,
          y: slot.y + (halfH - h) / 2,
          width: w,
          height: h,
        });
      }
    }
  }

  return out;
}

/**
 * Impose pages into a foldable saddle-stitch booklet order.
 * Groups 4 virtual pages per physical sheet (2 on front, 2 on back).
 */
export async function bookletPdfPages(doc: PDFDocument): Promise<PDFDocument> {
  const pages = doc.getPages();
  for (const p of pages) {
    p.drawLine({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, opacity: 0 });
  }

  const out = await PDFDocument.create();
  const embedded = await out.embedPages(pages);

  // Total pages must be multiple of 4 for booklet imposition
  const total = embedded.length;
  const remainder = total % 4;
  const paddingNeeded = remainder === 0 ? 0 : 4 - remainder;
  const paddedTotal = total + paddingNeeded;

  // Ordering: for sheet i (0 to numSheets - 1):
  // Front: paddedTotal - 2*i, 2*i + 1
  // Back:  2*i + 2, paddedTotal - 2*i - 1
  const [sheetW, sheetH] = STANDARD_PAGE_SIZES['a4-landscape']!;
  const halfW = sheetW / 2;
  const numSheets = paddedTotal / 4;

  const getPage = (index1Based: number) => {
    const idx0 = index1Based - 1;
    return idx0 < total ? embedded[idx0] : null;
  };

  const drawHalf = (sheet: PDFPage, page: PDFEmbeddedPage | null | undefined, isRight: boolean) => {
    if (!page) return;
    const offsetX = isRight ? halfW : 0;
    const scale = Math.min((halfW - 20) / page.width, (sheetH - 20) / page.height);
    const w = page.width * scale;
    const h = page.height * scale;
    sheet.drawPage(page, {
      x: offsetX + (halfW - w) / 2,
      y: (sheetH - h) / 2,
      width: w,
      height: h,
    });
  };

  for (let s = 0; s < numSheets; s++) {
    // Front page
    const front = out.addPage([sheetW, sheetH]);
    const pLeftFront = getPage(paddedTotal - 2 * s);
    const pRightFront = getPage(2 * s + 1);
    drawHalf(front, pLeftFront, false);
    drawHalf(front, pRightFront, true);

    // Back page
    const back = out.addPage([sheetW, sheetH]);
    const pLeftBack = getPage(2 * s + 2);
    const pRightBack = getPage(paddedTotal - 2 * s - 1);
    drawHalf(back, pLeftBack, false);
    drawHalf(back, pRightBack, true);
  }

  return out;
}

/**
 * Split double-page landscape spreads down the middle into two portrait pages.
 */
export async function halvePdfPages(doc: PDFDocument): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  const pageIndices = doc.getPageIndices();

  // For each page, copy twice and crop left half, then right half
  for (const idx of pageIndices) {
    const [leftCopy, rightCopy] = await out.copyPages(doc, [idx, idx]);
    const { width, height } = leftCopy!.getSize();
    const halfW = width / 2;

    // Left half
    leftCopy!.setCropBox(0, 0, halfW, height);
    out.addPage(leftCopy!);

    // Right half
    rightCopy!.setCropBox(halfW, 0, halfW, height);
    out.addPage(rightCopy!);
  }

  return out;
}

/**
 * Extract embedded images from a PDF document.
 */
export async function extractEmbeddedImages(
  doc: PDFDocument,
): Promise<{ name: string; bytes: Uint8Array; mime: string }[]> {
  const results: { name: string; bytes: Uint8Array; mime: string }[] = [];
  const pages = doc.getPages();
  let imageCounter = 1;

  for (let p = 0; p < pages.length; p++) {
    const page = pages[p]!;
    const resources = page.node.Resources();
    if (!resources) continue;

    const xObjectDict = resources.lookup(PDFName.of('XObject'));
    if (!xObjectDict || !(xObjectDict instanceof PDFDict)) continue;

    const entries = xObjectDict.asMap();
    for (const [, ref] of entries) {
      try {
        const xObject = doc.context.lookup(ref);
        if (xObject instanceof PDFRawStream) {
          const dict = xObject.dict;
          const subtype = dict.lookup(PDFName.of('Subtype'));
          if (subtype === PDFName.of('Image')) {
            const filter = dict.lookup(PDFName.of('Filter'));
            const isJpeg = filter === PDFName.of('DCTDecode');
            const mime = isJpeg ? 'image/jpeg' : 'image/png';
            const ext = isJpeg ? 'jpg' : 'bin';
            const decoded = decodePDFRawStream(xObject) as unknown as { data: Uint8Array };
            const decodedBytes = decoded.data;

            results.push({
              name: `page-${p + 1}-img-${imageCounter++}.${ext}`,
              bytes: decodedBytes,
              mime,
            });
          }
        }
      } catch {
        // Continue if single stream decoding encounters non-standard filter
      }
    }
  }

  return results;
}
