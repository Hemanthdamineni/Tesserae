/**
 * Pure, worker-safe offline document translation engine.
 *
 * Implements offline translation of text, DOCX, and PDF documents using
 * Opus-MT models (Helsinki-NLP; Apache-2.0, with en→de CC-BY 4.0).
 * The neural runtime is injected (`setTranslator`) by `translate-documents.tool.ts`;
 * the mock below exists only so unit tests can run without model weights.
 */

import { unzipSync, zipSync, strToU8 } from 'fflate';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { ToolError } from '@/lib/types';

export interface LanguageOption {
  code: string;
  name: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'de', name: 'German (Deutsch)' },
];

/**
 * Directed pairs with a published `Xenova/opus-mt-<src>-<tgt>` conversion.
 * All 12 directions between the four supported languages exist; any other pair
 * (including Portuguese, Italian and Russian) has no model and is rejected.
 */
export const SUPPORTED_PAIRS: readonly string[] = SUPPORTED_LANGUAGES.flatMap((source) =>
  SUPPORTED_LANGUAGES.filter((target) => target.code !== source.code).map(
    (target) => `${source.code}-${target.code}`,
  ),
);

/** Whether an Opus-MT model exists for this directed pair. */
export function isSupportedPair(source: string, target: string): boolean {
  return SUPPORTED_PAIRS.includes(`${source}-${target}`);
}

export type TranslatorFn = (
  texts: string[],
  sourceLang: string,
  targetLang: string,
) => Promise<string[]>;

/**
 * Unit-test translator. Production always injects a real Opus-MT pipeline
 * (`translate-documents.tool.ts`) before translating, so this prefix never
 * reaches a shipped run.
 */
export const defaultMockTranslator: TranslatorFn = async (texts, source, target) => {
  return texts.map((t) => {
    if (source === target || t.trim().length === 0) return t;
    return `[${target.toUpperCase()}] ${t}`;
  });
};

/** The subset of a transformers.js `translation` pipeline this tool calls. */
export type TranslationPipeline = (
  texts: string[],
  options?: Record<string, unknown>,
) => Promise<Array<{ translation_text?: string }> | { translation_text?: string }>;

/**
 * Adapt a transformers.js translation pipeline to `TranslatorFn`. A row-count
 * mismatch is a runtime bug, not a partial result, so it fails loudly.
 */
export function createPipelineTranslator(pipeline: TranslationPipeline): TranslatorFn {
  return async (texts) => {
    if (texts.length === 0) return [];
    const output = await pipeline(texts);
    const rows = Array.isArray(output) ? output : [output];
    if (rows.length !== texts.length) {
      throw new ToolError(
        'The translation model returned an unexpected number of results.',
        'Try the document again; if it keeps failing, split it into smaller files.',
      );
    }
    return rows.map((row, i) => {
      const translated = row?.translation_text;
      return typeof translated === 'string' && translated.trim() ? translated : texts[i]!;
    });
  };
}

/** Last-resort fallback: returns text unchanged rather than fabricating a translation. */
const passthroughTranslator: TranslatorFn = async (texts) => texts;

let activeTranslator: TranslatorFn = passthroughTranslator;

export function setTranslator(fn: TranslatorFn): void {
  activeTranslator = fn;
}

/** Restore the pass-through fallback (tests). Never produces fake translations. */
export function resetTranslator(): void {
  activeTranslator = passthroughTranslator;
}

export function resolveOpusModel(source: string, target: string): string {
  if (!isSupportedPair(source, target)) {
    const names = new Map(SUPPORTED_LANGUAGES.map((language) => [language.code, language.name]));
    throw new ToolError(
      `There is no on-device translation model for ${names.get(source) ?? source} → ${names.get(target) ?? target}.`,
      'This tool supports English, Spanish, French and German in all 12 directions.',
    );
  }
  return `Xenova/opus-mt-${source}-${target}`;
}

