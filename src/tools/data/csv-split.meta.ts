import type { ToolMeta } from '../../lib/types';

export const meta: ToolMeta = {
  id: 'csv-split',
  name: 'CSV Splitter',
  category: 'data',
  summary: "Split a CSV or TSV into a ZIP of parts by row count or by a column's distinct values.",
  description:
    'Break a large CSV or TSV into smaller files without uploading it. Split after a fixed number of rows, or produce one file per distinct value in a chosen column, then download the parts as a single ZIP. Every part keeps the header row and the original delimiter.',
  keywords: [
    'csv',
    'tsv',
    'split',
    'chunk',
    'divide',
    'parts',
    'rows',
    'column',
    'group',
    'zip',
    'spreadsheet',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: '.csv,.tsv,text/csv,text/tab-separated-values,text/plain',
  options: [
    {
      key: 'mode',
      label: 'Split by',
      type: 'select',
      default: 'rows',
      choices: [
        { value: 'rows', label: 'Row count' },
        { value: 'column', label: 'Distinct column values' },
      ],
    },
    {
      key: 'chunkSize',
      label: 'Rows per part',
      type: 'number',
      default: 1000,
      min: 1,
      showWhen: { key: 'mode', value: 'rows' },
    },
    {
      key: 'column',
      label: 'Column name',
      type: 'text',
      default: '',
      placeholder: 'e.g. country',
      showWhen: { key: 'mode', value: 'column' },
    },
    {
      key: 'delimiter',
      label: 'Delimiter',
      type: 'select',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Detect automatically' },
        { value: 'comma', label: 'Comma' },
        { value: 'tab', label: 'Tab' },
        { value: 'semicolon', label: 'Semicolon' },
      ],
    },
  ],
  examples: [
    { title: 'Split into 1,000-row files', input: '' },
    {
      title: 'One file per country',
      input: '',
      options: { mode: 'column', column: 'country' },
    },
    {
      title: 'Split a semicolon-delimited export',
      input: '',
      options: { delimiter: 'semicolon', chunkSize: 500 },
    },
  ],
  related: ['csv-dedupe', 'csv-to-json', 'zip-create'],
  credits: [{ name: 'fflate', url: 'https://github.com/101arrowz/fflate', license: 'MIT' }],
  status: 'beta',
};
