/**
 * Markdown Studio: Markdown ⇄ HTML plus a heading table of contents.
 *
 * Turndown parses HTML with the browser DOM parser, which is why this stays on
 * the main thread (text tools already do) instead of a Web Worker.
 *
 * The HTML sanitiser drops script/style/iframe/object/embed elements, `on*`
 * event attributes and javascript:/vbscript:/data:text/html URLs. It is a
 * best-effort cleaner for HTML you intend to paste elsewhere — the workbench
 * always shows `output` as text, never parses it.
 */

import { marked } from 'marked';
import TurndownService from 'turndown';
import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './markdown-studio.meta';

const MODES = ['markdown-to-html', 'html-to-markdown', 'toc'] as const;
type Mode = (typeof MODES)[number];

const DROP_WITH_CONTENT = ['script', 'style', 'iframe', 'object'] as const;
const DROP_VOID = ['embed'] as const;
const URL_ATTR =
  /\s(?:href|src|xlink:href|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

function decodeUrlEntities(value: string): string {
  const codePoint = (n: number) => (n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => codePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec: string) => codePoint(Number(dec)))
    .replace(/&colon;?/gi, ':')
    .replace(/&(?:tab|newline);?/gi, '');
}

function isDangerousUrl(raw: string): boolean {
  const url = [...decodeUrlEntities(raw)]
    .filter((ch) => ch.charCodeAt(0) > 0x20)
    .join('')
    .toLowerCase();
  return /^(?:javascript|vbscript|data:text\/html|data:application\/xhtml)/.test(url);
}

export function sanitizeHtml(html: string): string {
  let out = html;
  for (const tag of DROP_WITH_CONTENT) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '');
    // A stray or self-closing opening tag left over from the pass above.
    out = out.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }
  for (const tag of DROP_VOID) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>`, 'gi'), '');
  }
  out = out.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(URL_ATTR, (match, dq: string, sq: string, bare: string) => {
    const value = dq ?? sq ?? bare ?? '';
    return isDangerousUrl(value) ? '' : match;
  });
  return out;
}

export function markdownToHtml(md: string): string {
  const html = marked.parse(md, { async: false, gfm: true }) as string;
  return sanitizeHtml(html);
}

export function htmlToMarkdown(html: string): string {
  const turndown = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
  });
  return turndown.turndown(html).trim();
}

export interface Heading {
  level: number;
  text: string;
  anchor: string;
}

/** Strip inline Markdown/HTML so the slug and the table show readable text. */
function cleanInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1')
    .trim();
}

/** GitHub-style heading slug: lowercase, drop punctuation, spaces → hyphens. */
export function headingSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function extractHeadings(md: string): Heading[] {
  const headings: Heading[] = [];
  const seen = new Map<string, number>();
  const lines = md.split(/\r?\n/);
  let fence: string | null = null;

  const push = (level: number, raw: string) => {
    const text = cleanInline(raw);
    if (!text) return;
    const base = headingSlug(text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    headings.push({ level, text, anchor: n === 0 ? base : `${base}-${n}` });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fenceMark = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMark) {
      const marker = fenceMark[1]!;
      if (fence === null) fence = marker[0]!;
      else if (marker[0] === fence) fence = null;
      continue;
    }
    if (fence) continue;

    const atx = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (atx) {
      push(atx[1]!.length, atx[2]!);
      continue;
    }

    const underline = lines[i + 1];
    if (underline && line.trim() && /^\s{0,3}(=+|-{2,})\s*$/.test(underline)) {
      push(underline.trimStart().startsWith('=') ? 1 : 2, line.trim());
      i++;
    }
  }
  return headings;
}

function markdownStats(md: string) {
  const images = md.match(/!\[[^\]]*\]\([^)]*\)/g) ?? [];
  const links = md.match(/(?<!!)\[[^\]]*\]\([^)]*\)/g) ?? [];
  return {
    words: (md.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length,
    links: links.length,
    images: images.length,
    headings: extractHeadings(md).length,
  };
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  const mode = String(o.mode) as Mode;
  if (!MODES.includes(mode)) {
    throw new ToolError(`Unknown mode "${mode}".`, `Use one of: ${MODES.join(', ')}.`);
  }
  if (!input.text.trim()) return { output: '' };

  if (mode === 'markdown-to-html') {
    return {
      output: markdownToHtml(input.text),
      render: 'code',
      language: 'html',
      stats: markdownStats(input.text),
    };
  }
  if (mode === 'html-to-markdown') {
    const md = htmlToMarkdown(input.text);
    return { output: md, render: 'code', language: 'markdown', stats: markdownStats(md) };
  }

  const headings = extractHeadings(input.text);
  return {
    output: JSON.stringify({
      headers: ['Level', 'Text', 'Anchor'],
      rows: headings.map((h) => [String(h.level), h.text, h.anchor]),
    }),
    render: 'table',
    stats: markdownStats(input.text),
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