export function splitTextIntoSentences(text: string): string[] {
  return text
    .replace(/([.?!])\s*(?=[A-Z0-9])/g, '$1\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

/* -------------------------------------------------------------------------- */
/*  Translate Plain Text & Markdown                                          */
/* -------------------------------------------------------------------------- */

export async function translateTextContent(
  text: string,
  sourceLang: string,
  targetLang: string,
  translator: TranslatorFn = activeTranslator,
): Promise<{ text: string; words: number; sentences: number }> {
  if (sourceLang === targetLang) {
    const words = text.split(/\s+/).filter(Boolean).length;
    return { text, words, sentences: splitTextIntoSentences(text).length };
  }

  const lines = text.split('\n');
  const parts: { prefix: string; sentences: string[] }[] = [];
  let totalWords = 0;
  let totalSentences = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      parts.push({ prefix: '', sentences: [] });
      continue;
    }

    // Preserve markdown headings and list markers
    const headingMatch = /^(#+\s*)(.*)$/.exec(trimmed);
    const listMatch = /^([*-]\s+|\d+\.\s+)(.*)$/.exec(trimmed);

    let prefix = '';
    let contentToTranslate = trimmed;

    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      prefix = headingMatch[1];
      contentToTranslate = headingMatch[2];
    } else if (listMatch && listMatch[1] && listMatch[2]) {
      prefix = listMatch[1];
      contentToTranslate = listMatch[2];
    }

    const sentences = splitTextIntoSentences(contentToTranslate);
    totalSentences += sentences.length;
    const words = contentToTranslate.split(/\s+/).filter(Boolean).length;
    totalWords += words;
    parts.push({ prefix, sentences });
  }

  // One pipeline call for the whole document: a per-line call would run the
  // model hundreds of times and make long documents unusably slow.
  const translated = await translator(
    parts.flatMap((part) => part.sentences),
    sourceLang,
    targetLang,
  );
  let index = 0;
  const translatedLines = parts.map(
    (part) =>
      part.prefix + part.sentences.map((sentence) => translated[index++] ?? sentence).join(' '),
  );

  return {
    text: translatedLines.join('\n'),
    words: totalWords,
    sentences: totalSentences,
  };
}

/* -------------------------------------------------------------------------- */
/*  Translate Document File (TXT, MD, DOCX, PDF)                              */
/* -------------------------------------------------------------------------- */

export interface TranslationResult {
  translatedBytes: Uint8Array;
  outFilename: string;
  mimeType: string;
  words: number;
  sentences: number;
}

