/**
 * Spreadsheet diff — cell-by-cell comparison of two workbooks.
 *
 * Both files are parsed with SheetJS in the background worker and compared at
 * the same cell address, sheet by sheet. Values (not formulas or formatting)
 * are compared, with an optional numeric tolerance and case-insensitive text.
 * The result is a table report plus a CSV of every difference and a plain-text
 * summary. Nothing leaves the tab.
 */
import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import type * as XlsxNamespace from 'xlsx';
import type { CellObject, WorkBook, WorkSheet } from 'xlsx';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './spreadsheet-diff.meta';

type XlsxModule = typeof XlsxNamespace;

/** A range larger than this is refused rather than frozen on. */
const MAX_CELLS = 5_000_000;
const MAX_REPORT_ROWS = 500;
const MAX_SUMMARY_ROWS = 200;

interface DiffRow {
  sheet: string;
  cell: string;
  before: string;
  after: string;
}

interface SheetPair {
  label: string;
  nameA?: string;
  nameB?: string;
}

function csvField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The text shown for a cell: its formatted value, else the raw value. */
function cellText(cell: CellObject | undefined): string {
  if (!cell) return '';
  if (typeof cell.w === 'string' && cell.w !== '') return cell.w;
  const value = cell.v;
  if (value === undefined || value === null) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/** A numeric reading of a cell, so “1000” from CSV matches 1000 from Excel. */
function cellNumber(cell: CellObject | undefined): number | null {
  const value = cell?.v;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (text !== '' && Number.isFinite(Number(text))) return Number(text);
  }
  return null;
}

function sameValue(
  a: CellObject | undefined,
  b: CellObject | undefined,
  tolerance: number,
  ignoreCase: boolean,
): boolean {
  const na = cellNumber(a);
  const nb = cellNumber(b);
  if (na !== null && nb !== null) return Math.abs(na - nb) <= tolerance;
  const sa = cellText(a);
  const sb = cellText(b);
  if (sa === sb) return true;
  return ignoreCase && sa.toLowerCase() === sb.toLowerCase();
}

async function readWorkbook(XLSX: XlsxModule, file: File): Promise<WorkBook> {
  if (file.size === 0) {
    throw new ToolError(`“${file.name}” is empty.`, 'Choose a workbook with some rows in it.');
  }
  let wb: WorkBook;
  try {
    wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  } catch {
    throw new ToolError(
      `“${file.name}” is not a spreadsheet this tool can read.`,
      'SheetJS opens XLSX, XLS, ODS and CSV — check the file and try again.',
    );
  }
  if (!wb.SheetNames.length) {
    throw new ToolError(
      `“${file.name}” has no sheets.`,
      'Choose a workbook that holds at least one sheet.',
    );
  }
  return wb;
}

interface Bounds {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

function sheetBounds(XLSX: XlsxModule, ws: WorkSheet): Bounds | null {
  const ref = ws['!ref'];
  if (typeof ref !== 'string' || ref === '') return null;
  const range = XLSX.utils.decode_range(ref);
  return { r0: range.s.r, r1: range.e.r, c0: range.s.c, c1: range.e.c };
}

function unionBounds(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a) return b;
  if (!b) return a;
  return {
    r0: Math.min(a.r0, b.r0),
    r1: Math.max(a.r1, b.r1),
    c0: Math.min(a.c0, b.c0),
    c1: Math.max(a.c1, b.c1),
  };
}

function compareSheet(
  XLSX: XlsxModule,
  wsA: WorkSheet,
  wsB: WorkSheet,
  label: string,
  tolerance: number,
  ignoreCase: boolean,
): { rows: DiffRow[]; cells: number } {
  const bounds = unionBounds(sheetBounds(XLSX, wsA), sheetBounds(XLSX, wsB));
  if (!bounds) return { rows: [], cells: 0 };
  const cells = (bounds.r1 - bounds.r0 + 1) * (bounds.c1 - bounds.c0 + 1);
  if (cells > MAX_CELLS) {
    throw new ToolError(
      `Sheet “${label}” is too large to compare (${cells.toLocaleString('en-US')} cells).`,
      'Compare one smaller sheet at a time instead.',
    );
  }

  const rows: DiffRow[] = [];
  for (let r = bounds.r0; r <= bounds.r1; r++) {
    for (let c = bounds.c0; c <= bounds.c1; c++) {
      const address = XLSX.utils.encode_cell({ r, c });
      const a = wsA[address] as CellObject | undefined;
      const b = wsB[address] as CellObject | undefined;
      if (sameValue(a, b, tolerance, ignoreCase)) continue;
      rows.push({ sheet: label, cell: address, before: cellText(a), after: cellText(b) });
    }
  }
  return { rows, cells };
}

