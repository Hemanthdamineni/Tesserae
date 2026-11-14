import type { ToolMeta } from '@/lib/types';

const qpdfCredit = {
  name: '@jspawn/qpdf-wasm',
  url: 'https://github.com/jsscheller/qpdf-wasm',
  license: 'Apache-2.0',
};

export const meta: ToolMeta = {
  id: 'pdf-repair',
  name: 'Repair PDF',
  category: 'pdf',
  summary: 'Fix corrupted, damaged, or unreadable PDF files using qpdf on-device.',
  description:
    'Repair damaged PDF files directly in your browser. Reconstructs corrupted cross-reference tables, repairs invalid object streams, and recovers unreadable pages using WebAssembly.',
  keywords: ['pdf', 'repair', 'fix', 'corrupt', 'damaged', 'recover', 'xref', 'restore'],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'application/pdf',
  options: [
    {
      key: 'password',
      label: 'Password (if protected)',
      type: 'text',
      default: '',
      help: 'If the damaged PDF requires a password to open, provide it here.',
    },
    {
      key: 'outputName',
      label: 'Output file name',
      type: 'text',
      default: 'repaired.pdf',
    },
  ],
  examples: [
    { title: 'Repair a corrupted PDF' },
  ],
  related: ['pdf-studio', 'pdf-protect', 'pdf-unlock', 'pdf-compress'],
  credits: [qpdfCredit],
  status: 'beta',
};
