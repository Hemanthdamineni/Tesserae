import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'spreadsheet-viewer',
  name: 'Data Studio',
  primary: true,
  category: 'data',
  summary:
    'Open spreadsheets and Parquet on-device — browse rows, run SQL joins, chart results, convert to CSV, JSON or XLSX.',
  description:
    'Drop in a workbook or Parquet file and read it right on your device. Scan the grid, run read-only SQL over one or two loaded files (SQLite via sql.js, joins included), chart the result as a bar, line or pie, then convert to CSV, JSON or a fresh XLSX. SheetJS reads workbooks, hyparquet reads Parquet, and everything runs in a background worker — nothing is ever uploaded.',
  keywords: [
    'spreadsheet',
    'excel',
    'xlsx',
    'xls',
    'ods',
    'csv',
    'sheet',
    'workbook',
    'viewer',
    'grid',
    'convert',
    'to json',
    'to csv',
    'sql',
    'sqlite',
    'query',
    'join',
    'parquet',
    'chart',
    'data studio',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept:
    '.xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.tsv,.parquet,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet,text/csv,text/tab-separated-values,text/plain,application/vnd.apache.parquet',
  // The interactive flow — a live sheet switcher and grid preview — cannot be
  // expressed by the generic option form, so the tool opts into its own panel.
  // The options below are the conversion parameters the panel drives; they are
  // read by `run()` through `resolveOptions` and keep the tool usable without
  // the UI.
  panel: 'spreadsheet-viewer',
  options: [
    {
      key: 'action',
      label: 'Action',
      type: 'select',
      default: 'convert',
      choices: [
        { value: 'convert', label: 'Convert' },
        { value: 'preview', label: 'Preview rows' },
        { value: 'query', label: 'Run SQL' },
      ],
    },
    {
      key: 'query',
      label: 'SQL query',
      type: 'text',
      default: '',
      help: 'Read-only SQL run when the action is “Run SQL”, e.g. SELECT * FROM people LIMIT 20.',
    },
    {
      key: 'sheet',
      label: 'Sheet',
      type: 'text',
      default: '',
      help: 'Sheet to export: its name or a 1-based index (blank = first sheet).',
    },
    {
      key: 'format',
      label: 'Convert to',
      type: 'select',
      default: 'csv',
      choices: [
        { value: 'csv', label: 'CSV' },
        { value: 'json', label: 'JSON' },
        { value: 'xlsx', label: 'XLSX' },
      ],
    },
    {
      key: 'maxRows',
      label: 'Preview rows',
      type: 'number',
      default: 200,
      min: 1,
      step: 1,
    },
    {
      key: 'maxCols',
      label: 'Preview columns',
      type: 'number',
      default: 30,
      min: 1,
      step: 1,
    },
  ],
  examples: [
    { title: 'Open a workbook and switch between its sheets' },
    { title: 'Convert the active sheet to JSON objects', options: { format: 'json' } },
    { title: 'Re-save the whole book as a modern XLSX', options: { format: 'xlsx' } },
    {
      title: 'Export sheet 2 as CSV with a 500-row preview',
      options: { sheet: '2', format: 'csv', maxRows: 500 },
    },
    {
      title: 'Query the loaded table with SQL',
      options: { action: 'query', query: 'SELECT * FROM people LIMIT 20' },
    },
    { title: 'Join a workbook to a second file on a shared column' },
    { title: 'Chart a query result as a bar, line or pie' },
    { title: 'Read a Parquet file and convert it to CSV' },
  ],
  related: ['csv-to-json', 'json-to-csv', 'csv-diff'],
  credits: [
    {
      name: 'xlsx (SheetJS)',
      url: 'https://github.com/SheetJS/sheetjs',
      license: 'Apache-2.0',
    },
    {
      name: 'sql.js (SQLite compiled to WebAssembly)',
      url: 'https://github.com/sql-js/sql.js',
      license: 'MIT',
    },
    {
      name: 'hyparquet',
      url: 'https://github.com/hyparam/hyparquet',
      license: 'MIT',
    },
  ],
  status: 'stable',
};
