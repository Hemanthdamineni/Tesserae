import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'image-splitter',
  name: 'Split Image into a Grid',
  category: 'image',
  primary: true,
  summary: 'Slice one image into a grid of square tiles for Instagram carousels and puzzles.',
  description:
    'Choose how many rows and columns and the image is cut into evenly sized tiles, each saved as its own file. Everything runs locally in the browser.',
  keywords: [
    'image splitter',
    'split image',
    'instagram grid',
    'grid maker',
    'image tiles',
    'carousel splitter',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/*',
  multiple: true,
  options: [
    {
      key: 'rows',
      label: 'Rows',
      type: 'number',
      default: 3,
      min: 1,
      max: 10,
      help: 'How many tiles tall the grid is. 3 × 3 is the classic Instagram grid.',
    },
    {
      key: 'cols',
      label: 'Columns',
      type: 'number',
      default: 3,
      min: 1,
      max: 10,
      help: 'How many tiles wide the grid is.',
    },
    {
      key: 'format',
      label: 'Output format',
      type: 'select',
      default: 'original',
      choices: [
        { value: 'original', label: 'Keep source format' },
        { value: 'png', label: 'PNG' },
        { value: 'jpeg', label: 'JPEG' },
        { value: 'webp', label: 'WebP' },
      ],
      help: 'JPEG has no transparency, so transparent areas are flattened onto white.',
    },
  ],
  examples: [
    { title: 'Instagram 3 × 3 grid', options: { rows: 3, cols: 3 } },
    { title: 'Two rows, three columns', options: { rows: 2, cols: 3 } },
    { title: 'Split into a 2 × 2 PNG grid', options: { rows: 2, cols: 2, format: 'png' } },
  ],
  related: ['image-crop', 'image-collage', 'image-resize'],
  status: 'stable',
  updated: '2026-11-20',
};
