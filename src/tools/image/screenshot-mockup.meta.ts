import type { ToolMeta } from '@/lib/types';
import { ASPECTS, BACKGROUNDS, FRAMES } from './screenshot-mockup.core';

export const meta: ToolMeta = {
  id: 'screenshot-mockup',
  name: 'Screenshot Mockup',
  category: 'image',
  summary:
    'Frame a screenshot, text or code in a macOS or browser window on a gradient, as PNG or WebP.',
  description:
    'Drop a screenshot — or paste text or code to frame instead — and place it in a macOS, browser, minimal or frameless window. Choose a background preset, padding, corner radius and shadow, then export PNG or WebP at auto, 16:9, 1200×630 or 1:1.',
  keywords: [
    'screenshot mockup',
    'screenshot frames',
    'browser window mockup',
    'macos window screenshot',
    'code screenshot',
    'open graph image',
    'product shot',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/png,image/jpeg,image/webp',
  acceptsText: true,
  worker: false,
  options: [
    {
      key: 'frame',
      label: 'Frame',
      type: 'select',
      default: 'macos',
      choices: FRAMES.map((f) => ({
        value: f,
        label:
          f === 'macos'
            ? 'macOS window'
            : f === 'browser'
              ? 'Browser'
              : f === 'minimal'
                ? 'Minimal title bar'
                : 'None',
      })),
    },
    {
      key: 'background',
      label: 'Background',
      type: 'select',
      default: 'aurora',
      choices: BACKGROUNDS.map((b) => ({ value: b, label: b[0]!.toUpperCase() + b.slice(1) })),
    },
    {
      key: 'aspect',
      label: 'Aspect',
      type: 'select',
      default: 'auto',
      choices: ASPECTS.map((a) => ({
        value: a,
        label: a === 'auto' ? 'Auto (screenshot ratio)' : a,
      })),
    },
    { key: 'padding', label: 'Padding (%)', type: 'range', default: 6, min: 0, max: 20, step: 1 },
    {
      key: 'radius',
      label: 'Corner radius (px)',
      type: 'range',
      default: 24,
      min: 0,
      max: 80,
      step: 1,
    },
    { key: 'shadow', label: 'Drop shadow', type: 'boolean', default: true },
    {
      key: 'format',
      label: 'Export',
      type: 'select',
      default: 'png',
      choices: [
        { value: 'png', label: 'PNG' },
        { value: 'webp', label: 'WebP' },
      ],
    },
    { key: 'title', label: 'Browser address bar text', type: 'text', default: 'example.com' },
  ],
  examples: [
    {
      title: 'Paste some text',
      input: 'Paste text or code here to frame it instead of a screenshot.',
    },
    {
      title: 'Code on a dark background',
      input: 'const answer = 42;\nconsole.log(answer);',
      options: { background: 'dark', aspect: '16:9' },
    },
    {
      title: 'Square, browser frame',
      input: 'Square post',
      options: { aspect: '1:1', frame: 'browser' },
    },
  ],
  related: ['image-filters', 'image-collage', 'image-convert'],
  status: 'stable',
  updated: '2026-12-08',
};
