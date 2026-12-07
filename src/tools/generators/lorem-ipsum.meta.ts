import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'lorem-ipsum',
  name: 'Lorem Ipsum Generator',
  category: 'generators',
  summary: 'Generate lorem ipsum placeholder text as paragraphs, sentences, words or bullets.',
  description:
    'Create deterministic placeholder text in Latin. Pick paragraphs, sentences, words or bullets, choose a format, and reuse a seed to get exactly the same text again.',
  keywords: [
    'lorem ipsum',
    'placeholder text',
    'dummy text',
    'filler text',
    'blind text',
    'lipsum',
    'mockup copy',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'unit',
      label: 'Unit',
      type: 'select',
      default: 'paragraphs',
      choices: [
        { value: 'paragraphs', label: 'Paragraphs' },
        { value: 'sentences', label: 'Sentences' },
        { value: 'words', label: 'Words' },
        { value: 'bullets', label: 'Bullets' },
      ],
    },
    { key: 'count', label: 'How many', type: 'number', default: 3, min: 1, max: 100 },
    {
      key: 'format',
      label: 'Format',
      type: 'select',
      default: 'plain',
      choices: [
        { value: 'plain', label: 'Plain text' },
        { value: 'html', label: 'HTML' },
        { value: 'markdown', label: 'Markdown' },
        { value: 'json', label: 'JSON array' },
      ],
    },
    {
      key: 'classic',
      label: 'Start with “Lorem ipsum dolor sit amet…”',
      type: 'boolean',
      default: true,
    },
    { key: 'seed', label: 'Seed (same seed, same text)', type: 'number', default: 0 },
  ],
  examples: [
    { title: '3 paragraphs', options: { unit: 'paragraphs', count: 3 } },
    { title: '5 sentences', options: { unit: 'sentences', count: 5 } },
    { title: '20 words', options: { unit: 'words', count: 20 } },
    { title: '4 bullets as HTML', options: { unit: 'bullets', count: 4, format: 'html' } },
  ],
  related: ['uuid', 'case-convert', 'sort-lines'],
  status: 'stable',
};