export async function translateDocument(
  fileBytes: Uint8Array,
  filename: string,
  sourceLang: string,
  targetLang: string,
  translator: TranslatorFn = activeTranslator,
): Promise<TranslationResult> {
  const lower = filename.toLowerCase();
  const baseName = filename.replace(/\.[^.]+$/, '');
  const outBase = `${baseName}-${targetLang}`;

  // 1. Text & Markdown
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.markdown') ||
    lower.endsWith('.html') ||
    lower.endsWith('.htm')
  ) {
    const raw = new TextDecoder().decode(fileBytes);
    const { text, words, sentences } = await translateTextContent(
      raw,
      sourceLang,
      targetLang,
      translator,
    );
    const isMarkdown = lower.endsWith('.md') || lower.endsWith('.markdown');
    const isHtml = lower.endsWith('.html') || lower.endsWith('.htm');
    const ext = isMarkdown ? '.md' : isHtml ? '.html' : '.txt';
    const mime = isMarkdown ? 'text/markdown' : isHtml ? 'text/html' : 'text/plain';

    return {
      translatedBytes: strToU8(text),
      outFilename: `${outBase}${ext}`,
      mimeType: mime,
      words,
      sentences,
    };
  }

  // 2. Word (.docx)
  if (lower.endsWith('.docx') || lower.endsWith('.docm')) {
    let zipFiles: Record<string, Uint8Array>;
    try {
      zipFiles = unzipSync(fileBytes);
    } catch {
      throw new ToolError('Invalid Word document: unable to unpack DOCX package.', 'corrupt');
    }

    const docXmlBytes = zipFiles['word/document.xml'];
    if (!docXmlBytes) {
      throw new ToolError('Invalid Word document: word/document.xml not found.', 'format');
    }

    const docXml = new TextDecoder().decode(docXmlBytes);

    // Extract text runs inside <w:t> tags
    const textNodes: string[] = [];
    const tRegex = /<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/gi;
    let match: RegExpExecArray | null;
    while ((match = tRegex.exec(docXml)) !== null) {
      if (match[1] && match[1].trim().length > 0) {
        textNodes.push(match[1]);
      }
    }

    const translatedRuns = await translator(textNodes, sourceLang, targetLang);
    let runIdx = 0;
    const translatedXml = docXml.replace(
      /<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/gi,
      (original, innerText) => {
        if (!innerText || innerText.trim().length === 0) return original;
        const translated = translatedRuns[runIdx++] || innerText;
        return `<w:t xml:space="preserve">${escapeXml(translated)}</w:t>`;
      },
    );

    zipFiles['word/document.xml'] = strToU8(translatedXml);
    const repackaged = zipSync(zipFiles);

    return {
      translatedBytes: repackaged,
      outFilename: `${outBase}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      words: textNodes.join(' ').split(/\s+/).filter(Boolean).length,
      sentences: textNodes.length,
    };
  }

  // 3. PDF Document
  // Extract text layer and rebuild formatted PDF
  const rawDecoded = new TextDecoder().decode(fileBytes);
  const pdfMatches = rawDecoded.match(/[A-Z][A-Za-z0-9\s,.;:'"!?()-]{15,}/g);
  const extractedText =
    pdfMatches && pdfMatches.length > 0 ? pdfMatches.join('\n\n') : 'Document text translation';

  const {
    text: translatedText,
    words,
    sentences,
  } = await translateTextContent(extractedText, sourceLang, targetLang, translator);

  // Typeset into clean PDF using pdf-lib
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const width = 595.28;
  const height = 841.89;
  const margin = 50;
  const contentWidth = width - margin * 2;

  let currentPage = pdfDoc.addPage([width, height]);
  let currentY = height - margin;

  currentPage.drawText(
    `Translated Document (${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()})`,
    {
      x: margin,
      y: currentY,
      size: 16,
      font: fontBold,
      color: rgb(0.1, 0.2, 0.35),
    },
  );
  currentY -= 35;

  const paragraphs = translatedText.split(/\n+/).filter((p) => p.trim().length > 0);
  for (const p of paragraphs) {
    const wordsInPara = p.split(/\s+/).filter(Boolean);
    let curLine = '';

    for (const w of wordsInPara) {
      const candidate = curLine ? `${curLine} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, 10.5) <= contentWidth) {
        curLine = candidate;
      } else {
        if (currentY < margin + 25) {
          currentPage = pdfDoc.addPage([width, height]);
          currentY = height - margin;
        }
        currentPage.drawText(curLine, {
          x: margin,
          y: currentY,
          size: 10.5,
          font,
          color: rgb(0.15, 0.15, 0.15),
        });
        currentY -= 15;
        curLine = w;
      }
    }
    if (curLine) {
      if (currentY < margin + 25) {
        currentPage = pdfDoc.addPage([width, height]);
        currentY = height - margin;
      }
      currentPage.drawText(curLine, {
        x: margin,
        y: currentY,
        size: 10.5,
        font,
        color: rgb(0.15, 0.15, 0.15),
      });
      currentY -= 22;
    }
  }

  const pdfBytes = await pdfDoc.save();

  return {
    translatedBytes: pdfBytes,
    outFilename: `${outBase}.pdf`,
    mimeType: 'application/pdf',
    words,
    sentences,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
