import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'word-counter',
  name: 'Word Counter',
  category: 'text',
  summary: 'Count words, characters, sentences and paragraphs, with reading time and top words.',
  description:
    'Paste text to get words, characters, sentences, paragraphs, lines and UTF-8 bytes, plus reading and speaking time, a Flesch reading-ease score and a table of the most frequent words.',
  keywords: [
    'word count',
    'character count',
    'reading time',
    'flesch',
    'readability',
    'syllables',
    'text statistics',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'topN',
      label: 'Frequent words to show',
      type: 'number',
      default: 10,
      min: 1,
    },
  ],
  examples: [
    { title: 'A short paragraph', input: 'The cat sat. The dog ran! The cat slept?' },
    {
      title: 'Top 5 words',
      input: 'One two two three three three four four four four.',
      options: { topN: 5 },
    },
    {
      title: 'Two paragraphs',
      input: 'First paragraph here.\n\nSecond paragraph follows it.',
    },
  ],
  related: ['case-convert', 'slugify', 'diff-text'],
  status: 'stable',
};
