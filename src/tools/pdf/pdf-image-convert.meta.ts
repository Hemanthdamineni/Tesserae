import type { ToolMeta } from '@/lib/types';
import { pdfCredit, pdfjsCredit } from './credits';

export const meta: ToolMeta = {
  id: 'pdf-image-convert',
  name: 'PDF & Image Converter',
  category: 'pdf',
  primary: true,
  summary:
    'Convert Images (JPG, PNG, WebP, HEIC, SVG) to PDF, or export PDF pages to crisp images at chosen DPI.',
  description:
    'Bidirectional PDF and image workspace. Pack JPG, PNG, WebP, HEIC and SVG files into standardized PDF pages with margins and layout controls, or render PDF pages into high-resolution JPG/PNG/WebP images with zip download. TIFF input is not supported yet and is rejected with an explanation rather than silently failing.',
  keywords: [
    'jpg to pdf',
    'image to pdf',
    'png to pdf',
    'heic to pdf',
    'pdf to jpg',
    'pdf to png',
    'pdf to images',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'application/pdf,image/*',
  multiple: true,
  camera: true,
  panel: 'pdf-organize',
  options: [
    {
      key: 'direction',
      label: 'Conversion direction',
      type: 'select',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Auto (detect from input files)' },
        { value: 'images-to-pdf', label: 'Images → PDF' },
        { value: 'pdf-to-images', label: 'PDF → Images' },
      ],
    },
    // Images -> PDF options
    {
      key: 'pageSize',
      label: 'Page size (Images → PDF)',
      type: 'select',
      default: 'a4',
      choices: [
        { value: 'a4', label: 'A4' },
        { value: 'letter', label: 'Letter' },
        { value: 'fit', label: 'Fit to image dimensions' },
        { value: 'a3', label: 'A3' },
      ],
    },
    {
      key: 'orientation',
      label: 'Page orientation',
      type: 'select',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Auto (match image aspect)' },
        { value: 'portrait', label: 'Portrait' },
        { value: 'landscape', label: 'Landscape' },
      ],
    },
    {
      key: 'margin',
      label: 'Page margin',
      type: 'select',
      default: 'small',
      choices: [
        { value: 'none', label: 'No margin (0pt)' },
        { value: 'small', label: 'Small margin (20pt)' },
        { value: 'large', label: 'Large margin (40pt)' },
      ],
    },
    {
      key: 'layout',
      label: 'Page layout',
      type: 'select',
      default: 'one-per-page',
      choices: [
        { value: 'one-per-page', label: 'One image per page' },
        { value: 'fit-many', label: 'Fit multiple (grid)' },
      ],
    },
    // PDF -> Images options
    {
      key: 'format',
      label: 'Image format (PDF → Images)',
      type: 'select',
      default: 'png',
      choices: [
        { value: 'png', label: 'PNG (Lossless)' },
        { value: 'jpeg', label: 'JPEG' },
        { value: 'webp', label: 'WebP' },
      ],
    },
    {
      key: 'dpi',
      label: 'Rendering DPI',
      type: 'select',
      default: '150',
      choices: [
        { value: '72', label: '72 DPI (Standard Web / Screen)' },
        { value: '150', label: '150 DPI (Crisp / Medium)' },
        { value: '300', label: '300 DPI (High Print Resolution)' },
      ],
    },
    {
      key: 'pages',
      label: 'Pages to convert (PDF → Images)',
      type: 'text',
      default: 'all',
      placeholder: 'all or e.g. 1-3, 5',
    },
    {
      key: 'outputName',
      label: 'Output file name',
      type: 'text',
      default: 'converted-output',
    },
  ],
  examples: [
    { title: 'Combine 10 photos into a clean A4 PDF' },
    { title: 'Render invoice PDF pages as 300 DPI PNG images' },
    { title: 'Convert smartphone receipts to single-page PDF' },
  ],
  related: ['pdf-studio', 'pdf-ocr', 'image-studio-batch'],
  credits: [pdfCredit, pdfjsCredit],
  status: 'stable',
};
