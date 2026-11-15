/**
 * Pure, worker-safe document to PDF conversion engine.
 *
 * Converts Microsoft Office documents (DOCX, XLSX, PPTX), OpenDocument formats
 * (ODT, ODS, ODP), RTF, Markdown, plain text, and HTML into standardized PDF files
 * completely in-memory using pdf-lib, SheetJS, marked, and OOXML XML parsing.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { marked } from 'marked';
import * as XLSX from 'xlsx';
import {
  descendants,
  elementText,
  looksLikeZip,
  parseXml,
  unzipPackage,
} from './ooxml';

export interface OfficeToPdfOptions {
  pageSize?: 'a4' | 'letter' | 'legal';
  orientation?: 'portrait' | 'landscape';
  pageNumbers?: boolean;
  margin?: number;
}

const PAGE_SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612.0, 792.0],
  legal: [612.0, 1008.0],
};

function getPageDimensions(options?: OfficeToPdfOptions): [number, number] {
  const sizeKey = options?.pageSize || 'a4';
  const size = PAGE_SIZES[sizeKey] || PAGE_SIZES['a4'] || [595.28, 841.89];
  const [w, h] = size;
  return options?.orientation === 'landscape' ? [h, w] : [w, h];
}

class PdfBuilder {
  doc!: PDFDocument;
  regularFont!: PDFFont;
  boldFont!: PDFFont;
  monoFont!: PDFFont;
  pageWidth: number;
  pageHeight: number;
  margin: number;
  contentWidth: number;
  currentPage!: PDFPage;
  currentY: number = 0;
  options: OfficeToPdfOptions;

  private constructor(options: OfficeToPdfOptions = {}) {
    this.options = options;
    const [w, h] = getPageDimensions(options);
    this.pageWidth = w;
    this.pageHeight = h;
    this.margin = options.margin ?? 40;
    this.contentWidth = this.pageWidth - this.margin * 2;
  }

  static async init(options: OfficeToPdfOptions = {}): Promise<PdfBuilder> {
    const builder = new PdfBuilder(options);
    builder.doc = await PDFDocument.create();
    builder.regularFont = await builder.doc.embedFont(StandardFonts.Helvetica);
    builder.boldFont = await builder.doc.embedFont(StandardFonts.HelveticaBold);
    builder.monoFont = await builder.doc.embedFont(StandardFonts.Courier);
    builder.newPage();
    return builder;
  }

  newPage(): PDFPage {
    this.currentPage = this.doc.addPage([this.pageWidth, this.pageHeight]);
    this.currentY = this.pageHeight - this.margin;
    return this.currentPage;
  }

  ensureSpace(needed: number) {
    if (this.currentY - needed < this.margin) {
      this.newPage();
    }
  }

  drawTextLine(
    text: string,
    fontSize: number,
    font: PDFFont,
    color = rgb(0.1, 0.1, 0.1),
    indent = 0,
  ) {
    this.ensureSpace(fontSize * 1.3);
    this.currentPage.drawText(text, {
      x: this.margin + indent,
      y: this.currentY - fontSize,
      size: fontSize,
      font,
      color,
    });
    this.currentY -= fontSize * 1.35;
  }

  wrapAndDraw(
    text: string,
    fontSize: number,
    font: PDFFont,
    color = rgb(0.1, 0.1, 0.1),
    indent = 0,
  ) {
    const maxWidth = this.contentWidth - indent;
    const words = text.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      const width = font.widthOfTextAtSize(candidate, fontSize);
      if (width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          this.drawTextLine(currentLine, fontSize, font, color, indent);
        }
        currentLine = word;
      }
    }
    if (currentLine) {
      this.drawTextLine(currentLine, fontSize, font, color, indent);
    }
    this.currentY -= 4; // Paragraph spacing
  }

  drawTable(headers: string[], rows: string[][]) {
    const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 1);
    const colWidth = this.contentWidth / colCount;
    const rowHeight = 20;

    // Table Header
    this.ensureSpace(rowHeight * 2);
    this.currentPage.drawRectangle({
      x: this.margin,
      y: this.currentY - rowHeight,
      width: this.contentWidth,
      height: rowHeight,
      color: rgb(0.92, 0.94, 0.96),
      borderColor: rgb(0.7, 0.75, 0.8),
      borderWidth: 0.5,
    });

    for (let i = 0; i < colCount; i++) {
      const headerText = headers[i] || '';
      const cellX = this.margin + i * colWidth + 4;
      this.currentPage.drawText(headerText.slice(0, Math.floor(colWidth / 6)), {
        x: cellX,
        y: this.currentY - rowHeight + 5,
        size: 9,
        font: this.boldFont,
        color: rgb(0.15, 0.2, 0.25),
      });
    }
    this.currentY -= rowHeight;

    // Table Rows
    for (let r = 0; r < rows.length; r++) {
      this.ensureSpace(rowHeight);
      const isAlt = r % 2 === 1;
      if (isAlt) {
        this.currentPage.drawRectangle({
          x: this.margin,
          y: this.currentY - rowHeight,
          width: this.contentWidth,
          height: rowHeight,
          color: rgb(0.97, 0.98, 0.99),
          borderColor: rgb(0.85, 0.85, 0.85),
          borderWidth: 0.25,
        });
      }
      const row = rows[r] || [];
      for (let c = 0; c < colCount; c++) {
        const cellText = String(row[c] ?? '').trim();
        const cellX = this.margin + c * colWidth + 4;
        this.currentPage.drawText(cellText.slice(0, Math.floor(colWidth / 5.5)), {
          x: cellX,
          y: this.currentY - rowHeight + 5,
          size: 8.5,
          font: this.regularFont,
          color: rgb(0.2, 0.2, 0.2),
        });
      }
      this.currentY -= rowHeight;
    }
    this.currentY -= 8;
  }

  async build(): Promise<{ pdfBytes: Uint8Array; pages: number }> {
    if (this.options.pageNumbers !== false) {
      const totalPages = this.doc.getPageCount();
      for (let i = 0; i < totalPages; i++) {
        const page = this.doc.getPage(i);
        const text = `Page ${i + 1} of ${totalPages}`;
        const textSize = 8;
        const textWidth = this.regularFont.widthOfTextAtSize(text, textSize);
        page.drawText(text, {
          x: (this.pageWidth - textWidth) / 2,
          y: 20,
          size: textSize,
          font: this.regularFont,
          color: rgb(0.5, 0.5, 0.5),
        });
      }
    }
    const pdfBytes = await this.doc.save();
    return { pdfBytes, pages: this.doc.getPageCount() };
  }
}

/* -------------------------------------------------------------------------- */
/*  Converters                                                                */
/* -------------------------------------------------------------------------- */

