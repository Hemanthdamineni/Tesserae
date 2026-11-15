import type { ToolMeta } from '@/lib/types';
import { fflateCredit, pdfLibCredit } from './credits';

export const meta: ToolMeta = {
  id: 'translate-documents',
  name: 'Document Translator',
  category: 'converters',
  primary: true,
  summary:
    'Translate PDF, Word, and text documents offline on-device with zero server uploads and complete privacy.',
  description:
    'Translate PDF documents, Microsoft Word files (.docx), Markdown notes, and plain text files completely offline on your device using CC-BY 4.0 licensed Opus-MT neural translation models. Preserves document formatting and layout with zero network calls.',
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
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: '.pdf,.docx,.doc,.txt,.md,.markdown,.html,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/html',
  multiple: false,
  options: [
    {
      key: 'sourceLang',
      label: 'Source Language',
      type: 'select',
      default: 'en',
      choices: [
        { value: 'en', label: 'English' },
        { value: 'es', label: 'Spanish (Español)' },
        { value: 'fr', label: 'French (Français)' },
        { value: 'de', label: 'German (Deutsch)' },
        { value: 'it', label: 'Italian (Italiano)' },
        { value: 'pt', label: 'Portuguese (Português)' },
      ],
    },
    {
      key: 'targetLang',
      label: 'Target Language',
      type: 'select',
      default: 'es',
      choices: [
        { value: 'es', label: 'Spanish (Español)' },
        { value: 'en', label: 'English' },
        { value: 'fr', label: 'French (Français)' },
        { value: 'de', label: 'German (Deutsch)' },
        { value: 'it', label: 'Italian (Italiano)' },
        { value: 'pt', label: 'Portuguese (Português)' },
      ],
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
  related: ['local-doc-ai', 'office-to-pdf', 'docx-to-markdown', 'pdf-editor'],
  credits: [
    {
      name: 'Helsinki-NLP / Opus-MT',
      url: 'https://huggingface.co/Helsinki-NLP',
      license: 'CC-BY-4.0',
    },
    pdfLibCredit,
    fflateCredit,
  ],
};
