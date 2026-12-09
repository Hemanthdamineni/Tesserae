import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'favicon-generator',
  name: 'Favicon Generator',
  category: 'image',
  summary:
    'One image, emoji or monogram into PNG icons, a multi-size ICO, an SVG and a web manifest — zipped.',
  description:
    'Upload a logo or type an emoji or a short monogram, then download a complete favicon set: PNGs from 16 to 512 px, a real multi-size favicon.ico, a scalable SVG and a site.webmanifest, all in one ZIP. Everything is generated on your device.',
  keywords: [
    'favicon generator',
    'favicon.ico',
    'ico converter',
    'favicon package',
    'site.webmanifest',
    'apple touch icon',
    'png to ico',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/png,image/jpeg,image/webp,image/svg+xml',
  acceptsText: true,
  worker: false,
  options: [
    {
      key: 'shape',
      label: 'Shape for text icons',
      type: 'select',
      default: 'rounded',
      choices: [
        { value: 'rounded', label: 'Rounded square' },
        { value: 'square', label: 'Square' },
      ],
    },
    {
      key: 'background',
      label: 'Background (text icons)',
      type: 'text',
      default: '#2563eb',
      placeholder: '#2563eb',
    },
    {
      key: 'foreground',
      label: 'Glyph colour (text icons)',
      type: 'text',
      default: '#ffffff',
      placeholder: '#ffffff',
    },
    { key: 'siteName', label: 'Site name (manifest)', type: 'text', default: 'My Site' },
  ],
  examples: [
    { title: 'Emoji ⚡', input: '⚡' },
    { title: 'Monogram TC', input: 'TC' },
    { title: 'Monogram A', input: 'A', options: { background: '#111827', foreground: '#fbbf24' } },
  ],
  credits: [{ name: 'fflate', url: 'https://github.com/101arrowz/fflate', license: 'MIT' }],
  related: ['image-convert', 'svg-to-png', 'image-resize'],
  status: 'stable',
  updated: '2026-12-08',
};
