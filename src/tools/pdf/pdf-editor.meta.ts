import type { ToolMeta } from '@/lib/types';
import { pdfCredit } from './credits';

export const meta: ToolMeta = {
  id: 'pdf-editor',
  name: 'PDF Editor & Annotator',
  category: 'pdf',
  primary: true,
  summary:
    'Add text boxes, white-out corrections, shapes, signatures, AcroForm fields, and annotations.',
  description:
    'Full client-side PDF editor: insert text boxes, white-out existing text and retype fixes, add photos and signatures, draw shapes, highlight, create fillable form fields, and flatten output on export.',
  keywords: [
    'pdf',
    'edit',
    'editor',
    'annotate',
    'sign',
    'whiteout',
    'highlight',
    'underline',
    'shapes',
    'form fields',
    'make fillable',
    'stamp',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'application/pdf',
  options: [
    {
      key: 'plan',
      label: 'Editor actions (JSON)',
      type: 'textarea',
      default: '[]',
      help: 'Array of edit actions (text, whiteout, image, highlight, shape, field, sign, date). Field types: text, checkbox, date, radio, dropdown — radio and dropdown need an "options" string array.',
    },
    {
      key: 'flatten',
      label: 'Flatten annotations and form fields on export',
      type: 'boolean',
      default: false,
      help: 'Bakes all text, stamps, and inputs permanently into page contents.',
    },
    {
      key: 'outputName',
      label: 'Output file name',
      type: 'text',
      default: 'edited.pdf',
    },
  ],
  examples: [
    { title: 'Add text annotation' },
    { title: 'White-out and retype' },
    { title: 'Sign and flatten' },
  ],
  related: ['pdf-studio', 'pdf-sign', 'pdf-fill-form', 'pdf-redact', 'pdf-compress'],
  credits: [pdfCredit],
  status: 'beta',
};
