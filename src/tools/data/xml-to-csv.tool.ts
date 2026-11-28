import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './xml-to-csv.meta';

const DELIMS: Record<string, string> = {
  comma: ',',
  semicolon: ';',
  tab: '\t',
};

/** Attribute columns are prefixed so they cannot collide with child elements. */
const ATTR = '@';

/** Child text with runs of whitespace collapsed, so pretty-printed XML stays one cell. */
const cellText = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Depth-first: the first element name that occurs twice among one parent's children. */
function findRepeatedName(parent: Element): string | null {
  const counts = new Map<string, number>();
  for (const child of Array.from(parent.children)) {
    counts.set(child.localName, (counts.get(child.localName) ?? 0) + 1);
  }
  for (const [name, count] of counts) if (count > 1) return name;
  for (const child of Array.from(parent.children)) {
    const found = findRepeatedName(child);
    if (found) return found;
  }
  return null;
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  if (!input.text.trim()) return { output: '' };

  const doc = new DOMParser().parseFromString(input.text, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new ToolError(
      'Invalid XML input.',
      doc.getElementsByTagName('parsererror')[0]?.textContent?.trim() ||
        'The document is not well-formed.',
    );
  }

  const requested = String(o.rowElement ?? '').trim();
  const rowName = requested || findRepeatedName(doc.documentElement);
  if (!rowName) {
    throw new ToolError(
      'No repeated element found to use as rows.',
      'Add two or more sibling elements of the same name, or type a row element.',
    );
  }

  const rows = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === rowName);
  if (rows.length === 0) {
    throw new ToolError(
      `No <${rowName}> elements found.`,
      'The row element must match an XML tag exactly, without angle brackets.',
    );
  }

  const includeAttrs = Boolean(o.includeAttributes);
  const columns: string[] = [];
  const seen = new Set<string>();
  const addColumn = (key: string) => {
    if (!seen.has(key)) {
      seen.add(key);
      columns.push(key);
    }
  };
  for (const row of rows) {
    if (includeAttrs)
      for (const attr of Array.from(row.attributes)) addColumn(ATTR + attr.localName);
    for (const child of Array.from(row.children)) addColumn(child.localName);
  }

  // Rows that are bare text (a list of <tag>a</tag>) get one column named after the row element.
  const ownText = columns.length === 0;
  if (ownText) columns.push(rowName);

  const valueOf = (row: Element, column: string): string => {
    if (ownText) return cellText(row);
    if (column.startsWith(ATTR)) {
      const name = column.slice(ATTR.length);
      const attr = Array.from(row.attributes).find((a) => a.localName === name);
      return attr ? attr.value : '';
    }
    const matches = Array.from(row.children).filter((c) => c.localName === column);
    return matches
      .map(cellText)
      .filter((v) => v !== '')
      .join(' | ');
  };

  const delim = DELIMS[String(o.delimiter)] ?? ',';
  const esc = (val: string): string =>
    val.includes(delim) || val.includes('"') || val.includes('\n') || val.includes('\r')
      ? `"${val.replace(/"/g, '""')}"`
      : val;

  const lines = [columns.map(esc).join(delim)];
  for (const row of rows) lines.push(columns.map((c) => esc(valueOf(row, c))).join(delim));
  const output = lines.join('\n');

  return {
    output,
    render: 'code',
    language: 'csv',
    filename: `${rowName}.csv`,
    stats: { rows: rows.length, columns: columns.length },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
