import type { ToolMeta } from '@/lib/types';
import { SCHEMES } from './color-palette.core';

const SCHEME_LABELS: Record<string, string> = {
  complementary: 'Complementary (base + opposite)',
  analogous: 'Analogous (five neighbours)',
  triadic: 'Triadic (three hues 120° apart)',
  tetradic: 'Tetradic (four hues 90° apart)',
  shades: 'Shades (seven lightness steps)',
  tailwind: 'Tailwind scale (50–950)',
};

export const meta: ToolMeta = {
  id: 'color-palette',
  name: 'Color Palette Generator',
  category: 'color',
  summary: 'Build harmonious palettes from a colour, or pull the dominant colours out of an image.',
  description:
    'Type a colour to get a complementary, analogous, triadic, tetradic, shades or Tailwind-style palette, or upload an image and read its dominant colours. Export the result as CSS custom properties or JSON.',
  keywords: [
    'color palette generator',
    'color scheme',
    'complementary colors',
    'analogous colors',
    'tailwind palette',
    'dominant colors from image',
    'colour extraction',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/png,image/jpeg,image/webp',
  acceptsText: true,
  worker: false,
  options: [
    {
      key: 'scheme',
      label: 'Harmony (colour input)',
      type: 'select',
      default: 'analogous',
      choices: SCHEMES.map((s) => ({ value: s, label: SCHEME_LABELS[s] ?? s })),
      help: 'Used when you type a colour. An uploaded image is always sampled for its dominant colours.',
    },
    {
      key: 'count',
      label: 'Colours from an image',
      type: 'number',
      default: 6,
      min: 2,
      max: 8,
    },
    { key: 'cssPrefix', label: 'CSS variable prefix', type: 'text', default: 'palette' },
  ],
  examples: [
    { title: '#3b82f6 analogous', input: '#3b82f6', options: { scheme: 'analogous' } },
    { title: '#ef4444 complementary', input: '#ef4444', options: { scheme: 'complementary' } },
    { title: '#10b981 tailwind', input: '#10b981', options: { scheme: 'tailwind' } },
    { title: 'teal triadic', input: 'teal', options: { scheme: 'triadic' } },
  ],
  related: ['color-convert', 'color-contrast'],
  status: 'stable',
  updated: '2026-12-08',
};
