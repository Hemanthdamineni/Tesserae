import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import {
  convertPdfToOffice,
  extractPdfLayout,
  generateDocx,
  generateXlsx,
  generatePptx,
  generateMarkdown,
  generateHtml,
  type ExtractedPage,
} from './pdf-to-office.core';

async function createSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([600, 800]);
  page.drawText('Quarterly Business Report', {
    x: 50,
    y: 720,
    size: 24,
    font: bold,
    color: rgb(0, 0, 0),
  });
  page.drawText('Executive Summary', {
    x: 50,
    y: 670,
    size: 16,
    font: bold,
    color: rgb(0.2, 0.2, 0.2),
  });
  page.drawText('Revenue increased by 18% during the recent fiscal quarter.', {
    x: 50,
    y: 640,
    size: 11,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText('Region       Sales       Profit', {
    x: 50,
    y: 600,
    size: 11,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText('North        120000      35000', {
    x: 50,
    y: 580,
    size: 11,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  return doc.save();
}

describe('pdf-to-office core engine', () => {
  it('converts PDF to Microsoft Word (.docx)', async () => {
    const pdfBytes = await createSamplePdf();
    const result = await convertPdfToOffice(pdfBytes, 'report.pdf', { targetFormat: 'docx' });

    expect(result.filename).toBe('report.docx');
    expect(result.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(result.bytes.byteLength).toBeGreaterThan(1000);

    const unzipped = unzipSync(result.bytes);
    expect(unzipped['[Content_Types].xml']).toBeDefined();
    expect(unzipped['word/document.xml']).toBeDefined();
    expect(unzipped['word/styles.xml']).toBeDefined();
  });

  it('converts PDF to Microsoft Excel (.xlsx)', async () => {
    const pdfBytes = await createSamplePdf();
    const result = await convertPdfToOffice(pdfBytes, 'financials.pdf', { targetFormat: 'xlsx' });

    expect(result.filename).toBe('financials.xlsx');
    expect(result.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(result.bytes.byteLength).toBeGreaterThan(1000);

    const wb = XLSX.read(result.bytes, { type: 'array' });
    expect(wb.SheetNames.length).toBeGreaterThanOrEqual(1);
  });

  it('converts PDF to Microsoft PowerPoint (.pptx)', async () => {
    const pdfBytes = await createSamplePdf();
    const result = await convertPdfToOffice(pdfBytes, 'slides.pdf', { targetFormat: 'pptx' });

    expect(result.filename).toBe('slides.pptx');
    expect(result.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
    expect(result.bytes.byteLength).toBeGreaterThan(1000);

    const unzipped = unzipSync(result.bytes);
    expect(unzipped['[Content_Types].xml']).toBeDefined();
    expect(unzipped['ppt/presentation.xml']).toBeDefined();
  });

  it('converts PDF to Markdown (.md)', async () => {
    const pdfBytes = await createSamplePdf();
    const result = await convertPdfToOffice(pdfBytes, 'document.pdf', { targetFormat: 'md' });

    expect(result.filename).toBe('document.md');
    expect(result.mimeType).toBe('text/markdown');
    const text = new TextDecoder().decode(result.bytes);
    expect(text.length).toBeGreaterThan(20);
  });

  it('converts PDF to HTML (.html)', async () => {
    const pdfBytes = await createSamplePdf();
    const result = await convertPdfToOffice(pdfBytes, 'document.pdf', { targetFormat: 'html' });

    expect(result.filename).toBe('document.html');
    expect(result.mimeType).toBe('text/html');
    const html = new TextDecoder().decode(result.bytes);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('</html>');
  });

  it('converts PDF to plain text (.txt)', async () => {
    const pdfBytes = await createSamplePdf();
    const result = await convertPdfToOffice(pdfBytes, 'document.pdf', { targetFormat: 'txt' });

    expect(result.filename).toBe('document.txt');
    expect(result.mimeType).toBe('text/plain');
    const txt = new TextDecoder().decode(result.bytes);
    expect(txt).toContain('--- Page 1 ---');
  });

  it('rejects instead of fabricating pages when text extraction fails', async () => {
    await expect(extractPdfLayout(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow(
      'Could not extract text from this PDF.',
    );
  });

  it('rejects a PDF with no text layer instead of writing an empty document', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    await expect(extractPdfLayout(await doc.save())).rejects.toThrow('This PDF has no text layer.');
  });

  it('generates generators directly with mock page blocks', () => {
    const samplePages: ExtractedPage[] = [
      {
        pageNumber: 1,
        width: 612,
        height: 792,
        blocks: [
          { type: 'heading', level: 1, text: 'Title Alpha' },
          { type: 'paragraph', text: 'Paragraph content.' },
          {
            type: 'table',
            table: [
              ['Header 1', 'Header 2'],
              ['Val 1', 'Val 2'],
            ],
          },
        ],
        rawText: 'Title Alpha\nParagraph content.',
      },
    ];

    const docx = generateDocx(samplePages);
    expect(docx.byteLength).toBeGreaterThan(500);

    const xlsx = generateXlsx(samplePages);
    expect(xlsx.byteLength).toBeGreaterThan(500);

    const pptx = generatePptx(samplePages);
    expect(pptx.byteLength).toBeGreaterThan(500);

    const md = generateMarkdown(samplePages);
    expect(md).toContain('# Title Alpha');
    expect(md).toContain('| Header 1 | Header 2 |');

    const html = generateHtml(samplePages);
    expect(html).toContain('<h1>Title Alpha</h1>');
    expect(html).toContain('<table border="1"');
  });
});
