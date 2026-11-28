import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  convertMarkdownToPdf,
  convertTxtToPdf,
  convertHtmlToPdf,
  convertRtfToPdf,
  convertSpreadsheetToPdf,
  convertOfficeToPdf,
} from './office-to-pdf.core';

describe('office-to-pdf.core', () => {
  it('converts markdown documents to PDF with headings and tables', async () => {
    const md = `# Document Title\n\nThis is a sample paragraph with text.\n\n- Item 1\n- Item 2\n\n| Name | Value |\n| --- | --- |\n| Alpha | 100 |\n| Beta | 200 |\n`;
    const result = await convertMarkdownToPdf(md);
    expect(result.pages).toBeGreaterThanOrEqual(1);
    expect(result.pdfBytes.length).toBeGreaterThan(500);
    // Check PDF magic header %PDF-
    const header = new TextDecoder('ascii').decode(result.pdfBytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });

  it('converts plain text to PDF with page wrapping', async () => {
    const text = 'Line 1 of plain text.\nLine 2 with more words.\n\nNew paragraph here.';
    const result = await convertTxtToPdf(text);
    expect(result.pages).toBe(1);
    expect(result.pdfBytes.length).toBeGreaterThan(400);
  });

  it('converts HTML content to clean PDF', async () => {
    const html =
      '<h1>HTML Heading</h1><p>Paragraph with <b>bold</b> text.</p><ul><li>First</li><li>Second</li></ul>';
    const result = await convertHtmlToPdf(html);
    expect(result.pages).toBe(1);
    expect(result.pdfBytes.length).toBeGreaterThan(400);
  });

  it('converts RTF text to PDF', async () => {
    const rtf =
      '{\\rtf1\\ansi\\deff0 {\\fonttbl{\\f0 Times New Roman;}}\\f0\\fs24 Hello RTF World!\\par Second line.}';
    const result = await convertRtfToPdf(rtf);
    expect(result.pages).toBe(1);
    expect(result.pdfBytes.length).toBeGreaterThan(400);
  });

  it('converts spreadsheets to formatted PDF tables', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Quarter', 'Revenue', 'Profit'],
      ['Q1', '$10,000', '$2,500'],
      ['Q2', '$15,000', '$4,000'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Financials');
    const xlsxBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const result = await convertSpreadsheetToPdf(xlsxBuffer);
    expect(result.pages).toBe(1);
    expect(result.pdfBytes.length).toBeGreaterThan(800);
  });

  it('rejects legacy binary Office formats with the supported list', async () => {
    const oleHeader = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    for (const name of ['contract.doc', 'deck.ppt', 'notes.pages']) {
      await expect(convertOfficeToPdf(oleHeader, name)).rejects.toThrow(/Unsupported file type/);
    }
    await expect(convertOfficeToPdf(oleHeader, 'contract.doc')).rejects.toThrow(
      /Supported: DOCX, XLSX, XLS, ODS, CSV, TSV, PPTX, ODT, RTF, Markdown, HTML/,
    );
  });

  it('rejects an .odt file that is not an OpenDocument package', async () => {
    const notAZip = new TextEncoder().encode('plain text, not a package');
    await expect(convertOfficeToPdf(notAZip, 'notes.odt')).rejects.toThrow(
      /not a valid OpenDocument package/i,
    );
  });

  it('dispatches office files by extension via convertOfficeToPdf', async () => {
    const textData = new TextEncoder().encode('# Test File\n\nContent');
    const result = await convertOfficeToPdf(textData, 'readme.md');
    expect(result.pages).toBe(1);
    expect(result.pdfBytes.length).toBeGreaterThan(500);
  });
});
