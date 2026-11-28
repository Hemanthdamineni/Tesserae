import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'xml-to-csv',
  name: 'XML to CSV',
  primary: false,
  category: 'data',
  summary: 'Flatten a repeated XML element into CSV rows, with attributes as optional columns.',
  description:
    'Turn XML into a CSV table by flattening one repeated element into rows. Columns are the union of child element names across those rows, plus attributes when they are included. Leave the row element empty to use the first element that repeats among its siblings.',
  keywords: [
    'xml to csv',
    'xml2csv',
    'convert xml to csv',
    'xml table',
    'flatten xml',
    'xml spreadsheet',
    'xml rows',
    'csv export',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'rowElement',
      label: 'Row element',
      type: 'text',
      default: '',
      placeholder: 'item',
      help: 'Tag name used as one row. Leave empty to detect the first repeated element.',
    },
    {
      key: 'delimiter',
      label: 'Delimiter',
      type: 'select',
      default: 'comma',
      choices: [
        { value: 'comma', label: 'Comma ( , )' },
        { value: 'semicolon', label: 'Semicolon ( ; )' },
        { value: 'tab', label: 'Tab' },
      ],
    },
    {
      key: 'includeAttributes',
      label: 'Include attributes as columns',
      type: 'boolean',
      default: true,
    },
  ],
  examples: [
    {
      title: 'Repeated items with an id attribute',
      input:
        '<catalog>\n  <item id="1"><name>Ada</name><role>dev</role></item>\n  <item id="2"><name>Linus</name><role>ops</role></item>\n</catalog>',
    },
    {
      title: 'Elements only',
      input:
        '<catalog><item id="1"><name>Ada</name></item><item id="2"><name>Linus</name></item></catalog>',
      options: { includeAttributes: false },
    },
    {
      title: 'Choose the row element yourself',
      input: '<root><tag>a</tag><tag>b</tag><entry><t>1</t></entry><entry><t>2</t></entry></root>',
      options: { rowElement: 'entry' },
    },
    {
      title: 'Semicolon-separated',
      input: '<rows><row><a>1</a><b>2</b></row><row><a>3</a><b>4</b></row></rows>',
      options: { delimiter: 'semicolon' },
    },
  ],
  related: ['xml-format', 'json-to-csv'],
  status: 'beta',
};
