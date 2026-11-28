import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'metadata-scrubber',
  name: 'Metadata Scrubber & Inspector',
  category: 'security',
  primary: true,
  summary:
    'Inspect and permanently scrub hidden EXIF, GPS, author, and revision metadata from photos, PDFs, and Office files.',
  description:
    'All-in-one local metadata privacy cleaner. View a comprehensive audit report of all hidden tags, then strip EXIF/GPS from photos, author/producer/XMP streams from PDFs, and company/author/comment history from Office documents (DOCX, XLSX, PPTX) completely on-device.',
  keywords: [
    'metadata scrubber',
    'remove exif',
    'remove pdf metadata',
    'clean docx metadata',
    'remove gps from photo',
    'strip metadata',
    'exif cleaner',
    'document sanitization',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: 'image/*,application/pdf,.docx,.xlsx,.pptx',
  multiple: true,
  options: [
    {
      key: 'mode',
      label: 'Operation mode',
      type: 'select',
      default: 'scrub',
      choices: [
        { value: 'scrub', label: 'Scrub & Download Clean Files' },
        { value: 'inspect', label: 'Inspect Only (Audit Report)' },
      ],
      help: 'Inspect generates an audit table of found tags; Scrub exports sanitized files.',
    },
    {
      key: 'keepIcc',
      label: 'Keep image color profile (ICC)',
      type: 'boolean',
      default: true,
      help: 'Preserves the display color profile so image hues remain accurate across different screens.',
    },
  ],
  examples: [
    {
      title: 'Scrub GPS and camera tags from photos',
      options: { mode: 'scrub' },
    },
    {
      title: 'Inspect hidden metadata audit report',
      options: { mode: 'inspect' },
    },
  ],
};
