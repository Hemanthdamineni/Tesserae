/**
 * Smart Drop: a pure, deterministic "what is this and which tool opens it?"
 * classifier.
 *
 * Given dropped files or pasted text it names the kind and lists up to
 * {@link MAX_SUGGESTIONS} tools, each with a one-line reason. It only suggests
 * ids that exist in the catalogue; `handoff.ts` then carries the actual payload
 * into the chosen tool.
 */
/** A tool suggestion with the reason it fits the input. */
export interface DropSuggestion {
  id: string;
  name: string;
  reason: string;
}
export interface Classification {
  kindLabel: string;
  suggestions: DropSuggestion[];
}
/** How many suggestions a result carries at most. */
export const MAX_SUGGESTIONS = 6;
interface DropFile {
  name: string;
  type: string;
  size?: number;
}
interface Kind {
  label: string;
  ids: string[];
  reason: string;
}
const fileKind = (extension: string, type: string): Kind | null => {
  if (extension === 'pdf' || type === 'application/pdf') {
    return {
      label: 'PDF document',
      ids: [
        'pdf-studio',
        'pdf-compress',
        'pdf-image-convert',
        'pdf-redact',
        'pdf-ocr',
        'pdf-to-office',
        'metadata-scrubber',
      ],
      reason: 'Open, compress, redact, OCR or convert this PDF.',
    };
  }
  if (extension === 'heic' || extension === 'heif') {
    return {
      label: 'HEIC photo',
      ids: ['image-studio-batch', 'pdf-image-convert', 'image-convert'],
      reason: 'Convert the HEIC photo to a format every device opens.',
    };
  }
  if (extension === 'svg' || type === 'image/svg+xml') {
    return {
      label: 'SVG vector image',
      ids: ['svg-to-png', 'favicon-generator', 'image-studio-batch'],
      reason: 'Rasterise, resize or turn this vector into icons.',
    };
  }
  if (
    ['png', 'jpg', 'jpeg', 'webp', 'avif', 'bmp', 'tiff', 'gif'].includes(extension) ||
    type.startsWith('image/')
  ) {
    return {
      label: 'Image',
      ids: [
        'image-studio-batch',
        'image-filters',
        'background-remover',
        'exam-photo-resizer',
        'screenshot-mockup',
        'color-palette',
        'metadata-scrubber',
      ],
      reason: 'Edit, filter, resize, remove the background or extract its colours.',
    };
  }
  if (['mp4', 'webm', 'mov', 'mkv'].includes(extension) || type.startsWith('video/')) {
    return {
      label: 'Video',
      ids: [
        'video-compress',
        'video-trim',
        'video-convert',
        'video-to-gif',
        'video-extract-audio',
        'video-info',
      ],
      reason: 'Compress, trim, convert or inspect this video.',
    };
  }
  if (
    ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(extension) ||
    type.startsWith('audio/')
  ) {
    return {
      label: 'Audio',
      ids: ['audio-convert', 'audio-trim', 'noise-reduction', 'speech-to-text', 'audio-merge'],
      reason: 'Convert, trim, clean or transcribe this audio.',
    };
  }
  if (['csv', 'tsv', 'xlsx', 'xls', 'parquet'].includes(extension)) {
    return {
      label: 'Spreadsheet or tabular data',
      ids: ['spreadsheet-viewer', 'csv-to-json', 'csv-split', 'csv-dedupe', 'spreadsheet-diff'],
      reason: 'View it as a table, convert, split, de-duplicate or compare it.',
    };
  }
  if (['docx', 'odt', 'pptx', 'rtf'].includes(extension)) {
    return {
      label: 'Office document',
      ids: ['office-to-pdf', 'docx-to-markdown', 'translate-documents', 'metadata-scrubber'],
      reason: 'Convert it to PDF or Markdown, or translate it.',
    };
  }
  if (extension === 'epub') {
    return {
      label: 'EPUB e-book',
      ids: ['epub-converter'],
      reason: 'Convert this e-book to another format.',
    };
  }
  if (extension === 'json') {
    return {
      label: 'JSON file',
      ids: ['json-format', 'yaml-json', 'json-to-csv', 'json-diff'],
      reason: 'Format, convert or diff this JSON.',
    };
  }
  if (extension === 'xml') {
    return {
      label: 'XML file',
      ids: ['xml-format', 'xml-to-csv'],
      reason: 'Pretty-print or convert this XML.',
    };
  }
  if (extension === 'yaml' || extension === 'yml') {
    return {
      label: 'YAML file',
      ids: ['yaml-json'],
      reason: 'Convert this YAML to JSON (or back).',
    };
  }
  if (extension === 'md' || extension === 'markdown') {
    return {
      label: 'Markdown file',
      ids: ['markdown-studio', 'office-to-pdf'],
      reason: 'Preview the Markdown or turn it into a PDF.',
    };
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(extension)) {
    return {
      label: 'Archive',
      ids: ['zip-extract', 'gzip'],
      reason: 'Extract or re-compress this archive.',
    };
  }
  return null;
};
const nameOf = (id: string) => id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
function toSuggestions(ids: string[], reason: string, limit = MAX_SUGGESTIONS): DropSuggestion[] {
  return ids.slice(0, limit).map((id) => ({ id, name: nameOf(id), reason }));
}
const extensionOf = (name: string): string => name.toLowerCase().split('.').pop() ?? '';
function classifyFile(file: DropFile): Kind {
  return (
    fileKind(extensionOf(file.name), file.type.toLowerCase()) ?? {
      label: 'File',
      ids: ['file-encrypt', 'zip-create', 'base64'],
      reason: 'Encrypt, compress into a ZIP or encode this file.',
    }
  );
}
/** Classify dropped or chosen files by their extension and MIME type. */
export function classifyFiles(files: readonly DropFile[]): Classification {
  if (!files.length) return { kindLabel: 'Nothing detected', suggestions: [] };
  const kinds = files.map(classifyFile);
  const kindLabel =
    files.length === 1
      ? kinds[0]!.label
      : `${files.length} files — ${[...new Set(kinds.map((k) => k.label))].join(', ')}`;
  const seen = new Set<string>();
  const ids = kinds.flatMap((k) => k.ids).filter((id) => !seen.has(id) && seen.add(id));
  return { kindLabel, suggestions: toSuggestions(ids, kinds[0]!.reason) };
}
const CRON = /^(@\w+|(\*|\*\/\d+|\d+([-,/]\d+)*)(\s+(\*|\*\/\d+|\d+([-,/]\d+)*)){4})$/;
/** Classify pasted text by shape; deterministic and cheap. */
export function classifyText(text: string): Classification {
  const trimmed = text.trim();
  if (!trimmed) return { kindLabel: 'Nothing detected', suggestions: [] };
  const first = trimmed[0]!;
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(trimmed)) {
    return {
      kindLabel: 'JWT',
      suggestions: toSuggestions(
        ['jwt-decode', 'base64', 'json-format'],
        'Read the claims, or decode its Base64 parts.',
      ),
    };
  }
  if ((first === '{' || first === '[') && isJson(trimmed)) {
    return {
      kindLabel: 'JSON',
      suggestions: toSuggestions(
        ['json-format', 'json-to-csv', 'json-diff', 'base64'],
        'Pretty-print, convert or compare this JSON.',
      ),
    };
  }
  if (
    /^(<\?xml|<!doctype html|<html)/i.test(trimmed) ||
    (first === '<' && /<\/?[\w:-]+/.test(trimmed))
  ) {
    return {
      kindLabel: 'XML or HTML',
      suggestions: toSuggestions(
        ['xml-format', 'html-entities'],
        'Pretty-print or escape this markup.',
      ),
    };
  }
  if (/^curl\s/i.test(trimmed)) {
    return {
      kindLabel: 'cURL command',
      suggestions: toSuggestions(
        ['curl-to-code'],
        'Turn the command into fetch, Python or Go code.',
      ),
    };
  }
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  // Two or more `Name: value` lines: always header-like. A single one is
  // header-like only when the name has a dash and no spaces ("X-Request-Id"),
  // so "name: tesserae" is left for YAML.
  const headers =
    lines.length > 1
      ? lines.every((line) => /^[A-Za-z][A-Za-z0-9-]*:\s+\S/.test(line))
      : /^[A-Za-z][A-Za-z0-9]*(-[A-Za-z0-9]+)+:\s+\S/.test(trimmed);
  if (headers) {
    return {
      kindLabel: 'HTTP headers',
      suggestions: toSuggestions(
        ['http-header-analyzer'],
        'Inspect the headers, their caching and security flags.',
      ),
    };
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return {
      kindLabel: 'URL',
      suggestions: toSuggestions(
        ['url-parse', 'qr-code', 'url-encode'],
        'Parse its parts, make a QR code or encode it.',
      ),
    };
  }
  if (/^(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))$/i.test(trimmed)) {
    return {
      kindLabel: 'Colour',
      suggestions: toSuggestions(
        ['color-convert', 'color-contrast'],
        'Convert it, check contrast or build a palette.',
      ),
    };
  }
  if (/^\d{10}$/.test(trimmed) || /^\d{13}$/.test(trimmed)) {
    return {
      kindLabel: 'Unix timestamp',
      suggestions: toSuggestions(
        ['timestamp', 'date-diff'],
        'Read the date it stands for, in any timezone.',
      ),
    };
  }
  if (CRON.test(trimmed) && trimmed.split(/\s+/).length === 5) {
    return {
      kindLabel: 'Cron expression',
      suggestions: toSuggestions(['cron-parser'], 'Explain the schedule and list its next runs.'),
    };
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed)) {
    return {
      kindLabel: 'UUID',
      suggestions: toSuggestions(['uuid'], 'Inspect or generate UUIDs.'),
    };
  }
  // `key: value`, never `key:value` (CSS) and never a whole-line URL.
  if (lines.every((line) => /^[^\s:#][^:]*:\s+\S/.test(line) && !/^\s*https?:/i.test(line))) {
    return {
      kindLabel: 'YAML',
      suggestions: toSuggestions(['yaml-json'], 'Convert this YAML to JSON.'),
    };
  }
  if (
    lines.length > 1 &&
    lines.every(
      (line) =>
        (line.match(/,/g)?.length ?? 0) === (lines[0]!.match(/,/g)?.length ?? 0) &&
        line.includes(','),
    )
  ) {
    return {
      kindLabel: 'CSV',
      suggestions: toSuggestions(
        ['csv-to-json', 'spreadsheet-viewer', 'csv-dedupe'],
        'Convert it to JSON, view it as a table or de-duplicate it.',
      ),
    };
  }
  if (/^#\s/m.test(trimmed) || /\*\*[^*]+\*\*/.test(trimmed) || /^[-*]\s/m.test(trimmed)) {
    return {
      kindLabel: 'Markdown',
      suggestions: toSuggestions(
        ['markdown-studio'],
        'Preview the Markdown or convert it to HTML.',
      ),
    };
  }
  if (
    /^[A-Za-z0-9+/=\s]+$/.test(trimmed) &&
    !/\s{2,}/.test(trimmed) &&
    trimmed.length > 16 &&
    /[A-Z]/.test(trimmed) &&
    /[a-z]/.test(trimmed) &&
    /[0-9+/=]/.test(trimmed)
  ) {
    return {
      kindLabel: 'Base64',
      suggestions: toSuggestions(['base64', 'hash'], 'Decode it, or hash it.'),
    };
  }
  if (/^(0x)?[0-9a-f]+$/i.test(trimmed) && trimmed.length % 2 === 0 && trimmed.length >= 8) {
    return {
      kindLabel: 'Hex',
      suggestions: toSuggestions(['hex', 'base64'], 'Decode it, or convert it to Base64.'),
    };
  }
  return {
    kindLabel: 'Text',
    suggestions: toSuggestions(
      ['word-counter', 'find-replace', 'case-convert', 'text-to-speech', 'hash', 'qr-code'],
      'Count it, clean it up, re-case it, read it aloud, hash it or turn it into a QR code.',
    ),
  };
}
function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    // Not JSON — e.g. a JSON5 or YAML-ish object.
    return false;
  }
}
