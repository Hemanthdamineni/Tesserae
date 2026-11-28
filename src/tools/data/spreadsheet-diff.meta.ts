import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'spreadsheet-diff',
  name: 'Spreadsheet Diff',
  category: 'data',
  summary:
    'Compare two workbooks cell by cell: changed, added and removed cells with old and new values.',
  description:
    'Drop in two workbooks and see every cell that differs, sheet by sheet, with the old and new value side by side. Numbers can be compared within a tolerance, letter case can be ignored, and the differences download as a CSV plus a plain-text summary. SheetJS reads XLSX, XLS, ODS and CSV, and nothing is uploaded.',
  keywords: [
    'spreadsheet diff',
    'compare spreadsheets',
    'excel diff',
    'xlsx diff',
    'compare two excel files',
    'workbook compare',
    'cell diff',
    'ods diff',
    'spreadsheet comparison',
    'spreadsheet changes',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  multiple: true,
  accept: '.xlsx,.xls,.ods,.csv',
  options: [
    {
      key: 'sheet',
      label: 'Sheet',
      type: 'text',
      default: 'all',
      placeholder: 'all',
      help: 'Sheet to compare, or “all” for every sheet. Names match case-insensitively.',
    },
    {
      key: 'numericTolerance',
      label: 'Numeric tolerance',
      type: 'number',
      default: 0,
      min: 0,
      step: 0.001,
      help: 'Numbers within this difference count as equal (0 = exact).',
    },
    {
      key: 'ignoreCase',
      label: 'Ignore letter case',
      type: 'boolean',
      default: false,
    },
  ],
  examples: [
    { title: 'Compare every sheet in two workbooks' },
    { title: 'Diff a single sheet named “Q1”', options: { sheet: 'Q1' } },
    { title: 'Ignore differences smaller than 0.01', options: { numericTolerance: 0.01 } },
    { title: 'Treat “Ada” and “ADA” as the same text', options: { ignoreCase: true } },
  ],
  related: ['csv-diff', 'spreadsheet-viewer', 'json-diff'],
  credits: [
    {
      name: 'xlsx (SheetJS)',
      url: 'https://github.com/SheetJS/sheetjs',
      license: 'Apache-2.0',
    },
  ],
  status: 'beta',
};
