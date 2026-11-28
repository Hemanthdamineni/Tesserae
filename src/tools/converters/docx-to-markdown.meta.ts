import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'docx-to-markdown',
  name: 'DOCX to Markdown',
  category: 'converters',
  status: 'beta',
  // Turndown parses HTML with the browser DOM parser, which a Web Worker lacks.
  worker: false,
  summary:
    'Convert Word .docx, ODT, and HTML files to Markdown in your browser — headings, lists, and tables.',
  description:
    'Turn a Word document (.docx), an OpenDocument text file (.odt), or an HTML page into Markdown. Headings, lists, tables, and basic emphasis are preserved approximately — this is a structural conversion, not a pixel-perfect copy of the original layout.',
  keywords: [
    'docx to markdown',
    'word to markdown',
    'odt to markdown',
    'html to markdown',
    'docx to md',
    'convert word document',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept:
    '.docx,.odt,.html,.htm,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,text/html',
  options: [
    {
      key: 'headingStyle',
      label: 'Heading Style',
      type: 'select',
      default: 'atx',
      choices: [
        { value: 'atx', label: 'ATX (# Heading)' },
        { value: 'setext', label: 'Setext (underlined)' },
      ],
    },
    {
      key: 'bulletListMarker',
      label: 'Bullet Marker',
      type: 'select',
      default: '-',
      choices: [
        { value: '-', label: '- (dash)' },
        { value: '*', label: '* (asterisk)' },
        { value: '+', label: '+ (plus)' },
      ],
    },
    {
      key: 'codeBlockStyle',
      label: 'Code Block Style',
      type: 'select',
      default: 'fenced',
      choices: [
        { value: 'fenced', label: 'Fenced (```)' },
        { value: 'indented', label: 'Indented (four spaces)' },
      ],
    },
  ],
  examples: [{ title: 'Convert a Word document', input: 'report.docx' }],
  related: ['office-to-pdf', 'pdf-to-office', 'epub-converter'],
  credits: [{ name: 'Turndown', url: 'https://github.com/mixmark-io/turndown', license: 'MIT' }],
};
