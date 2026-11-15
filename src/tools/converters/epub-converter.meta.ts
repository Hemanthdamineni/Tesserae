import type { ToolMeta } from '@/lib/types';
import { fflateCredit, pdfLibCredit } from './credits';

export const meta: ToolMeta = {
  id: 'epub-converter',
  name: 'EPUB Converter & Reader',
  category: 'converters',
  primary: true,
  summary:
    'Read EPUB ebooks, convert EPUB to PDF, and package documents into EPUB format on-device.',
  description:
    'Read EPUB files directly in your browser, convert EPUB ebooks into clean, printable PDF documents, or package text, markdown, and HTML files into standard EPUB ebooks. 100% private, on-device processing with zero server uploads.',
  keywords: [
    'epub to pdf',
    'pdf to epub',
    'epub reader',
    'ebook reader',
    'convert epub',
    'create epub',
    'mobi to epub',
    'azw3 to epub',
    'ebook studio',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: '.epub,.txt,.md,.markdown,.html,.htm,application/epub+zip,text/plain,text/markdown,text/html',
  multiple: false,
  options: [
    {
      key: 'mode',
      label: 'Operation Mode',
      type: 'select',
      default: 'epub-to-pdf',
      choices: [
        { value: 'epub-to-pdf', label: 'Convert EPUB to PDF' },
        { value: 'text-to-epub', label: 'Convert Document to EPUB' },
        { value: 'read', label: 'Inspect & Read Chapters' },
      ],
    },
    {
      key: 'pageSize',
      label: 'PDF Page Size',
      type: 'select',
      default: 'a4',
      choices: [
        { value: 'a4', label: 'A4' },
        { value: 'letter', label: 'Letter' },
      ],
    },
  ],
  examples: [
    {
      title: 'Convert EPUB ebook to PDF',
      input: 'book.epub',
    },
    {
      title: 'Convert Markdown to EPUB',
      input: 'manuscript.md',
    },
    {
      title: 'Read EPUB chapters on-device',
      input: 'novel.epub',
    },
  ],
  related: ['office-to-pdf', 'pdf-to-office', 'docx-to-markdown', 'pdf-editor'],
  credits: [pdfLibCredit, fflateCredit],
};
