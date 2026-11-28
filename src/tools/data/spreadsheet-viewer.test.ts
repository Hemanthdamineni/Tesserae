// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import tool, {
  createTables,
  outputNameFor,
  parquetTable,
  runSqlQuery,
} from './spreadsheet-viewer.tool';
import { toCsvText } from '@/components/panels/spreadsheet-viewer-panel';
import { loadSqlJsForTests } from '../../../test/sqlite-fixtures';

/**
 * A real workbook is built and read back with SheetJS itself, so the fixture
 * exercises the actual parse + project + export path end to end (not a stub).
 */
function makeWorkbookBytes(): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['name', 'score'],
    ['Ada', 36],
    ['Linus, Jr.', 54],
    ['Grace "Hopper"', 81],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'People');
  const extra = XLSX.utils.aoa_to_sheet([
    ['x', 'y'],
    [1, 2],
  ]);
  XLSX.utils.book_append_sheet(wb, extra, 'Notes');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

const xlsxFile = () =>
  new File([makeWorkbookBytes()], 'people.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

describe('outputNameFor', () => {
  it('derives the output name from the source', () => {
    expect(outputNameFor('people.xlsx', 'csv')).toBe('people.csv');
    expect(outputNameFor('data.XLSX', 'json')).toBe('data.json');
    expect(outputNameFor('notes', 'xlsx')).toBe('notes.xlsx');
    expect(outputNameFor('', 'csv')).toBe('spreadsheet.csv');
  });
});

describe('run — real XLSX read', () => {
  it('reads a workbook and reports a preview table for the first sheet', async () => {
    const r = await tool.run({ files: [xlsxFile()], options: {} });
    expect(r.stats?.sheets).toBe(2);
    expect(r.stats?.rows).toBe(4);
    expect(r.stats?.cols).toBe(2);
    expect(r.stats?.format).toBe('csv');

    const report = JSON.parse(r.report!.output) as { headers: string[]; rows: string[][] };
    expect(report.headers).toEqual(['A', 'B']);
    expect(report.rows[0]).toEqual(['name', 'score']);
    expect(report.rows[3]).toEqual(['Grace "Hopper"', '81']);

    const blob = r.outputs[0]!.blob;
    expect(blob.type).toContain('text/csv');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('exports CSV with proper quoting when run directly', async () => {
    const r = await tool.run({ files: [xlsxFile()], options: { format: 'csv' } });
    const text = await r.outputs[0]!.blob.text();
    // `score` is numeric, so it reads back as text with SheetJS's "number as
    // text" handling; the name column must quote the comma and the quotes.
    expect(text).toContain('"Linus, Jr."');
    expect(text).toContain('"Grace ""Hopper"""');
  });

  it('exports JSON as an array of objects from the first row as headers', async () => {
    const r = await tool.run({
      files: [xlsxFile()],
      options: { format: 'json', sheet: 'Notes' },
    });
    const text = await r.outputs[0]!.blob.text();
    const parsed = JSON.parse(text) as Record<string, string>[];
    expect(parsed).toEqual([{ x: '1', y: '2' }]);
  });

  it('re-saves the whole book as an XLSX that SheetJS can read back', async () => {
    const r = await tool.run({ files: [xlsxFile()], options: { format: 'xlsx' } });
    expect(r.outputs[0]!.filename).toBe('people.xlsx');
    const bytes = new Uint8Array(await r.outputs[0]!.blob.arrayBuffer());
    const back = XLSX.read(bytes, { type: 'array' });
    expect(back.SheetNames).toEqual(['People', 'Notes']);
    expect(back.Sheets.People!.A1!.v).toBe('name');
  });

  it('selects a sheet by 1-based index', async () => {
    const r = await tool.run({ files: [xlsxFile()], options: { sheet: '2' } });
    const report = JSON.parse(r.report!.output) as { headers: string[]; rows: string[][] };
    expect(report.rows[0]).toEqual(['x', 'y']);
  });

  it('caps the preview to maxRows/maxCols and says so', async () => {
    const r = await tool.run({ files: [xlsxFile()], options: { maxRows: 2, maxCols: 1 } });
    const report = JSON.parse(r.report!.output) as { headers: string[]; rows: string[][] };
    expect(report.headers).toEqual(['A']);
    expect(report.rows).toHaveLength(2);
    expect(r.notes?.join(' ')).toMatch(/preview shows the first 2 rows and 1 column/);
  });

  it('rejects a file that is not a spreadsheet', async () => {
    await expect(
      tool.run({
        files: [new File(['hello world'], 'notes.txt', { type: 'text/plain' })],
        options: {},
      }),
    ).rejects.toThrow(/not a spreadsheet/);
  });

  it('warns that macros are dropped when an .xlsm is re-saved as XLSX', async () => {
    const r = await tool.run({
      files: [new File([makeWorkbookBytes()], 'book.xlsm')],
      options: { format: 'xlsx' },
    });
    expect(r.warnings?.join(' ')).toMatch(/macros are not carried over/);
  });

  it('rejects an unknown sheet name', async () => {
    await expect(tool.run({ files: [xlsxFile()], options: { sheet: 'Nope' } })).rejects.toThrow(
      /no sheet called/i,
    );
  });

  it('rejects an empty file list', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/Choose a spreadsheet/);
  });
});

// Guard: the CSV escaper used by the export path is the same one tested in the
// panel module — re-assert a round trip so the tool and the panel never drift.
describe('CSV escape round trip', () => {
  it('writes fields that parse back to the same values', () => {
    const cells = [['plain', 'a,comma', 'a"quote"', 'line\nbreak', 'trailing,']];
    const csv = toCsvText(cells);
    expect(csv).toBe('plain,"a,comma","a""quote""","line\nbreak","trailing,"');
  });
});

/* -------------------------------------------------------------------------- */
/*  SQL (real sql.js, wasm handed in so the test never fetches)                */
/* -------------------------------------------------------------------------- */

describe('SQL over loaded tables', () => {
  it('runs a query over one table', async () => {
    const SQL = await loadSqlJsForTests();
    const db = new SQL.Database();
    try {
      createTables(db, [
        {
          name: 'people',
          headers: ['name', 'score'],
          rows: [
            ['Ada', 36],
            ['Linus', 54],
          ],
        },
      ]);
      const { table, truncated } = runSqlQuery(
        db,
        'SELECT name, score FROM people WHERE score > 40 ORDER BY score',
        10,
      );
      expect(table.headers).toEqual(['name', 'score']);
      expect(table.rows).toEqual([['Linus', 54]]);
      expect(truncated).toBe(false);
    } finally {
      db.close();
    }
  });

  it('joins two tables on a shared column', async () => {
    const SQL = await loadSqlJsForTests();
    const db = new SQL.Database();
    try {
      createTables(db, [
        {
          name: 'people',
          headers: ['name', 'team'],
          rows: [
            ['Ada', 'A'],
            ['Linus', 'B'],
          ],
        },
        {
          name: 'teams',
          headers: ['code', 'team'],
          rows: [
            ['A', 'Alpha'],
            ['B', 'Beta'],
          ],
        },
      ]);
      const { table } = runSqlQuery(
        db,
        'SELECT p.name, t.team FROM people p JOIN teams t ON p.team = t.code ORDER BY p.name',
        10,
      );
      expect(table).toEqual({
        headers: ['name', 'team'],
        rows: [
          ['Ada', 'Alpha'],
          ['Linus', 'Beta'],
        ],
      });
    } finally {
      db.close();
    }
  });

  it('caps the result rows and reports the cap', async () => {
    const SQL = await loadSqlJsForTests();
    const db = new SQL.Database();
    try {
      createTables(db, [
        {
          name: 'numbers',
          headers: ['n'],
          rows: [[1], [2], [3]],
        },
      ]);
      const { table, truncated } = runSqlQuery(db, 'SELECT n FROM numbers ORDER BY n', 2);
      expect(table.rows).toEqual([[1], [2]]);
      expect(truncated).toBe(true);
    } finally {
      db.close();
    }
  });

  it('refuses a write statement', async () => {
    await expect(
      tool.run({ files: [xlsxFile()], options: { action: 'query', query: 'DELETE FROM people' } }),
    ).rejects.toThrow(/cannot run here/);
  });

  it('requires a query', async () => {
    await expect(
      tool.run({ files: [xlsxFile()], options: { action: 'query', query: '  ' } }),
    ).rejects.toThrow(/Write a SQL query/);
  });
});

/* -------------------------------------------------------------------------- */
/*  Parquet (a tiny file is written by hand, then read with hyparquet)         */
/* -------------------------------------------------------------------------- */

/** Unsigned LEB128, as Thrift Compact writes varints. */
function uvarint(value: number): number[] {
  const bytes: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    bytes.push((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128);
  }
  bytes.push(rest);
  return bytes;
}

function uvarint64(value: bigint): number[] {
  const bytes: number[] = [];
  let rest = value;
  while (rest >= 0x80n) {
    bytes.push(Number(rest & 0x7fn) | 0x80);
    rest >>= 7n;
  }
  bytes.push(Number(rest));
  return bytes;
}

/** Thrift Compact writer for the handful of structs the fixture needs. */
class Compact {
  readonly bytes: number[] = [];
  private last = 0;

  field(id: number, type: number): void {
    this.bytes.push(((id - this.last) << 4) | type);
    this.last = id;
  }
  i32(value: number): void {
    this.bytes.push(...uvarint(value >= 0 ? value * 2 : -value * 2 - 1));
  }
  i64(value: bigint): void {
    this.bytes.push(...uvarint64(value >= 0n ? value * 2n : -value * 2n - 1n));
  }
  binary(text: string): void {
    const bytes = [...new TextEncoder().encode(text)];
    this.bytes.push(...uvarint(bytes.length), ...bytes);
  }
  list(size: number, elementType: number): void {
    this.bytes.push((size << 4) | elementType);
  }
  push(...bytes: number[]): void {
    this.bytes.push(...bytes);
  }
  stop(): void {
    this.bytes.push(0);
    this.last = 0;
  }
}

function struct(write: (out: Compact) => void): number[] {
  const out = new Compact();
  write(out);
  out.stop();
  return out.bytes;
}

/**
 * One required INT32 column named `id`, PLAIN-encoded, uncompressed, in a
 * single data page. Small enough to write by hand, real enough for hyparquet.
 */
function parquetFixture(ids: number[]): ArrayBuffer {
  const values = new Uint8Array(ids.length * 4);
  const valueView = new DataView(values.buffer);
  ids.forEach((id, index) => valueView.setInt32(index * 4, id, true));

  const pageHeader = struct((header) => {
    header.field(1, 5);
    header.i32(0); // DATA_PAGE
    header.field(2, 5);
    header.i32(values.length);
    header.field(3, 5);
    header.i32(values.length);
    header.field(5, 12);
    header.push(
      ...struct((data) => {
        data.field(1, 5);
        data.i32(ids.length);
        data.field(2, 5);
        data.i32(0); // PLAIN
        data.field(3, 5);
        data.i32(3); // RLE
        data.field(4, 5);
        data.i32(3); // RLE
      }),
    );
  });
  const pageSize = pageHeader.length + values.length;
  const dataOffset = 4n; // after the leading "PAR1"

  const metadata = struct((meta) => {
    meta.field(1, 5);
    meta.i32(1); // version
    meta.field(2, 9);
    meta.list(2, 12); // schema: root + one column
    meta.push(
      ...struct((root) => {
        root.field(4, 8);
        root.binary('schema');
        root.field(5, 5);
        root.i32(1);
      }),
      ...struct((leaf) => {
        leaf.field(1, 5);
        leaf.i32(1); // INT32
        leaf.field(3, 5);
        leaf.i32(0); // REQUIRED
        leaf.field(4, 8);
        leaf.binary('id');
      }),
    );
    meta.field(3, 6);
    meta.i64(BigInt(ids.length));
    meta.field(4, 9);
    meta.list(1, 12); // one row group
    meta.push(
      ...struct((group) => {
        group.field(1, 9);
        group.list(1, 12); // one column chunk
        group.push(
          ...struct((chunk) => {
            chunk.field(2, 6);
            chunk.i64(dataOffset);
            chunk.field(3, 12);
            chunk.push(
              ...struct((column) => {
                column.field(1, 5);
                column.i32(1); // INT32
                column.field(2, 9);
                column.list(1, 5);
                column.i32(0); // encodings: PLAIN
                column.field(3, 9);
                column.list(1, 8);
                column.binary('id');
                column.field(4, 5);
                column.i32(0); // UNCOMPRESSED
                column.field(5, 6);
                column.i64(BigInt(ids.length));
                column.field(6, 6);
                column.i64(BigInt(pageSize));
                column.field(7, 6);
                column.i64(BigInt(pageSize));
                column.field(9, 6);
                column.i64(dataOffset);
              }),
            );
          }),
        );
        group.field(2, 6);
        group.i64(BigInt(pageSize));
        group.field(3, 6);
        group.i64(BigInt(ids.length));
      }),
    );
  });

  const tail = new Uint8Array(8);
  new DataView(tail.buffer).setUint32(0, metadata.length, true);
  tail.set([0x50, 0x41, 0x52, 0x31], 4); // "PAR1"

  const bytes = new Uint8Array(4 + pageSize + metadata.length + 8);
  bytes.set([0x50, 0x41, 0x52, 0x31], 0);
  bytes.set(pageHeader, 4);
  bytes.set(values, 4 + pageHeader.length);
  bytes.set(metadata, 4 + pageSize);
  bytes.set(tail, 4 + pageSize + metadata.length);
  return bytes.buffer as ArrayBuffer;
}

describe('Parquet', () => {
  it('reads a hand-built Parquet file', async () => {
    const parsed = await parquetTable(parquetFixture([7, 8, 9]), 100, 10);
    expect(parsed.table).toEqual({
      headers: ['id'],
      rows: [[7], [8], [9]],
    });
    expect(parsed.totalRows).toBe(3);
    expect(parsed.totalCols).toBe(1);
  });

  it('previews a Parquet file through run()', async () => {
    const file = new File([parquetFixture([1, 2])], 'ids.parquet', {
      type: 'application/vnd.apache.parquet',
    });
    const result = await tool.run({ files: [file], options: { action: 'preview' } });
    expect(result.stats?.rows).toBe(2);
    expect(JSON.parse(result.report!.output)).toEqual({
      headers: ['id'],
      rows: [['1'], ['2']],
    });
  });

  it('converts a Parquet file to CSV', async () => {
    const file = new File([parquetFixture([1, 2])], 'ids.parquet');
    const result = await tool.run({ files: [file], options: { format: 'csv' } });
    expect(result.outputs[0]!.filename).toBe('ids.csv');
    expect(await result.outputs[0]!.blob.text()).toBe('id\n1\n2');
  });

  it('rejects a corrupt Parquet file', async () => {
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'bad.parquet');
    await expect(tool.run({ files: [file], options: { action: 'preview' } })).rejects.toThrow(
      /Parquet/,
    );
  });
});
