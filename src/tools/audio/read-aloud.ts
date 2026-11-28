/**
 * Read-aloud helpers.
 *
 * `text-to-speech` can speak long documents. Browsers cut a single utterance
 * off at a few thousand characters (and some engines stall on very long
 * input), so the text is split into sentence-aligned chunks that are spoken
 * one after another. The same spans drive sentence highlighting while the
 * audio plays.
 *
 * The module also turns the supported document types into plain text:
 *  - `.txt` / `.md` / any text MIME — decoded directly;
 *  - `.docx` — the OOXML archive's `word/document.xml` paragraphs;
 *  - `.pdf` — pdfjs-dist's text layer (a scan without one says so).
 *
 * Everything except the dynamic pdfjs/fflate imports is pure and unit-tested.
 */
import { ToolError } from '@/lib/types';

/** One speakable chunk: the text plus its offsets in the source document. */
export interface SpeechChunk {
  text: string;
  /** Character offset of the chunk's first character in the source. */
  start: number;
  /** Character offset just past the chunk's last character. */
  end: number;
}

/** One sentence of the source, used for highlighting. */
export interface SentenceSpan {
  text: string;
  start: number;
  end: number;
}

/** The default chunk size — comfortably below browser utterance limits. */
export const DEFAULT_CHUNK_LENGTH = 1200;

/** Abbreviations that end with a full stop but do not end a sentence. */
const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'sr',
  'jr',
  'st',
  'vs',
  'etc',
  'e.g',
  'i.e',
  'fig',
  'no',
  'inc',
  'ltd',
  'co',
  'approx',
  'dept',
  'est',
]);

/**
 * Split text into sentences, keeping the offsets of each one.
 *
 * A boundary is a run of `.`, `!`, `?` or `…` (plus a closing quote or
 * bracket) followed by whitespace or the end of the text. A single-letter or
 * common-abbreviation stop ("Dr.", "e.g.") does not end a sentence. Paragraph
 * breaks always end a sentence.
 */
export function splitSentences(text: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const push = (start: number, end: number): void => {
    const raw = text.slice(start, end);
    const trimmed = raw.trim();
    if (!trimmed) return;
    const leading = raw.length - raw.trimStart().length;
    spans.push({ text: trimmed, start: start + leading, end: start + leading + trimmed.length });
  };

  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === '\n') {
      // A blank line (paragraph break) ends a sentence; a single newline does
      // not, because wrapped prose is still one sentence.
      const next = text[i + 1];
      if (next === '\n') {
        push(start, i);
        start = i + 1;
      }
      continue;
    }
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '…') continue;

    // Consume the punctuation run and any trailing closing quote/bracket.
    let j = i + 1;
    while (j < text.length && /[.!?…"'”’)\]]/.test(text[j]!)) j++;
    const after = text[j];
    if (after !== undefined && !/\s/.test(after)) {
      i = j - 1;
      continue;
    }

    // Look back at the word immediately before the stop to rule out
    // abbreviations ("Dr.", "e.g.") and initials ("J. K.").
    let w = i - 1;
    while (w >= start && /[A-Za-z.]/.test(text[w]!)) w--;
    const word = text.slice(w + 1, i).toLowerCase();
    const isInitials = /^(?:[a-z]\.)*[a-z]$/.test(word);
    if (
      word &&
      (ABBREVIATIONS.has(word) || ABBREVIATIONS.has(word.replace(/\.$/, '')) || isInitials)
    ) {
      i = j - 1;
      continue;
    }

    push(start, j);
    start = j;
    i = j - 1;
  }
  push(start, text.length);
  return spans;
}

/**
 * Pack sentences into chunks of at most `maxLength` characters. A sentence
 * longer than the limit is split at word boundaries (never mid-word), so the
 * source offsets stay exact.
 */
export function splitSpeechChunks(
  text: string,
  maxLength: number = DEFAULT_CHUNK_LENGTH,
): SpeechChunk[] {
  const limit = Math.max(40, Math.floor(maxLength));
  const sentences = splitSentences(text);
  const chunks: SpeechChunk[] = [];
  let current: SpeechChunk | null = null;

  const flush = (): void => {
    if (current) chunks.push(current);
    current = null;
  };

  const pushPiece = (start: number, end: number): void => {
    if (end <= start) return;
    const piece = text.slice(start, end);
    if (!piece.trim()) return;
    if (current && current.text.length + 1 + piece.trim().length <= limit) {
      current.text = `${current.text} ${piece.trim()}`;
      current.end = end;
    } else {
      flush();
      current = { text: piece.trim(), start, end };
    }
  };

  for (const sentence of sentences) {
    if (sentence.text.length <= limit) {
      pushPiece(sentence.start, sentence.end);
      continue;
    }
    // Hard-split an over-long sentence at word boundaries.
    let cursor = sentence.start;
    while (cursor < sentence.end) {
      const remaining = sentence.end - cursor;
      if (remaining <= limit) {
        pushPiece(cursor, sentence.end);
        break;
      }
      let cut = cursor + limit;
      const space = text.lastIndexOf(' ', cut);
      if (space > cursor) cut = space;
      pushPiece(cursor, cut);
      cursor = cut;
      while (cursor < sentence.end && /\s/.test(text[cursor]!)) cursor++;
    }
  }
  flush();
  return chunks;
}

