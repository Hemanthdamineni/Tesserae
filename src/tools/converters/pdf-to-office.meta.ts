import type { ToolMeta } from '@/lib/types';
import { fflateCredit, pdfjsCredit, pdfLibCredit, xlsxCredit } from './credits';

export const meta: ToolMeta = {
  id: 'pdf-to-office',
  name: 'PDF to Office Converter',
  summary:
    'Convert PDF documents into editable Word DOCX, Excel XLSX, PowerPoint PPTX, Markdown, HTML, and plain text.',
  description: `Convert PDF documents into editable office formats completely on-device.

Exports to Microsoft Word (.docx), Excel spreadsheets (.xlsx), PowerPoint presentations (.pptx), Markdown (.md), HTML (.html), and plain text (.txt) without uploading files to any external server.`,
  category: 'converters',
  keywords: [
    'pdf',
    'word',
    'docx',
    'excel',
    'xlsx',
    'powerpoint',
    'pptx',
    'markdown',
    'html',
    'office',
    'converter',
  ],
  primary: true,
  input: 'file',
  accept: '.pdf,application/pdf',
  credits: [pdfLibCredit, pdfjsCredit, xlsxCredit, fflateCredit],
  options: [
    {
      key: 'targetFormat',
      type: 'select',
      label: 'Target Format',
      help: 'The editable document format to produce',
      default: 'docx',
      choices: [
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
      help: 'Detect aligned tabular rows and columns into native tables',
      default: true,
    },
    {
      key: 'pageBreaks',
      type: 'boolean',
      label: 'Include Page Breaks',
      help: 'Insert page breaks between original PDF pages',
      default: true,
    },
  ],
  privacy: {
    processing: 'on-device',
    network: 'none',
    offline: true,
  },
  related: ['pdf-extract-text', 'pdf-studio', 'pdf-compress'],
  examples: [
    {
      title: 'Convert PDF report to editable Word document',
      options: { targetFormat: 'docx', tableDetection: true, pageBreaks: true },
    },
    {
      title: 'Export financial PDF tables to Excel workbook',
      options: { targetFormat: 'xlsx', tableDetection: true },
    },
    {
      title: 'Convert presentation PDF into PowerPoint slides',
      options: { targetFormat: 'pptx', pageBreaks: true },
    },
  ],
};
