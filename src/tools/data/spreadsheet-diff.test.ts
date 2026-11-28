// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import tool from './spreadsheet-diff.tool';

type Sheets = Record<string, (string | number)[][]>;

interface DiffTable {
  headers: string[];
  rows: string[][];
}

/** A real workbook is written and read back with SheetJS, so the fixture
 * exercises the actual parse + compare path rather than a stub. */
function bookFile(name: string, sheets: Sheets): File {
  const wb = XLSX.utils.book_new();
  for (const [sheetName, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetName);
  }
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new File([bytes], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

const run = (
  files: File[],
  options: Record<string, string | number | boolean> = {},
): Promise<FileRunResult> => tool.run({ files, options });

const tableRows = (r: FileRunResult): string[][] => {
  const table = JSON.parse(r.report!.output) as DiffTable;
  return table.rows;
};

const base: Sheets = {
  Data: [
    ['name', 'score'],
    ['Ada', 1],
    ['Linus', 2],
  ],
};

describe('spreadsheet-diff', () => {
  it('reports no differences for equal workbooks', async () => {
    const r = await run([bookFile('a.xlsx', base), bookFile('b.xlsx', base)]);
    expect(tableRows(r)).toEqual([]);
    expect(r.stats).toMatchObject({ differences: 0, sheets: 1 });
    expect(r.notes).toContain('No cell differences.');
  });

  it('reports one changed cell with its before and after', async () => {
    const b: Sheets = {
      Data: [
        ['name', 'score'],
        ['Ada', 1],
        ['Linus', 9],
      ],
    };
    const r = await run([bookFile('a.xlsx', base), bookFile('b.xlsx', b)]);
    expect(tableRows(r)).toEqual([['Data', 'B3', '2', '9']]);
    expect(r.stats).toMatchObject({ differences: 1, changed: 1, added: 0, removed: 0 });
  });

  it('suppresses numeric deltas within the tolerance', async () => {
    const a: Sheets = { Data: [['x'], [1]] };
    const b: Sheets = { Data: [['x'], [1.4]] };
    const exact = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)]);
    expect(exact.stats?.differences).toBe(1);

    const loose = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)], {
      numericTolerance: 0.5,
    });
    expect(loose.stats?.differences).toBe(0);
  });

  it('ignores letter case when asked', async () => {
    const a: Sheets = { Data: [['Ada']] };
    const b: Sheets = { Data: [['ADA']] };
    expect((await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)])).stats?.differences).toBe(1);
    const r = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)], { ignoreCase: true });
    expect(r.stats?.differences).toBe(0);
  });

  it('reports cells added on one side', async () => {
    const a: Sheets = { Data: [['x', 'y']] };
    const b: Sheets = {
      Data: [
        ['x', 'y'],
        ['', 'new'],
      ],
    };
    const r = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)]);
    expect(tableRows(r)).toEqual([['Data', 'B2', '', 'new']]);
    expect(r.stats?.added).toBe(1);
  });

  it('compares only the chosen sheet', async () => {
    const a: Sheets = { Data: [['x'], [1]], Notes: [['n'], ['a']] };
    const b: Sheets = { Data: [['x'], [1]], Notes: [['n'], ['b']] };
    const all = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)]);
    expect(all.stats?.differences).toBe(1);

    const only = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', b)], { sheet: 'data' });
    expect(only.stats).toMatchObject({ differences: 0, sheets: 1 });
  });

  it('reports a sheet that exists in only one workbook instead of failing', async () => {
    const a: Sheets = { ...base, Extra: [['z'], [1]] };
    const r = await run([bookFile('a.xlsx', a), bookFile('b.xlsx', base)]);
    expect(r.stats?.differences).toBe(0);
    expect(r.notes?.some((n) => n.includes('Only in') && n.includes('Extra'))).toBe(true);
  });

  it('names the missing sheet when the selection matches neither file', async () => {
    await expect(
      run([bookFile('a.xlsx', base), bookFile('b.xlsx', base)], { sheet: 'Nope' }),
    ).rejects.toThrow(ToolError);
  });

  it('throws when fewer than two files are given', async () => {
    await expect(run([bookFile('a.xlsx', base)])).rejects.toThrow(/two workbooks/i);
  });

  it('throws for an empty file', async () => {
    const empty = new File([new Uint8Array(0)], 'empty.xlsx');
    await expect(run([empty, bookFile('b.xlsx', base)])).rejects.toThrow(/empty/i);
  });

  it('pairs a lone CSV with a lone named sheet', async () => {
    const csv = new File(['name,score\nAda,1\nLinus,2\n'], 'a.csv', { type: 'text/csv' });
    const r = await run([csv, bookFile('b.xlsx', base)]);
    expect(r.stats?.differences).toBe(0);
    expect(r.notes?.some((n) => n.includes('paired by position'))).toBe(true);
  });

  it('writes a CSV of every difference and a text summary', async () => {
    const b: Sheets = {
      Data: [
        ['name', 'score'],
        ['Ada', 1],
        ['Linus', 7],
      ],
    };
    const r = await run([bookFile('a.xlsx', base), bookFile('b.xlsx', b)]);
    expect(r.outputs.map((o) => o.filename)).toEqual([
      'spreadsheet-diff.csv',
      'spreadsheet-diff.txt',
    ]);

    const csv = await r.outputs[0]!.blob.text();
    expect(csv.split('\n')[0]).toBe('Sheet,Cell,Before,After');
    expect(csv).toContain('Data,B3,2,7');

    const summary = await r.outputs[1]!.blob.text();
    expect(summary).toContain('Differences: 1 (1 changed, 0 added, 0 removed)');
    expect(summary).toContain('B3: "2" → "7"');
  });
});