/** The index of the sentence containing `offset`, or -1. */
export function sentenceIndexAt(spans: readonly SentenceSpan[], offset: number): number {
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i]!;
    if (offset >= span.start && offset < span.end) return i;
    if (offset < span.start) return -1;
  }
  return -1;
}

/** Decode the five XML entities that occur in OOXML text. */
function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

/**
 * Extract the paragraph text of a `.docx` file. Tabs and line breaks inside
 * a paragraph are kept; everything else is markup. Throws a `ToolError` when
 * the archive has no main document part.
 */
export async function docxToText(bytes: Uint8Array): Promise<string> {
  let files: Record<string, Uint8Array>;
  try {
    const { unzipSync } = await import('fflate');
    files = unzipSync(bytes);
  } catch {
    throw new ToolError('This file is not a readable .docx archive.');
  }
  const xmlBytes = files['word/document.xml'];
  if (!xmlBytes) {
    throw new ToolError(
      'This file is not a Word document.',
      'The archive has no word/document.xml part — re-save it as .docx.',
    );
  }
  const xml = new TextDecoder().decode(xmlBytes);
  const paragraphs = xml.split(/<\/w:p>/).map((paragraph) => {
    const text = paragraph
      .replace(/<w:tab\s*\/>/g, '\t')
      .replace(/<w:br\s*\/>/g, '\n')
      .replace(/<[^>]+>/g, '');
    return decodeXmlEntities(text).trim();
  });
  return paragraphs.filter(Boolean).join('\n\n');
}

/** Extract the text layer of a PDF. A scan without one produces a warning. */
export async function pdfToText(bytes: Uint8Array): Promise<{ text: string; warning?: string }> {
  type PdfJsType = typeof import('pdfjs-dist');
  let pdfjs: PdfJsType;
  try {
    if (
      typeof window === 'undefined' ||
      (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test')
    ) {
      pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfJsType;
    } else {
      pdfjs = await import('pdfjs-dist');
    }
  } catch {
    throw new ToolError('The PDF reader could not be loaded.');
  }
  // Without this the browser build fails every getDocument() call. The jsdom
  // test path uses the legacy main-thread build, where the assignment is a
  // no-op at best.
  if (!(typeof process !== 'undefined' && process.env?.NODE_ENV === 'test')) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).href;
  }
  let pdf: Awaited<ReturnType<PdfJsType['getDocument']>['promise']>;
  try {
    pdf = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
  } catch (error) {
    if (/password/i.test(error instanceof Error ? error.message : '')) {
      throw new ToolError('This PDF is password-protected — unlock it first.');
    }
    throw new ToolError('This file is not a valid, readable PDF.');
  }
  const pages: string[] = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
          .join('')
          .trim(),
      );
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
  const text = pages.filter(Boolean).join('\n\n');
  return {
    text,
    warning: text ? undefined : 'This PDF has no text layer — it looks like a scan and needs OCR.',
  };
}

/** The supported readable extensions. */
export const READABLE_EXTENSIONS = ['.txt', '.md', '.pdf', '.docx'] as const;

/**
 * Read a user file as plain text for the read-aloud path. The file never
 * leaves the device: PDF and DOCX decoding happen in this tab.
 */
export async function extractReadableText(
  file: Pick<File, 'name' | 'type' | 'arrayBuffer'>,
): Promise<{ text: string; warning?: string }> {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  const bytes = async (): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer());

  if (name.endsWith('.pdf') || type === 'application/pdf') {
    return pdfToText(await bytes());
  }
  if (name.endsWith('.docx')) {
    const text = await docxToText(await bytes());
    if (!text) throw new ToolError('This document has no readable text.');
    return { text };
  }
  if (name.endsWith('.doc')) {
    throw new ToolError(
      'Legacy .doc files are not supported.',
      'Open the file in your word processor and save it as .docx or PDF first.',
    );
  }
  if (name.endsWith('.txt') || name.endsWith('.md') || type.startsWith('text/') || !type) {
    const text = await file.arrayBuffer().then((buffer) => new TextDecoder().decode(buffer));
    if (!text.trim()) throw new ToolError('This file is empty.');
    return { text };
  }
  throw new ToolError(
    'This file type cannot be read aloud yet.',
    `Supported types: ${READABLE_EXTENSIONS.join(', ')}.`,
  );
}
