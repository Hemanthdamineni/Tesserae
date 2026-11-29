import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import * as Diff from 'diff';
import { abort, assertPdfWithinLimit, resolve } from './shared';
import { configurePdfWorker } from './pdf-worker';
import { meta } from './pdf-diff.meta';

// pdfjs-dist ships both a modern ESM build and a legacy build. Bundlers (the
// browser app) are served the modern build; Node (vitest/jsdom) needs the
// legacy build, which runs on the main thread without a browser worker.
type PdfJsType = typeof import('pdfjs-dist');
async function loadPdfJs(): Promise<PdfJsType> {
  if (
    typeof window === 'undefined' ||
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test')
  ) {
    return import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as Promise<PdfJsType>;
  }
  return import('pdfjs-dist');
}
const pdfjs = await loadPdfJs();
configurePdfWorker(pdfjs);

interface Part {
  value: string;
  added?: boolean;
  removed?: boolean;
}

const GRANULARITIES = new Set(['line', 'word']);

/** Collapse spacing noise when the user asks to ignore whitespace. */
function normalize(text: string, ignoreWhitespace: boolean): string {
  if (!ignoreWhitespace) return text;
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n');
}

function countUnits(value: string, granularity: string): number {
  if (value === '') return 0;
  if (granularity === 'word') return value.match(/\S+/g)?.length ?? 0;
  return value.replace(/\n$/, '').split('\n').length;
}

function ensureTrailingNewline(s: string): string {
  return s === '' || s.endsWith('\n') ? s : s + '\n';
}

function linePatch(a: string, b: string): string[] {
  const patch = Diff.structuredPatch(
    'a',
    'b',
    ensureTrailingNewline(a),
    ensureTrailingNewline(b),
    '',
    '',
    { context: 3 },
  );
  const lines: string[] = [];
  for (const hunk of patch.hunks) {
    lines.push(`@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`);
    for (const line of hunk.lines) {
      if (line === '\\ No newline at end of file') continue;
      lines.push(line);
    }
  }
  return lines;
}

function wordPatch(parts: Part[]): string[] {
  const lines = ['@@ word-level diff @@'];
  for (const p of parts) {
    if (!p.added && !p.removed) continue;
    const prefix = p.added ? '+' : '-';
    for (const segment of p.value.split('\n')) {
      if (segment.trim()) lines.push(prefix + segment);
    }
  }
  return lines;
}

interface PageDiff {
  text: string;
  added: number;
  removed: number;
  changedPages: number;
  pages: number;
}

function diffPages(
  aPages: string[],
  bPages: string[],
  granularity: string,
  ignoreWhitespace: boolean,
): PageDiff {
  const pages = Math.max(aPages.length, bPages.length);
  const sections: string[] = [];
  let added = 0;
  let removed = 0;
  let changedPages = 0;
  const unit = granularity === 'word' ? 'word' : 'line';
  const plural = (n: number) => (n === 1 ? unit : `${unit}s`);

  for (let i = 0; i < pages; i++) {
    const a = normalize(aPages[i] ?? '', ignoreWhitespace);
    const b = normalize(bPages[i] ?? '', ignoreWhitespace);
    const parts = (granularity === 'word' ? Diff.diffWords(a, b) : Diff.diffLines(a, b)) as Part[];

    let pageAdded = 0;
    let pageRemoved = 0;
    for (const p of parts) {
      if (p.added) pageAdded += countUnits(p.value, granularity);
      else if (p.removed) pageRemoved += countUnits(p.value, granularity);
    }
    added += pageAdded;
    removed += pageRemoved;
    if (pageAdded || pageRemoved) changedPages++;

    sections.push(
      `Page ${i + 1}: ${pageAdded} ${plural(pageAdded)} added, ${pageRemoved} ${plural(pageRemoved)} removed`,
    );
    if (!pageAdded && !pageRemoved) continue;
    sections.push(`--- a/page-${i + 1}`, `+++ b/page-${i + 1}`);
    sections.push(...(granularity === 'word' ? wordPatch(parts) : linePatch(a, b)));
  }

  if (!added && !removed) sections.push('No text differences between the two PDFs.');
  return { text: sections.join('\n'), added, removed, changedPages, pages };
}

async function extractPages(
  file: File,
  input: FileRunInput,
  from: number,
  to: number,
  label: string,
): Promise<string[]> {
  if (!file.size) throw new ToolError(`"${file.name}" is empty.`);
  assertPdfWithinLimit(file.size);

  let pdf: Awaited<ReturnType<PdfJsType['getDocument']>['promise']>;
  try {
    pdf = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false,
    }).promise;
  } catch (error) {
    if (input.signal?.aborted) throw new DOMException('The operation was cancelled.', 'AbortError');
    if (/password/i.test(error instanceof Error ? error.message : ''))
      throw new ToolError('This PDF is password-protected — unlock it first.');
    throw new ToolError('This file is not a valid, readable PDF.');
  }

  const pages: string[] = [];
  let characters = 0;
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      abort(input);
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      characters += text.length;
      pages.push(text);
      page.cleanup();
      input.onProgress?.(from + ((to - from) * i) / pdf.numPages, `${label} — page ${i}`);
    }
  } catch (error) {
    if (input.signal?.aborted) throw new DOMException('The operation was cancelled.', 'AbortError');
    if (error instanceof ToolError) throw error;
    if (/password/i.test(error instanceof Error ? error.message : ''))
      throw new ToolError('This PDF is password-protected — unlock it first.');
    throw new ToolError(
      'The PDF text could not be extracted. It may be corrupt or use unsupported fonts.',
    );
  } finally {
    await pdf.destroy();
  }

  if (!characters) {
    throw new ToolError(
      `This PDF has no text layer — "${file.name}" may be a scan that needs OCR first.`,
    );
  }
  return pages;
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolve(input, meta);
  if (input.files.length !== 2) {
    throw new ToolError(`Choose exactly two PDFs to compare (you selected ${input.files.length}).`);
  }
  const granularity = GRANULARITIES.has(String(o.granularity)) ? String(o.granularity) : 'line';
  const ignoreWhitespace = Boolean(o.ignoreWhitespace);

  const [first, second] = input.files;
  input.onProgress?.(0, 'Reading first PDF');
  const aPages = await extractPages(first!, input, 0, 0.4, 'Reading first PDF');
  abort(input);
  input.onProgress?.(0.4, 'Reading second PDF');
  const bPages = await extractPages(second!, input, 0.4, 0.8, 'Reading second PDF');
  abort(input);
  input.onProgress?.(0.85, 'Comparing pages');

  const diff = diffPages(aPages, bPages, granularity, ignoreWhitespace);
  const blob = new Blob([diff.text], { type: 'text/plain;charset=utf-8' });
  const notes: string[] = [];
  if (aPages.length !== bPages.length) {
    notes.push(
      `The PDFs have different page counts (${aPages.length} vs ${bPages.length}); unmatched pages were compared against empty text.`,
    );
  }

  input.onProgress?.(1, 'Done');
  return {
    outputs: [{ filename: 'pdf-diff.txt', blob }],
    report: { output: diff.text, render: 'diff' },
    notes: notes.length ? notes : undefined,
    stats: {
      pages: diff.pages,
      changedPages: diff.changedPages,
      added: diff.added,
      removed: diff.removed,
      granularity,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