export async function convertMarkdownToPdf(
  markdownText: string,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  const builder = await PdfBuilder.init(options);
  const tokens = marked.lexer(markdownText);

  for (const token of tokens) {
    if (token.type === 'heading') {
      const size = Math.max(22 - token.depth * 2, 12);
      builder.currentY -= 6;
      builder.wrapAndDraw(token.text, size, builder.boldFont, rgb(0.1, 0.15, 0.2));
    } else if (token.type === 'paragraph') {
      builder.wrapAndDraw(token.text, 10.5, builder.regularFont);
    } else if (token.type === 'list') {
      for (let i = 0; i < token.items.length; i++) {
        const item = token.items[i];
        const bullet = token.ordered ? `${i + 1}.` : '•';
        builder.wrapAndDraw(`${bullet} ${item.text}`, 10, builder.regularFont, undefined, 16);
      }
    } else if (token.type === 'code') {
      builder.ensureSpace(40);
      const lines = token.text.split('\n');
      for (const line of lines) {
        builder.drawTextLine(line, 9, builder.monoFont, rgb(0.2, 0.2, 0.3), 12);
      }
      builder.currentY -= 4;
    } else if (token.type === 'table') {
      const headers = (token as { header: { text: string }[] }).header.map((h) => h.text);
      const rows = (token as { rows: { text: string }[][] }).rows.map((r) => r.map((c) => c.text));
      builder.drawTable(headers, rows);
    } else if (token.type === 'space') {
      builder.currentY -= 4;
    }
  }

  return builder.build();
}

