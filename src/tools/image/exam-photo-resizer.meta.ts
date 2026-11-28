import type { ToolMeta } from '@/lib/types';
import { getAllExamPresets } from './exam-photo-resizer.core';

const presets = getAllExamPresets();

export const meta: ToolMeta = {
  id: 'exam-photo-resizer',
  name: 'Exam Photo & Signature Resizer',
  category: 'image',
  primary: true,
  summary:
    'Resize photos and signatures to exact government exam and passport specifications with guaranteed KB size limits.',
  description:
    'Tailored for SSC, UPSC, IBPS, RRB, NEET, JEE, and passport/visa requirements. Automatically centers portraits, adjusts to exact dimensions (pixels, cm, mm), optimizes JPEG file size within required min-max KB ranges, and generates printable 4x6" and A4 photo sheets.',
  keywords: [
    'exam photo resizer',
    'ssc photo resize',
    'upsc photo signature resize',
    'ibps photo resize 20kb to 50kb',
    'neet photo postcard size',
    'passport photo maker',
    'signature resize 10kb to 20kb',
    'passport photo print sheet',
    'white background passport photo',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/*,.heic,.heif,.webp,.bmp',
  multiple: true,
  options: [
    {
      key: 'preset',
      label: 'Exam / Document Preset',
      type: 'select',
      default: 'ssc-photo',
      choices: [
        ...presets.map((p) => ({
          value: p.id,
          label: `${p.name} (${p.width}x${p.height}px, ${p.minKb}-${p.maxKb} KB)`,
        })),
        { value: 'custom', label: 'Custom Dimensions & KB Limits' },
      ],
      help: 'Select an official government or passport specification.',
    },
    {
      key: 'whiteBackground',
      label: 'Solid background fill',
      type: 'boolean',
      default: true,
      help: 'Fills backdrop with clean official white/neutral color required by passport and exam rules.',
    },
    {
      key: 'printSheet',
      label: 'Print sheet layout',
      type: 'select',
      default: 'none',
      choices: [
        { value: 'none', label: 'Single Photo Only' },
        { value: '4x6', label: '4x6 inch Print Sheet (Multiple Photos)' },
        { value: 'a4', label: 'A4 Grid Print Sheet' },
      ],
      help: 'Generates a ready-to-print grid sheet for physical photo paper printing.',
    },
    {
      key: 'customWidth',
      label: 'Custom width (px)',
      type: 'number',
      default: 0,
      min: 0,
      help: 'Used only when Custom preset is selected.',
    },
    {
      key: 'customHeight',
      label: 'Custom height (px)',
      type: 'number',
      default: 0,
      min: 0,
      help: 'Used only when Custom preset is selected.',
    },
    {
      key: 'customMinKb',
      label: 'Custom min size (KB)',
      type: 'number',
      default: 0,
      min: 0,
      help: 'Minimum required file size.',
    },
    {
      key: 'customMaxKb',
      label: 'Custom max size (KB)',
      type: 'number',
      default: 0,
      min: 0,
      help: 'Maximum allowed file size.',
    },
  ],
  examples: [
    {
      title: 'SSC Photo (20-50 KB)',
      options: { preset: 'ssc-photo' },
    },
    {
      title: 'SSC Signature (10-20 KB)',
      options: { preset: 'ssc-signature' },
    },
    {
      title: 'Passport Photo 4x6 Print Sheet',
      options: { preset: 'passport-india', printSheet: '4x6' },
    },
  ],
};
