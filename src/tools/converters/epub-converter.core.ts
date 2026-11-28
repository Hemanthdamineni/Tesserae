/**
 * Pure, worker-safe EPUB reading and conversion engine.
 *
 * Implements EPUB 2/3 reading, EPUB to PDF compilation, and document/markdown to EPUB
 * packaging completely in-memory using fflate and pdf-lib. Zero server dependencies.
 */

import { unzipSync, zipSync, strToU8 } from 'fflate';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { ToolError } from '@/lib/types';

export interface EpubChapter {
  id: string;
  title: string;
  href: string;
  text: string;
  html?: string;
}

export interface EpubMetadata {
  title: string;
  author: string;
  language: string;
  identifier?: string;
  publisher?: string;
  description?: string;
}

export interface ParsedEpub {
  metadata: EpubMetadata;
  chapters: EpubChapter[];
  totalWords: number;
}

/* -------------------------------------------------------------------------- */
/*  Helper: Simple XML parser for EPUB containers & manifests                */
/* -------------------------------------------------------------------------- */

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function extractTagContent(xml: string, tagName: string): string | null {
  const reg = new RegExp(`<(${tagName}|[a-zA-Z0-9]+:${tagName})[^>]*>([\\s\\S]*?)<\\/\\1>`, 'i');
  const match = reg.exec(xml);
  if (!match || !match[2]) return null;
  return decodeEntities(match[2].trim());
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* -------------------------------------------------------------------------- */
/*  EPUB Parsing                                                              */
/* -------------------------------------------------------------------------- */

export function parseEpub(bytes: Uint8Array): ParsedEpub {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch (err) {
    throw new ToolError('Invalid EPUB archive: unable to decompress package.', 'corrupt');
  }

  // 1. Locate rootfile from META-INF/container.xml
  const containerBytes = files['META-INF/container.xml'] || files['meta-inf/container.xml'];
  if (!containerBytes) {
    throw new ToolError('Invalid EPUB: META-INF/container.xml missing.', 'format');
  }

  const containerXml = new TextDecoder().decode(containerBytes);
  const rootfileMatch = /full-path\s*=\s*["']([^"']+)["']/i.exec(containerXml);
  if (!rootfileMatch || !rootfileMatch[1]) {
    throw new ToolError('Invalid EPUB: OPF rootfile path not declared in container.xml.', 'format');
  }

  const opfPath = rootfileMatch[1];
  const opfBytes = files[opfPath];
  if (!opfBytes) {
    throw new ToolError(`Invalid EPUB: OPF package file not found at ${opfPath}.`, 'format');
  }

  const opfXml = new TextDecoder().decode(opfBytes);
  const basePath = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

  // Extract Metadata
  const metadata: EpubMetadata = {
    title: extractTagContent(opfXml, 'title') || 'Untitled Book',
    author: extractTagContent(opfXml, 'creator') || 'Unknown Author',
    language: extractTagContent(opfXml, 'language') || 'en',
    identifier: extractTagContent(opfXml, 'identifier') || undefined,
    publisher: extractTagContent(opfXml, 'publisher') || undefined,
    description: extractTagContent(opfXml, 'description') || undefined,
  };

  // Extract Manifest items: id -> href
  const manifest: Record<string, string> = {};
  const itemRegex =
    /<item\s+[^>]*id\s*=\s*["']([^"']+)["'][^>]*href\s*=\s*["']([^"']+)["'][^>]*\/?>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
    if (itemMatch[1] && itemMatch[2]) {
      manifest[itemMatch[1]] = itemMatch[2];
    }
  }
  // Try inverse attribute order if none found
  if (Object.keys(manifest).length === 0) {
    const itemRegexAlt =
      /<item\s+[^>]*href\s*=\s*["']([^"']+)["'][^>]*id\s*=\s*["']([^"']+)["'][^>]*\/?>/gi;
    while ((itemMatch = itemRegexAlt.exec(opfXml)) !== null) {
      if (itemMatch[1] && itemMatch[2]) {
        manifest[itemMatch[2]] = itemMatch[1];
      }
    }
  }

  // Extract Spine order
  const spineIds: string[] = [];
  const itemrefRegex = /<itemref\s+[^>]*idref\s*=\s*["']([^"']+)["'][^>]*\/?>/gi;
  let spineMatch: RegExpExecArray | null;
  while ((spineMatch = itemrefRegex.exec(opfXml)) !== null) {
    if (spineMatch[1]) {
      spineIds.push(spineMatch[1]);
    }
  }

  const chapters: EpubChapter[] = [];
  let totalWords = 0;

  for (const id of spineIds) {
    const href = manifest[id];
    if (!href) continue;

    // Resolve relative path
    const cleanHref = href.split('#')[0] ?? '';
    const fullHref = basePath + decodeURIComponent(cleanHref);
    const chapterBytes = files[fullHref] || files[fullHref.toLowerCase()];
    if (!chapterBytes) continue;

    const htmlContent = new TextDecoder().decode(chapterBytes);
    const chapterTitle =
      extractTagContent(htmlContent, 'h1') ||
      extractTagContent(htmlContent, 'h2') ||
      extractTagContent(htmlContent, 'title') ||
      `Chapter ${chapters.length + 1}`;
    const text = stripHtml(htmlContent);
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    totalWords += words;

    chapters.push({
      id,
      title: chapterTitle,
      href,
      text,
      html: htmlContent,
    });
  }

  return {
    metadata,
    chapters,
    totalWords,
  };
}

/* -------------------------------------------------------------------------- */
/*  EPUB to PDF Conversion                                                    */
/* -------------------------------------------------------------------------- */