export async function convertSpreadsheetToPdf(
  buffer: Uint8Array,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const builder = await PdfBuilder.init({ ...options, orientation: options?.orientation ?? 'landscape' });

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;
    const rawData = XLSX.utils.sheet_to_json<string[]>(worksheet, { header: 1, defval: '' });
    if (!rawData || rawData.length === 0) continue;

    builder.drawTextLine(sheetName, 14, builder.boldFont, rgb(0.1, 0.3, 0.5));
    builder.currentY -= 4;

    const headers = (rawData[0] || []).map((h) => String(h ?? '').trim());
    const rows = rawData.slice(1).map((r) => r.map((c) => String(c ?? '').trim()));
    builder.drawTable(headers, rows);
    builder.currentY -= 12;
  }

  return builder.build();
}

export async function convertDocxToPdf(
  buffer: Uint8Array,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  if (!looksLikeZip(buffer)) {
    throw new Error('Invalid Word document: File is not a valid OOXML package.');
  }

  const pkg = unzipPackage(buffer);
  const docPart = pkg['word/document.xml'];
  if (!docPart) {
    throw new Error('Invalid Word document: Missing word/document.xml part.');
  }

  const xmlText = new TextDecoder('utf-8').decode(docPart);
  const root = parseXml(xmlText);
  const builder = await PdfBuilder.init(options);

  const body = descendants(root, 'body')[0];
  if (!body) {
    throw new Error('Word document contains no body element.');
  }

  for (const child of body.children) {
    if (child.type !== 'element') continue;

    if (child.local === 'p') {
      const text = elementText(child).trim();
      if (!text) {
        builder.currentY -= 6;
        continue;
      }
      const pStyle = descendants(child, 'pStyle')[0]?.attrs?.['w:val'] || '';
      const headingMatch = /heading\s*(\d)/i.exec(pStyle);
      const isTitle = /title/i.test(pStyle);
      const isBold = descendants(child, 'b').length > 0;

      if (headingMatch || isTitle) {
        const level = headingMatch?.[1] ? parseInt(headingMatch[1], 10) : 1;
        const size = Math.max(20 - level * 2, 12);
        builder.currentY -= 4;
        builder.wrapAndDraw(text, size, builder.boldFont, rgb(0.1, 0.15, 0.25));
      } else {
        const font = isBold ? builder.boldFont : builder.regularFont;
        builder.wrapAndDraw(text, 10.5, font);
      }
    } else if (child.local === 'tbl') {
      const trs = descendants(child, 'tr');
      const tableData: string[][] = [];
      for (const tr of trs) {
        const tcs = descendants(tr, 'tc');
        const rowCells = tcs.map((tc) => elementText(tc).trim());
        tableData.push(rowCells);
      }
      if (tableData.length > 0) {
        const headers = tableData[0] || [];
        const rows = tableData.slice(1);
        builder.drawTable(headers, rows);
      }
    }
  }

  return builder.build();
}

export async function convertPptxToPdf(
  buffer: Uint8Array,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  if (!looksLikeZip(buffer)) {
    throw new Error('Invalid PowerPoint document: File is not a valid OOXML package.');
  }

  const pkg = unzipPackage(buffer);
  const slideEntries = Object.keys(pkg).filter((name) =>
    /^ppt\/slides\/slide\d+\.xml$/i.test(name),
  );

  slideEntries.sort((a, b) => {
    const numA = parseInt(a.replace(/[^0-9]/g, ''), 10) || 0;
    const numB = parseInt(b.replace(/[^0-9]/g, ''), 10) || 0;
    return numA - numB;
  });

  if (slideEntries.length === 0) {
    throw new Error('PowerPoint presentation contains no readable slides.');
  }

  const builder = await PdfBuilder.init({ ...options, orientation: 'landscape' });

  for (let idx = 0; idx < slideEntries.length; idx++) {
    if (idx > 0) {
      builder.newPage();
    }
    const entryName = slideEntries[idx];
    if (!entryName) continue;
    const fileBytes = pkg[entryName];
    if (!fileBytes) continue;
    const xmlText = new TextDecoder('utf-8').decode(fileBytes);
    const root = parseXml(xmlText);

    // Slide Header
    builder.drawTextLine(`Slide ${idx + 1}`, 11, builder.boldFont, rgb(0.4, 0.45, 0.5));
    builder.currentY -= 6;

    const paragraphs = descendants(root, 'p');
    for (const p of paragraphs) {
      const text = elementText(p).trim();
      if (!text) continue;

      const isLarge = /title/i.test(p.attrs?.['type'] || '');
      if (isLarge || builder.currentY > builder.pageHeight - builder.margin - 50) {
        builder.wrapAndDraw(text, 18, builder.boldFont, rgb(0.1, 0.2, 0.35));
        builder.currentY -= 6;
      } else {
        builder.wrapAndDraw(`•  ${text}`, 11, builder.regularFont, undefined, 16);
      }
    }
  }

  return builder.build();
}

