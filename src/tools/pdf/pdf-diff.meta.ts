import type { ToolMeta } from '@/lib/types';
import { pdfjsCredit } from './credits';

export const meta: ToolMeta = {
  id: 'pdf-diff',
  name: 'PDF Diff',
  category: 'pdf',
  summary: 'Compare two PDFs page by page and see which text lines were added or removed.',
  description:
    'Extract the text layer from two PDFs and diff them page by page, showing added and removed lines or words plus a unified diff. Both files are read locally and the report downloads as a .txt file.',
  keywords: [
    'pdf diff',
    'compare pdf',
    'pdf comparison',
    'diff pdf',
    'pdf changes',
    'text diff',
    'document compare',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'application/pdf',
  multiple: true,
  options: [
    {
      key: 'granularity',
      label: 'Compare by',
      type: 'select',
      default: 'line',
      choices: [
        { value: 'line', label: 'Lines' },
        { value: 'word', label: 'Words' },
      ],
    },
    {
      key: 'ignoreWhitespace',
      label: 'Ignore whitespace differences',
      type: 'boolean',
      default: true,
      help: 'Collapse runs of spaces and trim each line before comparing, so reflowed text is not reported as a change.',
    },
  ],
  examples: [
    { title: 'Compare two versions of a contract' },
    { title: 'Check a proof against the approved copy', options: { granularity: 'word' } },
    { title: 'Show whitespace-only edits', options: { ignoreWhitespace: false } },
  ],
  related: ['pdf-extract-text', 'diff-text', 'pdf-metadata'],
  credits: [
    pdfjsCredit,
    { name: 'jsdiff', url: 'https://github.com/kpdecker/jsdiff', license: 'BSD-3-Clause' },
  ],
  status: 'beta',
};
