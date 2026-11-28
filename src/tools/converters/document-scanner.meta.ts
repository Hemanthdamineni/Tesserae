import type { ToolMeta } from '@/lib/types';
import { pdfLibCredit } from './credits';

export const meta: ToolMeta = {
  id: 'document-scanner',
  name: 'Document Scanner',
  category: 'converters',
  summary:
    'Turn page photos into a flattened, contrast-normalised PDF by dragging four corners per page.',
  description: `Straighten photos of paper into a clean PDF. Drop a photo, drag its four corners onto the page edges, and the perspective is flattened before the page is written.

Corner selection is manual — there is no automatic edge detection — so a page with an unusual shape or a busy background scans exactly where you place the corners. Add more photos to build a multi-page PDF in one file.`,
  keywords: [
    'scan',
    'scanner',
    'document',
    'photo',
    'perspective',
    'flatten',
    'deskew',
    'pdf',
    'grayscale',
    'contrast',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/*',
  multiple: true,
  panel: 'document-scanner',
  worker: false,
  status: 'beta',
  credits: [pdfLibCredit],
  options: [
    {
      key: 'corners',
      type: 'text',
      label: 'Corners',
      help: 'Four [x, y] pairs in 0–1 image coordinates, in any order. Filled by the corner editor.',
      default: '',
      placeholder: '[[0,0],[1,0],[1,1],[0,1]]',
    },
    {
      key: 'grayscale',
      type: 'boolean',
      label: 'Grayscale scan',
      help: 'Convert every page to greyscale for smaller, text-focused PDFs',
      default: true,
    },
    {
      key: 'contrast',
      type: 'range',
      label: 'Contrast',
      help: 'Boost faint pencil or washed-out print; negative values soften heavy shadows',
      min: -100,
      max: 100,
      step: 1,
      default: 0,
    },
    {
      key: 'shadow',
      type: 'boolean',
      label: 'Lighten page shadows',
      help: 'Stretch near-white paper tones to pure white so grey lighting drops out',
      default: true,
    },
  ],
  related: ['pdf-organize', 'image-crop', 'image-filters', 'pdf-studio'],
};