export async function convertTxtToPdf(
  text: string,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  const builder = await PdfBuilder.init(options);
  const paragraphs = text.split(/\r?\n\r?\n/);

  for (const para of paragraphs) {
    const lines = para.split(/\r?\n/);
    for (const line of lines) {
      builder.wrapAndDraw(line, 10, builder.regularFont);
    }
    builder.currentY -= 4;
  }

  return builder.build();
}

export async function convertHtmlToPdf(
  html: string,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  // Strip script/style blocks and convert common tags to markdown equivalents
  let text = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  return convertMarkdownToPdf(text, options);
}

export async function convertRtfToPdf(
  rtf: string,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  // Pure RTF plain text extraction
  let plain = rtf
    .replace(/\\par[d]?\b/g, '\n')
    .replace(/\\tab\b/g, '\t')
    .replace(/\\[a-z0-9-]+\b ?/gi, '')
    .replace(/[{}]/g, '')
    .trim();

  return convertTxtToPdf(plain, options);
}

export async function convertOfficeToPdf(
  fileBuffer: Uint8Array,
  fileName: string,
  options?: OfficeToPdfOptions,
): Promise<{ pdfBytes: Uint8Array; pages: number }> {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  if (ext === 'docx') {
    return convertDocxToPdf(fileBuffer, options);
  }
  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv' || ext === 'tsv' || ext === 'ods') {
    return convertSpreadsheetToPdf(fileBuffer, options);
  }
  if (ext === 'pptx') {
    return convertPptxToPdf(fileBuffer, options);
  }
  if (ext === 'md' || ext === 'markdown') {
    const text = new TextDecoder('utf-8').decode(fileBuffer);
    return convertMarkdownToPdf(text, options);
  }
  if (ext === 'html' || ext === 'htm') {
    const text = new TextDecoder('utf-8').decode(fileBuffer);
    return convertHtmlToPdf(text, options);
  }
  if (ext === 'rtf') {
    const text = new TextDecoder('utf-8').decode(fileBuffer);
    return convertRtfToPdf(text, options);
  }
  if (ext === 'txt') {
    const text = new TextDecoder('utf-8').decode(fileBuffer);
    return convertTxtToPdf(text, options);
  }
  if (ext === 'odt') {
    // OpenDocument Text extraction
    if (looksLikeZip(fileBuffer)) {
      const pkg = unzipPackage(fileBuffer);
      const contentXml = pkg['content.xml'];
      if (contentXml) {
        const text = new TextDecoder('utf-8').decode(contentXml);
        const root = parseXml(text);
        const builder = await PdfBuilder.init(options);
        const paragraphs = descendants(root, 'p');
        for (const p of paragraphs) {
          const pText = elementText(p).trim();
          if (pText) builder.wrapAndDraw(pText, 10.5, builder.regularFont);
        }
        return builder.build();
      }
    }
  }

  // Fallback as plain text
  try {
    const text = new TextDecoder('utf-8').decode(fileBuffer);
    return convertTxtToPdf(text, options);
  } catch {
    throw new Error(`Unsupported document format .${ext}`);
  }
}
