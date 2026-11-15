import type { ToolMeta } from '@/lib/types';
import { fflateCredit, markedCredit, pdfLibCredit, xlsxCredit } from './credits';

export const meta: ToolMeta = {
  id: 'office-to-pdf',
  name: 'Office to PDF',
  category: 'converters',
  primary: true,
  summary:
    'Convert Word, Excel, PowerPoint, ODT, RTF, Markdown, and HTML documents to PDF on-device.',
  description:
    'Convert Microsoft Office files (DOCX, XLSX, PPTX), OpenDocument formats (ODT, ODS, ODP), RTF, Markdown, plain text, and HTML documents into clean, searchable PDF files entirely inside your browser.',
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
    '.docx,.doc,.xlsx,.xls,.pptx,.ppt,.odt,.ods,.odp,.rtf,.txt,.md,.html,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown,text/html',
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
  related: ['docx-to-markdown', 'pdf-studio', 'images-to-pdf', 'pdf-compress', 'pdf-editor'],
  credits: [markedCredit, xlsxCredit, pdfLibCredit, fflateCredit],
};