function quote(value: string): string {
  return value === '' ? '(empty)' : JSON.stringify(value);
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const fileA = input.files[0];
  const fileB = input.files[1];
  if (!fileA || !fileB) {
    throw new ToolError(
      'Choose two workbooks to compare.',
      'Add the older file first (before) and the newer file second (after).',
    );
  }

  const tolerance = Math.max(0, Number(o.numericTolerance) || 0);
  const ignoreCase = Boolean(o.ignoreCase);
  const wanted = String(o.sheet ?? '').trim();
  const compareAll = wanted === '' || wanted.toLowerCase() === 'all';

  input.signal?.throwIfAborted?.();
  input.onProgress?.(0, 'Reading workbooks');
  const XLSX = await import('xlsx');
  const wbA = await readWorkbook(XLSX, fileA);
  const wbB = await readWorkbook(XLSX, fileB);

  const namesA = new Map(wbA.SheetNames.map((name) => [name.toLowerCase(), name]));
  const namesB = new Map(wbB.SheetNames.map((name) => [name.toLowerCase(), name]));

  let pairs: SheetPair[];
  let pairedByPosition = false;
  if (compareAll) {
    const keys = [...namesA.keys()];
    for (const key of namesB.keys()) if (!namesA.has(key)) keys.push(key);
    pairs = keys.map((key) => ({
      label: namesA.get(key) ?? namesB.get(key) ?? key,
      nameA: namesA.get(key),
      nameB: namesB.get(key),
    }));
    // A CSV reads back as one sheet named “Sheet1”, so a lone CSV and a lone
    // sheet under another name are still the same table — pair them.
    if (
      wbA.SheetNames.length === 1 &&
      wbB.SheetNames.length === 1 &&
      !pairs.some((pair) => pair.nameA && pair.nameB)
    ) {
      pairedByPosition = true;
      pairs = [
        {
          label: wbA.SheetNames[0]!,
          nameA: wbA.SheetNames[0]!,
          nameB: wbB.SheetNames[0]!,
        },
      ];
    }
  } else {
    const key = wanted.toLowerCase();
    const nameA = namesA.get(key);
    const nameB = namesB.get(key);
    if (!nameA && !nameB) {
      throw new ToolError(
        `No sheet named “${wanted}”.`,
        `Sheets in “${fileA.name}”: ${wbA.SheetNames.join(', ') || 'none'}.`,
      );
    }
    pairs = [{ label: nameA ?? nameB ?? wanted, nameA, nameB }];
  }

  const rows: DiffRow[] = [];
  const onlyA: string[] = [];
  const onlyB: string[] = [];
  let cells = 0;
  let compared = 0;

  for (let i = 0; i < pairs.length; i++) {
    input.signal?.throwIfAborted?.();
    const pair = pairs[i]!;
    input.onProgress?.(i / pairs.length, `Comparing ${pair.label}`);

    if (!pair.nameA) {
      onlyB.push(pair.label);
      continue;
    }
    if (!pair.nameB) {
      onlyA.push(pair.label);
      continue;
    }
    const result = compareSheet(
      XLSX,
      wbA.Sheets[pair.nameA]!,
      wbB.Sheets[pair.nameB]!,
      pair.label,
      tolerance,
      ignoreCase,
    );
    rows.push(...result.rows);
    cells += result.cells;
    compared++;
  }

  let changed = 0;
  let added = 0;
  let removed = 0;
  for (const row of rows) {
    if (row.before === '' && row.after !== '') added++;
    else if (row.before !== '' && row.after === '') removed++;
    else changed++;
  }

  const notes: string[] = [];
  if (pairedByPosition) {
    notes.push(
      `The single sheets were paired by position: “${wbA.SheetNames[0]}” with “${wbB.SheetNames[0]}”.`,
    );
  }
  if (onlyA.length) notes.push(`Only in “${fileA.name}”: ${onlyA.join(', ')}.`);
  if (onlyB.length) notes.push(`Only in “${fileB.name}”: ${onlyB.join(', ')}.`);
  if (rows.length === 0) {
    notes.push('No cell differences.');
  } else if (rows.length > MAX_REPORT_ROWS) {
    notes.push(
      `The report shows the first ${MAX_REPORT_ROWS} of ${rows.length} differences; the CSV holds them all.`,
    );
  }
  if (input.files.length > 2) {
    notes.push(`Only the first two files were compared; “${input.files[2]!.name}” was ignored.`);
  }

  const csvRows = [
    ['Sheet', 'Cell', 'Before', 'After'],
    ...rows.map((row) => [row.sheet, row.cell, row.before, row.after]),
  ];
  const csv = `${csvRows.map((row) => row.map(csvField).join(',')).join('\n')}\n`;

  const summary: string[] = [
    'Spreadsheet diff',
    `A (before): ${fileA.name} — ${wbA.SheetNames.length} sheet${wbA.SheetNames.length === 1 ? '' : 's'}`,
    `B (after): ${fileB.name} — ${wbB.SheetNames.length} sheet${wbB.SheetNames.length === 1 ? '' : 's'}`,
    `Sheets compared: ${compared}`,
    `Cells compared: ${cells.toLocaleString('en-US')}`,
    `Differences: ${rows.length} (${changed} changed, ${added} added, ${removed} removed)`,
  ];
  for (const note of notes) summary.push(note);
  let currentSheet = '';
  for (const row of rows.slice(0, MAX_SUMMARY_ROWS)) {
    if (row.sheet !== currentSheet) {
      currentSheet = row.sheet;
      summary.push('', currentSheet);
    }
    summary.push(`  ${row.cell}: ${quote(row.before)} → ${quote(row.after)}`);
  }
  if (rows.length > MAX_SUMMARY_ROWS) {
    summary.push('', `… and ${rows.length - MAX_SUMMARY_ROWS} more in the CSV.`);
  }

  input.onProgress?.(1, 'Writing results');
  return {
    outputs: [
      {
        filename: 'spreadsheet-diff.csv',
        blob: new Blob([csv], { type: 'text/csv' }),
      },
      {
        filename: 'spreadsheet-diff.txt',
        blob: new Blob([`${summary.join('\n')}\n`], { type: 'text/plain' }),
      },
    ],
    report: {
      output: JSON.stringify({
        headers: ['Sheet', 'Cell', 'Before', 'After'],
        rows: rows
          .slice(0, MAX_REPORT_ROWS)
          .map((row) => [row.sheet, row.cell, row.before, row.after]),
      }),
      render: 'table',
    },
    stats: {
      sheets: compared,
      cells,
      differences: rows.length,
      changed,
      added,
      removed,
    },
    notes,
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