export async function epubToPdf(
  epubBytes: Uint8Array,
  options?: { pageSize?: 'a4' | 'letter'; margin?: number },
): Promise<Uint8Array> {
  const epub = parseEpub(epubBytes);
  const pdfDoc = await PDFDocument.create();

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const isLetter = options?.pageSize === 'letter';
  const width = isLetter ? 612 : 595.28;
  const height = isLetter ? 792 : 841.89;
  const margin = options?.margin ?? 50;
  const contentWidth = width - margin * 2;

  // 1. Cover / Title Page
  const titlePage = pdfDoc.addPage([width, height]);
  let y = height - 180;

  titlePage.drawText(epub.metadata.title, {
    x: margin,
    y,
    size: 26,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
    maxWidth: contentWidth,
  });

  y -= 45;
  titlePage.drawText(`By ${epub.metadata.author}`, {
    x: margin,
    y,
    size: 15,
    font: fontOblique,
    color: rgb(0.3, 0.3, 0.3),
  });

  function wrapText(text: string, f: PDFFont, size: number, maxW: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let curLine = '';

    for (const w of words) {
      const candidate = curLine ? `${curLine} ${w}` : w;
      const wWidth = f.widthOfTextAtSize(candidate, size);
      if (wWidth <= maxW) {
        curLine = candidate;
      } else {
        if (curLine) lines.push(curLine);
        curLine = w;
      }
    }
    if (curLine) lines.push(curLine);
    return lines;
  }

  if (epub.metadata.description) {
    y -= 50;
    const descLines = wrapText(epub.metadata.description, font, 11, contentWidth);
    for (const line of descLines.slice(0, 8)) {
      titlePage.drawText(line, {
        x: margin,
        y,
        size: 11,
        font,
        color: rgb(0.4, 0.4, 0.4),
      });
      y -= 16;
    }
  }

  // 2. Chapters
  let currentPage: PDFPage = titlePage;
  let currentY = 0;

  const startNewPage = () => {
    currentPage = pdfDoc.addPage([width, height]);
    currentY = height - margin;
    return currentPage;
  };

  for (const ch of epub.chapters) {
    startNewPage();

    // Chapter Header
    currentPage.drawText(ch.title, {
      x: margin,
      y: currentY,
      size: 18,
      font: fontBold,
      color: rgb(0.15, 0.2, 0.3),
      maxWidth: contentWidth,
    });
    currentY -= 32;

    // Paragraphs
    const paragraphs = ch.text.split(/\n+/).filter((p) => p.trim().length > 0);
    for (const para of paragraphs) {
      const lines = wrapText(para, font, 10.5, contentWidth);
      for (const line of lines) {
        if (currentY < margin + 20) {
          startNewPage();
        }
        currentPage.drawText(line, {
          x: margin,
          y: currentY,
          size: 10.5,
          font,
          color: rgb(0.12, 0.12, 0.12),
        });
        currentY -= 15;
      }
      currentY -= 8; // spacing between paragraphs
    }
  }

  return await pdfDoc.save();
}

/* -------------------------------------------------------------------------- */
/*  Create / Package EPUB                                                     */
/* -------------------------------------------------------------------------- */

export function createEpub(input: {
  title: string;
  author?: string;
  language?: string;
  chapters: Array<{ title: string; content: string }>;
}): Uint8Array {
  const title = input.title || 'Untitled Document';
  const author = input.author || 'Author';
  const lang = input.language || 'en';
  const bookId = `urn:uuid:${Math.random().toString(36).substring(2, 12)}`;

  const files: Record<string, Uint8Array> = {};

  // 1. mimetype (Must be first and uncompressed)
  files['mimetype'] = strToU8('application/epub+zip');

  // 2. META-INF/container.xml
  files['META-INF/container.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`);

  // 3. Chapters (OEBPS/chapter_N.xhtml)
  const manifestItems: string[] = [];
  const spineItems: string[] = [];
  const navPoints: string[] = [];

  input.chapters.forEach((ch, idx) => {
    const chId = `ch${idx + 1}`;
    const filename = `chapter_${idx + 1}.xhtml`;

    manifestItems.push(
      `<item id="${chId}" href="${filename}" media-type="application/xhtml+xml"/>`,
    );
    spineItems.push(`<itemref idref="${chId}"/>`);
    navPoints.push(`
    <navPoint id="np_${idx + 1}" playOrder="${idx + 1}">
      <navLabel><text>${escapeXml(ch.title)}</text></navLabel>
      <content src="${filename}"/>
    </navPoint>`);

    const paragraphsHtml = ch.content
      .split(/\n\n+/)
      .map((p) => `<p>${escapeXml(p.trim())}</p>`)
      .join('\n');

    files[`OEBPS/${filename}`] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${lang}">
<head>
  <title>${escapeXml(ch.title)}</title>
  <style type="text/css">
    body { font-family: sans-serif; line-height: 1.6; margin: 1.5em; }
    h1 { color: #222; border-bottom: 1px solid #ccc; padding-bottom: 0.3em; }
    p { margin-bottom: 1em; text-align: justify; }
  </style>
</head>
<body>
  <h1>${escapeXml(ch.title)}</h1>
  ${paragraphsHtml}
</body>
</html>`);
  });

  // 4. OEBPS/toc.ncx
  files['OEBPS/toc.ncx'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookId}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>${navPoints.join('')}
  </navMap>
</ncx>`);

  // 5. OEBPS/content.opf
  files['OEBPS/content.opf'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookID" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator opf:role="aut">${escapeXml(author)}</dc:creator>
    <dc:language>${lang}</dc:language>
    <dc:identifier id="BookID">${bookId}</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spineItems.join('\n    ')}
  </spine>
</package>`);

  return zipSync(files);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
