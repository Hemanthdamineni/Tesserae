/**
 * DOCX/ODT/HTML → Markdown conversion.
 *
 * DOCX and ODT packages are unpacked and read structurally with the shared
 * OOXML helpers, emitted as simple HTML, then converted to Markdown by
 * Turndown. Layout, images, fonts, and exact spacing are not reproduced.
 *
 * Runs on the main thread (`worker: false`) because Turndown parses HTML with
 * the browser DOM parser, which a Web Worker does not have.
 */

import type { FileRunInput, FileRunResult, FileToolModule, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import TurndownService from 'turndown';
import {
  attr,
  childElements,
  decodeXmlPart,
  descendants,
  elementText,
  looksLikeZip,
  parseXml,
  toggleOn,
  unzipPackage,
  type XmlElement,
} from './ooxml';
import { meta } from './docx-to-markdown.meta';

const MAX_FILE_BYTES = 50 * 1024 * 1024;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function headingLevel(style: string): number {
  const match = /^heading\s*([1-6])$/i.exec(style);
  if (match?.[1]) return Number(match[1]);
  return /^title$/i.test(style) ? 1 : 0;
}

/** Inline HTML for a Word paragraph's runs, keeping bold, italic, and breaks. */
function runsToHtml(paragraph: XmlElement): string {
  let out = '';
  for (const node of paragraph.children) {
    if (node.type !== 'element') continue;
    if (node.local === 'r') {
      let text = '';
      for (const part of node.children) {
        if (part.type !== 'element') continue;
        if (part.local === 't') text += elementText(part);
        else if (part.local === 'tab') text += '\t';
        else if (part.local === 'br' || part.local === 'cr') text += '\n';
      }
      if (!text) continue;
      let chunk = escapeHtml(text).replace(/\n/g, '<br>');
      if (toggleOn(descendants(node, 'b')[0])) chunk = `<strong>${chunk}</strong>`;
      if (toggleOn(descendants(node, 'i')[0])) chunk = `<em>${chunk}</em>`;
      out += chunk;
    } else if (node.local === 'hyperlink') {
      out += escapeHtml(elementText(node));
    }
  }
  return out;
}

/** numId → true when the numbering definition is ordered rather than a bullet. */
function readNumbering(pkg: Record<string, Uint8Array>): Map<string, boolean> {
  const formats = new Map<string, boolean>();
  const ordered = new Map<string, boolean>();
  const part = pkg['word/numbering.xml'];
  if (!part) return ordered;

  const root = parseXml(decodeXmlPart(part));
  for (const abstract of descendants(root, 'abstractNum')) {
    const id = attr(abstract, 'abstractNumId');
    const level = descendants(abstract, 'lvl')[0];
    if (!id || !level) continue;
    const format = attr(descendants(level, 'numFmt')[0], 'val') ?? 'bullet';
    formats.set(id, format !== 'bullet' && format !== 'none');
  }
  for (const num of descendants(root, 'num')) {
    const id = attr(num, 'numId');
    const abstractId = attr(descendants(num, 'abstractNumId')[0], 'val');
    if (id) ordered.set(id, formats.get(abstractId ?? '') ?? false);
  }
  return ordered;
}

function tableToHtml(table: XmlElement): string {
  const rows: string[][] = [];
  for (const tr of descendants(table, 'tr')) {
    const cells = descendants(tr, 'tc').map((tc) => elementText(tc).replace(/\s+/g, ' ').trim());
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return '';

  const width = Math.max(...rows.map((row) => row.length));
  const cells = (row: string[]) =>
    Array.from({ length: width }, (_, i) => `<td>${escapeHtml(row[i] ?? '')}</td>`).join('');
  return `<table>${rows.map((row) => `<tr>${cells(row)}</tr>`).join('')}</table>`;
}

function docxToHtml(buffer: Uint8Array): string {
  if (!looksLikeZip(buffer)) {
    throw new ToolError(
      'This file is not a valid .docx document.',
      'Word files are ZIP packages. If you have an old .doc file, re-save it as .docx first.',
    );
  }

  const pkg = unzipPackage(buffer);
  const part = pkg['word/document.xml'];
  if (!part) {
    throw new ToolError(
      'This .docx has no document body.',
      'The file is corrupt or is not a Word document.',
    );
  }

  const body = descendants(parseXml(decodeXmlPart(part)), 'body')[0];
  if (!body) throw new ToolError('This .docx has no document body.');

  const numbering = readNumbering(pkg);
  const html: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const closeList = () => {
    if (list) html.push(`</${list}>`);
    list = null;
  };

  for (const child of childElements(body)) {
    if (child.local === 'p') {
      const content = runsToHtml(child);
      const numPr = descendants(child, 'numPr')[0];

      if (numPr) {
        if (!content.trim()) continue;
        const numId = attr(descendants(numPr, 'numId')[0], 'val') ?? '';
        const kind = numbering.get(numId) ? 'ol' : 'ul';
        if (list !== kind) {
          closeList();
          html.push(`<${kind}>`);
          list = kind;
        }
        html.push(`<li>${content}</li>`);
        continue;
      }

      closeList();
      if (!content.trim()) continue;
      const style = attr(descendants(child, 'pStyle')[0], 'val') ?? '';
      const level = headingLevel(style);
      html.push(level ? `<h${level}>${content}</h${level}>` : `<p>${content}</p>`);
    } else if (child.local === 'tbl') {
      closeList();
      html.push(tableToHtml(child));
    }
  }
  closeList();

  return html.join('\n');
}

function odtToHtml(buffer: Uint8Array): string {
  if (!looksLikeZip(buffer)) {
    throw new ToolError(
      'This file is not a valid .odt document.',
      'OpenDocument text files are ZIP packages. Re-save it as .odt and try again.',
    );
  }

  const pkg = unzipPackage(buffer);
  const part = pkg['content.xml'];
  if (!part) {
    throw new ToolError(
      'This .odt has no content.xml part.',
      'The file is corrupt or is not an OpenDocument text file.',
    );
  }

  const root = parseXml(decodeXmlPart(part));
  const body = descendants(root, 'body')[0] ?? root;
  const html: string[] = [];

  const walk = (el: XmlElement) => {
    for (const node of childElements(el)) {
      if (node.local === 'h') {
        const raw = parseInt(attr(node, 'outline-level') ?? '1', 10);
        const level = Math.min(Math.max(Number.isFinite(raw) ? raw : 1, 1), 6);
        const text = elementText(node).trim();
        if (text) html.push(`<h${level}>${escapeHtml(text)}</h${level}>`);
      } else if (node.local === 'p') {
        const text = elementText(node).trim();
        if (text) html.push(`<p>${escapeHtml(text)}</p>`);
      } else if (node.local === 'list') {
        html.push('<ul>');
        for (const item of childElements(node, 'list-item')) {
          const text = elementText(item).trim();
          if (text) html.push(`<li>${escapeHtml(text)}</li>`);
        }
        html.push('</ul>');
      } else {
        walk(node);
      }
    }
  };
  walk(body);

  return html.join('\n');
}

/** Turndown has no table support; emit a GFM pipe table instead of flattening cells. */
function addTableRule(turndown: TurndownService): void {
  turndown.addRule('table', {
    filter: 'table',
    replacement: (_content, node) => {
      const rows = Array.from((node as HTMLTableElement).rows).map((row) =>
        Array.from(row.cells).map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim()),
      );
      if (rows.length === 0) return '';

      const width = Math.max(...rows.map((row) => row.length));
      const line = (cells: string[]) =>
        `| ${Array.from({ length: width }, (_, i) => (cells[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
      const [head, ...rest] = rows;
      const divider = Array.from({ length: width }, () => '---');
      return `\n\n${[line(head ?? []), line(divider), ...rest.map(line)].join('\n')}\n\n`;
    },
  });
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const file = input.files?.[0];
  if (!file) {
    throw new ToolError('No file provided.', 'Choose a .docx, .odt, or .html file to convert.');
  }
  if (input.signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ToolError('File is too large.', 'The limit is 50 MB.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext !== 'docx' && ext !== 'odt' && ext !== 'html' && ext !== 'htm') {
    throw new ToolError(
      `Unsupported file type${ext ? ` ".${ext}"` : ''}.`,
      'Supported formats: .docx, .odt, .html, and .htm.',
    );
  }

  input.onProgress?.(0.2, `Reading ${file.name}`);
  const buffer = new Uint8Array(await file.arrayBuffer());
  if (input.signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  let html: string;
  try {
    if (ext === 'docx') html = docxToHtml(buffer);
    else if (ext === 'odt') html = odtToHtml(buffer);
    else html = decodeXmlPart(buffer);
  } catch (err) {
    if (err instanceof ToolError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new ToolError(`Could not convert "${file.name}": ${message}`);
  }

  input.onProgress?.(0.7, 'Converting to Markdown');
  const turndown = new TurndownService({
    headingStyle: o.headingStyle === 'setext' ? 'setext' : 'atx',
    bulletListMarker:
      o.bulletListMarker === '*' || o.bulletListMarker === '+' ? o.bulletListMarker : '-',
    codeBlockStyle: o.codeBlockStyle === 'indented' ? 'indented' : 'fenced',
  });
  addTableRule(turndown);

  const markdown = turndown.turndown(html).trim();
  const text = markdown ? `${markdown}\n` : '';
  const output: OutputFile = {
    filename: `${file.name.replace(/\.[^.]+$/, '')}.md`,
    blob: new Blob([text], { type: 'text/markdown' }),
  };

  input.onProgress?.(1, 'Complete');

  return {
    outputs: [output],
    stats: { characters: text.length },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
