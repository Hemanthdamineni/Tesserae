import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { zip } from 'fflate';
import { meta } from './csv-split.meta';

/**
 * CSV splitter.
 *
 * Splits one delimited file into a ZIP of parts: fixed-size row chunks, or one
 * file per distinct value of a chosen column. Parsing follows RFC 4180, so
 * quoted fields containing the delimiter or a newline survive; every part is
 * re-serialised with the header row and only quotes fields that need it.
 */

const MAX_PARTS = 200;
const DELIMITERS: Record<string, string> = { comma: ',', tab: '\t', semicolon: ';' };

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/, 5).join('\n');
  let best = ',';
  let bestCount = 0;
  for (const d of [',', '\t', ';']) {
    const count = sample.split(d).length - 1;
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

function serialize(header: string[], rows: string[][], delimiter: string): string {
  const quote = (field: string) =>
    field.includes(delimiter) || field.includes('"') || /[\r\n]/.test(field)
      ? `"${field.replace(/"/g, '""')}"`
      : field;
  return [header, ...rows].map((fields) => fields.map(quote).join(delimiter)).join('\r\n') + '\r\n';
}

function safeName(value: string, fallback: string): string {
  const name = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60);
  return name || fallback;
}

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let n = 2;
  while (used.has(`${stem}-${n}${ext}`)) n++;
  const next = `${stem}-${n}${ext}`;
  used.add(next);
  return next;
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const file = input.files[0];
  if (!file) throw new ToolError('Choose a CSV or TSV file.');

  input.signal?.throwIfAborted?.();
  input.onProgress?.(0.1, 'Reading');
  const text = (await file.text()).replace(/^\uFEFF/, '');
  if (!text.trim()) {
    throw new ToolError(
      'The file is empty.',
      'Choose a CSV or TSV file with a header row and at least one data row.',
    );
  }

  const delimiter =
    o.delimiter === 'auto' ? detectDelimiter(text) : (DELIMITERS[String(o.delimiter)] ?? ',');
  const [header, ...rows] = parseDelimited(text, delimiter);
  if (!header) throw new ToolError('The file is empty.', 'No header row was found.');
  if (!rows.length) {
    throw new ToolError(
      'The file has no data rows.',
      'Add at least one row below the header before splitting.',
    );
  }

  const base = safeName(file.name.replace(/\.[^.]*$/, ''), 'split');
  const ext = delimiter === '\t' ? 'tsv' : 'csv';
  const used = new Set<string>();
  const parts: { name: string; rows: string[][] }[] = [];

  if (o.mode === 'column') {
    const wanted = String(o.column ?? '').trim();
    if (!wanted) {
      throw new ToolError(
        'Choose a column to split by.',
        'Set the column option to one of the header names.',
      );
    }
    let index = header.findIndex((h) => h.trim() === wanted);
    if (index < 0) {
      index = header.findIndex((h) => h.trim().toLowerCase() === wanted.toLowerCase());
    }
    if (index < 0) {
      throw new ToolError(
        `Column "${wanted}" was not found.`,
        `Available columns: ${header.join(', ')}.`,
      );
    }
    const groups = new Map<string, string[][]>();
    for (const row of rows) {
      const value = (row[index] ?? '').trim();
      const key = value || 'blank';
      const bucket = groups.get(key);
      if (bucket) bucket.push(row);
      else groups.set(key, [row]);
    }
    if (groups.size > MAX_PARTS) {
      throw new ToolError(
        `That would create ${groups.size} parts; the limit is ${MAX_PARTS}.`,
        'Split by row count instead, or pick a column with fewer distinct values.',
      );
    }
    for (const [value, groupRows] of groups) {
      const name = uniqueName(`${base}-${safeName(value, 'blank')}.${ext}`, used);
      parts.push({ name, rows: groupRows });
    }
  } else {
    const size = Math.floor(Number(o.chunkSize));
    if (!Number.isFinite(size) || size < 1) {
      throw new ToolError('Rows per part must be at least 1.');
    }
    const count = Math.ceil(rows.length / size);
    if (count > MAX_PARTS) {
      throw new ToolError(
        `That would create ${count} parts; the limit is ${MAX_PARTS}.`,
        `Raise the rows per part to at least ${Math.ceil(rows.length / MAX_PARTS)}.`,
      );
    }
    for (let i = 0; i < rows.length; i += size) {
      parts.push({
        name: uniqueName(`${base}-part-${parts.length + 1}.${ext}`, used),
        rows: rows.slice(i, i + size),
      });
    }
  }

  const encoder = new TextEncoder();
  const entries: Record<string, Uint8Array> = {};
  const table: string[][] = [];
  for (let i = 0; i < parts.length; i++) {
    input.signal?.throwIfAborted?.();
    const part = parts[i]!;
    entries[part.name] = encoder.encode(serialize(header, part.rows, delimiter));
    table.push([part.name, String(part.rows.length)]);
    input.onProgress?.(0.1 + (0.6 * (i + 1)) / parts.length, `Writing ${part.name}`);
  }

  input.signal?.throwIfAborted?.();
  input.onProgress?.(0.8, 'Packing ZIP');
  const { promise, resolve, reject } = Promise.withResolvers<Uint8Array>();
  zip(entries, { level: 6 }, (err, data) => {
    if (err) reject(new ToolError('ZIP creation failed.', err.message));
    else resolve(data);
  });
  const bytes = await promise;

  return {
    outputs: [
      {
        filename: `${base}-parts.zip`,
        blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'application/zip' }),
      },
    ],
    report: {
      output: JSON.stringify({ headers: ['Part', 'Rows'], rows: table }),
      render: 'table',
    },
    stats: {
      parts: parts.length,
      rows: rows.length,
      inputBytes: file.size,
      outputBytes: bytes.length,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
