import type { ToolMeta } from '@/lib/types';
import { creditPdfLib, creditPdfJs, creditXlsx, creditFflate } from './credits';

export const meta: ToolMeta = {
  id: 'pdf-to-office',
  name: 'PDF to Office Converter',
  summary: 'Convert PDF documents into editable Word DOCX, Excel XLSX, PowerPoint PPTX, Markdown, HTML, and plain text.',
  description: `Convert PDF documents into editable office formats completely on-device.

Exports to Microsoft Word (.docx), Excel spreadsheets (.xlsx), PowerPoint presentations (.pptx), Markdown (.md), HTML (.html), and plain text (.txt) without uploading files to any external server.`,
  category: 'converters',
  tags: ['pdf', 'word', 'docx', 'excel', 'xlsx', 'powerpoint', 'pptx', 'markdown', 'html', 'office', 'converter'],
  primary: true,
  credits: [creditPdfLib, creditPdfJs, creditXlsx, creditFflate],
  options: [
    {
      key: 'targetFormat',
      type: 'select',
      label: 'Target Format',
      description: 'The editable document format to produce',
      default: 'docx',
      options: [
        { label: 'Word Document (.docx)', value: 'docx' },
        { label: 'Excel Spreadsheet (.xlsx)', value: 'xlsx' },
        { label: 'PowerPoint Slide Deck (.pptx)', value: 'pptx' },
        { label: 'Markdown Document (.md)', value: 'md' },
        { label: 'HTML Web Page (.html)', value: 'html' },
        { label: 'Plain Text (.txt)', value: 'txt' },
      ],
    },
    {
      key: 'tableDetection',
      type: 'boolean',
      label: 'Detect Tables',
      description: 'Detect aligned tabular rows and columns into native tables',
      default: true,
    },
    {
      key: 'pageBreaks',
      type: 'boolean',
      label: 'Include Page Breaks',
      description: 'Insert page breaks between original PDF pages',
      default: true,
    },
  ],
  accept: {
    'application/pdf': ['.pdf'],
  },
  privacy: {
    processing: 'on-device',
    storage: 'none',
  },
  related: ['pdf-extract-text', 'pdf-studio', 'pdf-compress', 'docx-to-markdown'],
  examples: [
    {
      title: 'Convert PDF report to editable Word document',
      description: 'Extracts formatted headings and body text into a clean DOCX file.',
      options: { targetFormat: 'docx', tableDetection: true, pageBreaks: true },
    },
    {
      title: 'Export financial PDF tables to Excel workbook',
      description: 'Parses tabular numbers and headers into editable spreadsheet columns.',
      options: { targetFormat: 'xlsx', tableDetection: true },
    },
    {
      title: 'Convert presentation PDF into PowerPoint slides',
      description: 'Builds slide pages with extracted headers and presentation bullets.',
      options: { targetFormat: 'pptx', pageBreaks: true },
    },
  ],
};
