import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'markdown-studio',
  name: 'Markdown Studio',
  category: 'text',
  summary:
    'Convert Markdown to clean HTML, HTML back to Markdown, or extract a heading table of contents.',
  description:
    'A single workbench for Markdown: render it to HTML with scripts and inline handlers stripped, turn HTML back into Markdown, or pull every heading into a table of contents with GitHub-style anchors.',
  keywords: [
    'markdown to html',
    'html to markdown',
    'markdown converter',
    'markdown table of contents',
    'heading anchors',
    'md to html',
    'toc generator',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      type: 'select',
      default: 'markdown-to-html',
      choices: [
        { value: 'markdown-to-html', label: 'Markdown → HTML' },
        { value: 'html-to-markdown', label: 'HTML → Markdown' },
        { value: 'toc', label: 'Heading table of contents' },
      ],
    },
  ],
  examples: [
    {
      title: 'Markdown → HTML',
      input: '# Hello\n\nSome **bold** text.',
      options: { mode: 'markdown-to-html' },
    },
    {
      title: 'HTML → Markdown',
      input: '<h1>Hello</h1><p>Some <strong>bold</strong> text.</p>',
      options: { mode: 'html-to-markdown' },
    },
    {
      title: 'Table of contents',
      input: '# Intro\n\n## Setup\n\n## Usage\n\n## Setup',
      options: { mode: 'toc' },
    },
  ],
  related: ['docx-to-markdown', 'slugify', 'html-entities'],
  status: 'stable',
};
