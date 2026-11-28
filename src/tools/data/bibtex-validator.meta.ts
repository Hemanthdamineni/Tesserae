import type { ToolMeta } from '@/lib/types';

// Retired 2026-11-27: the catalogue keeps one BibTeX surface (validator) only
// via this redirect; see docs/tool-retention-2026-11-27.md.
export const meta: ToolMeta = {
  id: 'bibtex-validator',
  name: 'BibTeX Validator',
  category: 'data',
  summary: 'Validate BibTeX entries and report malformed fields.',
  description: 'Validate BibTeX entries and report malformed fields.',
  keywords: ['bibtex', 'bibtex validator'],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  hidden: true,
  redirectTo: 'json-format',
} as ToolMeta;
