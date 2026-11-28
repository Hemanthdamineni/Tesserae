import type { ToolMeta } from '@/lib/types';
import { fflateCredit, markedCredit, pdfLibCredit, xlsxCredit } from './credits';

export const meta: ToolMeta = {
  id: 'office-to-pdf',
  name: 'Office to PDF',
  category: 'converters',
  primary: true,
  summary:
    'Convert Word (DOCX), Excel (XLSX/XLS/ODS), PowerPoint (PPTX), ODT, RTF, Markdown, and HTML files to PDF on-device.',
  description:
    'Turn DOCX, XLSX, XLS, ODS, PPTX, ODT, RTF, Markdown, HTML, and plain-text files into searchable PDFs entirely inside your browser. Text, headings, lists, and tables are laid out structurally; the original page layout, images, fonts, and styling are not reproduced.',
  keywords: [
    'office to pdf',
    'word to pdf',
    'excel to pdf',
    'powerpoint to pdf',
    'docx to pdf',
    'xlsx to pdf',
    'pptx to pdf',
    'odt to pdf',
    'markdown to pdf',
    'html to pdf',
    'rtf to pdf',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept:
    '.docx,.xlsx,.xls,.ods,.csv,.tsv,.pptx,.odt,.rtf,.txt,.md,.markdown,.html,.htm,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.spreadsheet,text/csv,text/tab-separated-values,text/plain,text/markdown,text/html',
  multiple: true,
  options: [
    {
      key: 'pageSize',
      label: 'Page Size',
      type: 'select',
      default: 'a4',
      choices: [
        { value: 'a4', label: 'A4 (210 x 297 mm)' },
        { value: 'letter', label: 'Letter (8.5 x 11 in)' },
        { value: 'legal', label: 'Legal (8.5 x 14 in)' },
      ],
    },
    {
      key: 'orientation',
      label: 'Orientation',
      type: 'select',
      default: 'portrait',
      choices: [
        { value: 'portrait', label: 'Portrait' },
        { value: 'landscape', label: 'Landscape' },
      ],
    },
    {
      key: 'pageNumbers',
      label: 'Include Page Numbers',
      type: 'boolean',
      default: true,
    },
  ],
  related: ['pdf-studio', 'pdf-image-convert', 'pdf-compress', 'pdf-editor'],
  credits: [markedCredit, xlsxCredit, pdfLibCredit, fflateCredit],
};
