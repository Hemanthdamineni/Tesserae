import { PDFDocument } from 'pdf-lib';
import { ToolError, type FileRunInput, type FileRunResult, type ToolMeta } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { formatBytes } from '@/lib/format';

/**
 * Per-file input ceiling shared by the PDF tools that hold whole documents in
 * memory (merge, split, organize, extract-pages). Matches pdf-compress /
 * pdf-protect / pdf-unlock so every PDF tool refuses a too-large file with a
 * friendly message instead of OOM-crashing the tab.
 */
export const MAX_PDF_INPUT_BYTES = 100 * 1024 * 1024;

export function assertPdfWithinLimit(size: number, limit = MAX_PDF_INPUT_BYTES): void {
  if (size > limit) {
    throw new ToolError(
      `This PDF is ${formatBytes(size)} — too large to process in a browser tab.`,
      `Files up to ${formatBytes(limit)} are supported.`,
    );
  }
}

export function firstFile(input: FileRunInput): File {
  if (!input.files?.length) throw new ToolError('Choose a PDF file.');
  return input.files[0]!;
}
export interface LoadPdfBytesOptions {
  ignoreEncryption?: boolean;
  /** Leave document info untouched (`false`) instead of stamping producer/mod date. */
  updateMetadata?: boolean;
}
export async function loadPdfBytes(
  bytes: Uint8Array,
  options: LoadPdfBytesOptions = {},
): Promise<PDFDocument> {
  try {
    if (!bytes.byteLength) throw new ToolError('This PDF file is empty.');
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, ...options });
    if (!doc.getPageCount()) throw new ToolError('This PDF has no pages.');
    return doc;
  } catch (error) {
    if (error instanceof ToolError) throw error;
    const message = error instanceof Error ? error.message : '';
    if (/password|encrypted/i.test(message))
      throw new ToolError('This PDF is password-protected — unlock it first.');
    throw new ToolError('This file is not a valid, readable PDF.');
  }
}
export async function loadPdf(file: File): Promise<PDFDocument> {
  if (!file.size) throw new ToolError('This PDF file is empty.');
  assertPdfWithinLimit(file.size);
  const buffer = await file.arrayBuffer();
  return loadPdfBytes(new Uint8Array(buffer));
}
/** A standard page size, in PDF points (1 pt = 1/72 in). */
export interface PdfPageSize {
  /** Canonical lowercase id (`a4`, `letter`, …). */
  id: string;
  width: number;
  height: number;
  /** Human-readable label for the UI. */
  label: string;
}

/** Every page size the PDF tools can name, keyed by its lowercase id. */
export const PDF_PAGE_SIZES: Record<string, PdfPageSize> = {
  a4: { id: 'a4', width: 595.28, height: 841.89, label: 'A4 portrait' },
  'a4-landscape': { id: 'a4-landscape', width: 841.89, height: 595.28, label: 'A4 landscape' },
  letter: { id: 'letter', width: 612, height: 792, label: 'Letter portrait' },
  'letter-landscape': {
    id: 'letter-landscape',
    width: 792,
    height: 612,
    label: 'Letter landscape',
  },
  a3: { id: 'a3', width: 841.89, height: 1190.55, label: 'A3 portrait' },
  legal: { id: 'legal', width: 612, height: 1008, label: 'Legal portrait' },
};

/**
 * Sizes offered for inserted blank pages. `a3` and `legal` are resize targets
 * only — the organiser has always offered exactly these four.
 */
export const BLANK_PAGE_SIZES: Record<string, PdfPageSize> = {
  a4: PDF_PAGE_SIZES.a4!,
  'a4-landscape': PDF_PAGE_SIZES['a4-landscape']!,
  letter: PDF_PAGE_SIZES.letter!,
  'letter-landscape': PDF_PAGE_SIZES['letter-landscape']!,
};

/** The blank-page size used when nothing else is specified. */
export const DEFAULT_BLANK_SIZE = 'a4';

/**
 * Parse a human-entered page range into 1-based page indices.
 * Supports `1, 3, 5-8`, open ranges (`5-`, `-4`), `even`, `odd`, `all`/`*`.
 *
 * Unlike `parsePages` this never throws on an out-of-range number — it drops
 * it — because the studio tools preview the selection as the user types.
 */
export function parsePageRange(rangeStr: string, totalPages: number): number[] {
  if (totalPages <= 0) return [];
  const str = (rangeStr || 'all').trim().toLowerCase();
  if (str === 'all' || str === '*') {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (str === 'even' || str === 'odd') {
    const start = str === 'even' ? 2 : 1;
    const pages: number[] = [];
    for (let i = start; i <= totalPages; i += 2) pages.push(i);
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

export function parsePages(value: unknown, total: number, allowAll = true): number[] {
  const text = String(value ?? '').trim();
  if (allowAll && (!text || text.toLowerCase() === 'all'))
    return Array.from({ length: total }, (_, i) => i + 1);
  if (!text) throw new ToolError('Enter at least one page number.');
  const pages: number[] = [];
  for (const part of text.split(',')) {
    const token = part.trim();
    const match = /^(\d+)(?:\s*-\s*(\d*)?)?$/.exec(token);
    if (!match) throw new ToolError('Enter pages as a list or ranges, such as 1,3-5.');
    const start = Number(match[1]);
    const end = match[2] === undefined ? start : match[2] === '' ? total : Number(match[2]);
    if (start < 1 || end < start || end > total)
      throw new ToolError(`Page range "${token}" is outside this PDF (1–${total}).`);
    for (let page = start; page <= end; page++) pages.push(page);
  }
  if (!pages.length) throw new ToolError('Enter at least one page number.');
  return pages;
}
export function resolve(input: FileRunInput, meta: ToolMeta) {
  return resolveOptions(meta, input.options);
}
export function output(
  filename: string,
  bytes: Uint8Array,
  type = 'application/pdf',
): FileRunResult {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return { outputs: [{ filename, blob: new Blob([copy.buffer], { type }) }] };
}
export function abort(input: FileRunInput) {
  if (input.signal?.aborted) throw new DOMException('The operation was cancelled.', 'AbortError');
}
export { PDFDocument, ToolError };

/**
 * Point pdf.js at its worker bundle.
 *
 * File tools run inside a Web Worker, where `window` is undefined, so a
 * `typeof window !== 'undefined'` guard silently leaves `workerSrc` empty and
 * every `getDocument()` call fails with "not a valid PDF". The assignment is
 * safe in both scopes; only the jsdom test path (which uses pdf.js's legacy
 * build on the main thread) skips it.
 */
export function configurePdfWorker(pdfjs: { GlobalWorkerOptions: { workerSrc: string } }): void {
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).href;
}
