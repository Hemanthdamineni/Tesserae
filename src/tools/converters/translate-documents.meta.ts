import type { ToolMeta } from '@/lib/types';
import { fflateCredit, pdfLibCredit } from './credits';

const languageChoices = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish (Español)' },
  { value: 'fr', label: 'French (Français)' },
  { value: 'de', label: 'German (Deutsch)' },
];

export const meta: ToolMeta = {
  id: 'translate-documents',
  name: 'Document Translator',
  category: 'converters',
  primary: true,
  status: 'beta',
  summary:
    'Translate PDF, Word and text on-device with Opus-MT. First run downloads ~120 MB; afterwards it works offline.',
  description:
    'Translate documents between English, Spanish, French and German in all 12 directions using Opus-MT models that run in your browser with WebAssembly. The first run downloads the model for the chosen pair (about 120 MB) and caches it for offline use; your document is never uploaded. Text and Markdown keep their headings and lists, DOCX keeps its structure, and PDF output is a best-effort re-typeset of the extracted text layer.',
  keywords: [
    'translate pdf',
    'translate document',
    'offline translation',
    'document translator',
    'word translator',
    'opus-mt',
    'private translation',
    'local translation',
  ],
  privacy: { processing: 'on-device', network: ['huggingface.co'], offline: false },
  input: 'file',
  accept:
    '.pdf,.docx,.txt,.md,.markdown,.html,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/html',
  multiple: false,
  options: [
    {
      key: 'sourceLang',
      label: 'Source Language',
      type: 'select',
      default: 'en',
      choices: languageChoices,
    },
    {
      key: 'targetLang',
      label: 'Target Language',
      type: 'select',
      default: 'es',
      choices: languageChoices,
    },
  ],
  examples: [
    {
      title: 'Translate legal contract PDF to Spanish',
      input: 'service-agreement.pdf',
    },
    {
      title: 'Translate user manual DOCX to German',
      input: 'manual.docx',
    },
    {
      title: 'Translate markdown notes to French',
      input: 'meeting-notes.md',
    },
  ],
  related: ['local-doc-ai', 'office-to-pdf', 'pdf-editor'],
  credits: [
    {
      name: 'Opus-MT by the University of Helsinki',
      url: 'https://huggingface.co/Helsinki-NLP',
      license: 'Apache-2.0 / CC-BY-4.0',
    },
    {
      name: '@huggingface/transformers',
      url: 'https://github.com/huggingface/transformers.js',
      license: 'Apache-2.0',
    },
    {
      name: 'onnxruntime-web',
      url: 'https://github.com/microsoft/onnxruntime',
      license: 'MIT',
    },
    pdfLibCredit,
    fflateCredit,
  ],
};
