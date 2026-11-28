/**
 * The data studio — parsing, SQL, charts and export.
 *
 * The panel owns the browser APIs (file drop, live grid, sheet tabs, SQL
 * editor, chart) and hands this module the files and the request. `run()`
 * parses workbooks with SheetJS and Parquet files with hyparquet in the
 * background worker, shows a capped grid preview, runs read-only SQLite
 * (sql.js) queries over the loaded tables — including joins between two files
 * — and produces the requested CSV, JSON or XLSX.
 *
 * Everything is on-device: the files are read here and the converted file is
 * written to disk from the page — no bytes ever leave the tab.
 */
import type { FileToolModule, FileRunInput, FileRunResult, OptionValues } from '@/lib/types';
import type { WorkBook, WorkSheet } from 'xlsx';
import type { SqlJsDatabase, SqlJsModule } from 'sql.js/dist/sql-wasm-browser.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import type { DataTable, DataValue } from '@/components/panels/spreadsheet-viewer-panel';
import {
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  DEFAULT_MAX_COLS,
  DEFAULT_MAX_ROWS,
  isParquetName,
  isSpreadsheetName,
  projectSheet,
  resolveSheetName,
  sheetToTable,
  tableNameFor,
  tableToCsv,
  tableToJson,
  toCsvText,
  toJsonText,
  worksheetSize,
  worksheetToCells,
} from '@/components/panels/spreadsheet-viewer-panel';
import {
  READ_ONLY_HINT,
  classifyStatement,
  quoteIdent,
  refusalMessage,
} from '@/tools/developer/sqlite-viewer.core';
import { meta } from './spreadsheet-viewer.meta';

/** Clamp a numeric option into its sane range. */
function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** A safe output file name: input base + the format's extension. */
export function outputNameFor(name: string, format: string): string {
  const base = (name || 'spreadsheet').replace(/\.[^./\\]+$/, '') || 'spreadsheet';
  const ext = format === 'json' ? 'json' : format === 'xlsx' ? 'xlsx' : 'csv';
  return `${base}.${ext}`;
}

/* -------------------------------------------------------------------------- */
/*  Sources                                                                    */
/* -------------------------------------------------------------------------- */

interface SpreadsheetSource {
  kind: 'sheet';
  wb: WorkBook;
  sheet: WorkSheet;
  sheetName: string;
  sheets: number;
  totalRows: number;
  totalCols: number;
}

interface ParquetSource {
  kind: 'parquet';
  table: DataTable;
  totalRows: number;
  totalCols: number;
}

type Source = SpreadsheetSource | ParquetSource;

interface LoadedTable extends DataTable {
  name: string;
}

/** One value from SQLite or hyparquet, in the shape the grid and CSV use. */
function dataValue(value: unknown): DataValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value;
  if (typeof value === 'bigint') {
    return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return `[${value.length} bytes]`;
  return String(value);
}

async function loadSpreadsheetSource(file: File, sheetOption: unknown): Promise<SpreadsheetSource> {
  const XLSX = await import('xlsx');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let wb: WorkBook;
  try {
    wb = XLSX.read(bytes, { type: 'array' });
  } catch {
    throw new ToolError(
      'This file is not a spreadsheet this tool can read.',
      'SheetJS opens XLSX, XLS, ODS and CSV — check the file and try again.',
    );
  }
  if (!wb.SheetNames.length) {
    throw new ToolError(
      'This workbook has no sheets.',
      'Open a file that holds at least one sheet.',
    );
  }
  let sheetName: string;
  try {
    sheetName = resolveSheetName(wb, sheetOption);
  } catch (error) {
    throw new ToolError(
      error instanceof Error ? error.message : 'The chosen sheet could not be found.',
      'Pick a sheet from the list, or leave it blank for the first sheet.',
    );
  }
  const sheet = wb.Sheets[sheetName]!;
  const { rows, cols } = worksheetSize(sheet);
  return {
    kind: 'sheet',
    wb,
    sheet,
    sheetName,
    sheets: wb.SheetNames.length,
    totalRows: rows,
    totalCols: cols,
  };
}

/**
 * Read a Parquet file with hyparquet. The module is ESM-only and only fetched
 * when a `.parquet` is opened, so every other run stays lean.
 */
export async function parquetTable(
  buffer: ArrayBuffer,
  maxRows: number,
  maxCols = MAX_TABLE_COLS,
): Promise<{ table: DataTable; totalRows: number; totalCols: number }> {
  const { parquetMetadataAsync, parquetReadObjects, parquetSchema } = await import('hyparquet');
  const metadata = await parquetMetadataAsync(buffer);
  const allHeaders = parquetSchema(metadata).children.map((child) => child.element.name);
  const headers = allHeaders.slice(0, Math.max(1, maxCols));
  const totalRows = Number(metadata.num_rows);
  const rowEnd = Math.min(totalRows, Math.max(0, maxRows));
  const objects =
    rowEnd > 0
      ? await parquetReadObjects({ file: buffer, rowStart: 0, rowEnd, columns: headers })
      : [];
  const rows = objects.map((row) => headers.map((header) => dataValue(row[header])));
  return { table: { headers, rows }, totalRows, totalCols: allHeaders.length };
}

async function loadParquetSource(file: File): Promise<ParquetSource> {
  let parsed: { table: DataTable; totalRows: number; totalCols: number };
  try {
    parsed = await parquetTable(await file.arrayBuffer(), MAX_TABLE_ROWS, MAX_TABLE_COLS);
  } catch {
    throw new ToolError(
      'This file is not a Parquet file this tool can read.',
      'hyparquet reads Apache Parquet files — check the file and try again.',
    );
  }
  return { kind: 'parquet', ...parsed };
}

async function loadSource(file: File, sheetOption: unknown): Promise<Source> {
  if (file.size === 0) {
    throw new ToolError('That file is empty.', 'Choose a file with some rows in it.');
  }
  // SheetJS parses almost any bytes as CSV, so the file kind is checked by name
  // before anything is read — a stray .json or .txt never becomes a column.
  if (isParquetName(file.name)) return loadParquetSource(file);
  if (!isSpreadsheetName(file.name)) {
    throw new ToolError(
      `“${file.name}” is not a spreadsheet or Parquet file.`,
      'Open an XLSX, XLS, ODS, CSV or Parquet file.',
    );
  }
  return loadSpreadsheetSource(file, sheetOption);
}

/** The capped grid the workbench shows, with headers as strings. */
function previewTable(
  source: Source,
  maxRows: number,
  maxCols: number,
): { headers: string[]; rows: string[][]; truncated: boolean } {
  if (source.kind === 'sheet') {
    const projection = projectSheet(source.sheet, maxRows, maxCols);
    return {
      headers: projection.columnLabels,
      rows: projection.cells,
      truncated: projection.truncated,
    };
  }
  return {
    headers: source.table.headers.slice(0, maxCols),
    rows: source.table.rows
      .slice(0, maxRows)
      .map((row) => row.slice(0, maxCols).map((value) => (value === null ? '' : String(value)))),
    truncated: source.totalRows > maxRows || source.totalCols > maxCols,
  };
}

/* -------------------------------------------------------------------------- */
/*  SQLite                                                                     */
/* -------------------------------------------------------------------------- */

/** The loaded sql.js module, cached for the lifetime of the worker. */
let sqlJsPromise: Promise<SqlJsModule> | null = null;

/**
 * Load sql.js once, pointing it at the bundled (same-origin) `.wasm`. The glue
 * is a dynamic import so it only lands in the chunk for a query run; a failed
 * load is not cached, so a transient fetch failure can be retried.
 */
async function loadSqlJs(): Promise<SqlJsModule> {
  sqlJsPromise ??= (async () => {
    const { default: initSqlJs } = await import('sql.js/dist/sql-wasm-browser.js');
    return initSqlJs({
      locateFile: (file) => (file === 'sql-wasm-browser.wasm' ? wasmUrl : file),
    });
  })().catch((error: unknown) => {
    sqlJsPromise = null;
    throw error;
  });
  return sqlJsPromise;
}

/** Create one table per loaded file and insert its rows. */
export function createTables(db: SqlJsDatabase, tables: LoadedTable[]): void {
  for (const table of tables) {
    if (table.headers.length === 0) continue;
    db.run(
      `CREATE TABLE ${quoteIdent(table.name)} (${table.headers
        .map((header) => quoteIdent(header))
        .join(', ')})`,
    );
    const insert = `INSERT INTO ${quoteIdent(table.name)} VALUES (${table.headers
      .map(() => '?')
      .join(', ')})`;
    db.run('BEGIN');
    for (const row of table.rows)
      db.run(
        insert,
        row.map((value) => value ?? null),
      );
    db.run('COMMIT');
  }
}

/** Run one read-only statement and cap the returned rows. */
export function runSqlQuery(
  db: SqlJsDatabase,
  sql: string,
  maxRows: number,
): { table: DataTable; truncated: boolean } {
  const results = db.exec(sql);
  const last = results[results.length - 1];
  if (!last) return { table: { headers: [], rows: [] }, truncated: false };
  const rows = last.values.map((row) => row.map(dataValue));
  return {
    table: { headers: last.columns.map(String), rows: rows.slice(0, maxRows) },
    truncated: rows.length > maxRows,
  };
}

/* -------------------------------------------------------------------------- */
/*  Run                                                                        */
/* -------------------------------------------------------------------------- */

function tableFromSource(source: Source): DataTable {
  return source.kind === 'sheet'
    ? sheetToTable(source.sheet, MAX_TABLE_ROWS, MAX_TABLE_COLS)
    : source.table;
}

async function runQuery(
  input: FileRunInput,
  o: OptionValues,
  maxRows: number,
): Promise<FileRunResult> {
  const files = input.files.slice(0, 2);
  if (files.length === 0) {
    throw new ToolError(
      'Choose a spreadsheet or Parquet file.',
      'Load one or two files, then run a query over their tables.',
    );
  }
  const query = typeof o.query === 'string' ? o.query.trim() : '';
  if (!query) {
    throw new ToolError('Write a SQL query.', 'For example: SELECT * FROM my_table LIMIT 20;');
  }
  const classified = classifyStatement(query);
  if (classified.kind !== 'read') {
    throw new ToolError(
      refusalMessage(classified) ??
        'Only a SELECT, WITH, VALUES, TABLE or EXPLAIN query can run here.',
      READ_ONLY_HINT,
    );
  }

  input.onProgress?.(0.1, 'Reading the files');
  const sources: { name: string; source: Source }[] = [];
  const taken: string[] = [];
  for (const [index, file] of files.entries()) {
    const name = tableNameFor(file.name, index, taken);
    taken.push(name);
    sources.push({ name, source: await loadSource(file, index === 0 ? o.sheet : '') });
  }

  const SQL = await loadSqlJs();
  input.onProgress?.(0.6, 'Loading the tables');
  const db = new SQL.Database();
  try {
    createTables(
      db,
      sources.map(({ name, source }) => ({ name, ...tableFromSource(source) })),
    );
    input.onProgress?.(0.8, 'Running the query');
    const { table, truncated } = runSqlQuery(db, classified.sql, maxRows);

    const notes: string[] = [];
    for (const { name, source } of sources) {
      if (source.totalRows > MAX_TABLE_ROWS) {
        notes.push(
          `Table “${name}” covers the first ${MAX_TABLE_ROWS.toLocaleString()} rows of the file.`,
        );
      }
    }
    if (table.headers.length === 0) {
      notes.push('The statement returned no result set.');
    } else if (truncated) {
      notes.push(`Only the first ${maxRows.toLocaleString()} rows of the result are shown.`);
    }

    return {
      outputs: [],
      report: {
        output: JSON.stringify(table),
        render: 'table',
      },
      stats: {
        rows: table.rows.length,
        cols: table.headers.length,
        tables: sources.length,
      },
      notes: notes.length ? notes : undefined,
    };
  } finally {
    db.close();
  }
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const action = o.action === 'preview' || o.action === 'query' ? o.action : 'convert';
  const format =
    typeof o.format === 'string' && ['csv', 'json', 'xlsx'].includes(o.format) ? o.format : 'csv';
  const maxRows = clampInt(o.maxRows, 1, 1000, DEFAULT_MAX_ROWS);
  const maxCols = clampInt(o.maxCols, 1, 200, DEFAULT_MAX_COLS);

  if (action === 'query') return runQuery(input, o, maxRows);

  if (!input.files.length) {
    throw new ToolError(
      'Choose a spreadsheet or Parquet file.',
      'XLSX, XLS, ODS, CSV and Parquet are supported.',
    );
  }
  const file = input.files[0]!;
  input.onProgress?.(
    0.15,
    isParquetName(file.name) ? 'Reading the Parquet file' : 'Reading the workbook',
  );
  const source = await loadSource(file, o.sheet);

  if (action === 'preview') {
    const preview = previewTable(source, maxRows, maxCols);
    const notes: string[] = [];
    if (source.kind === 'parquet') {
      if (preview.truncated) {
        notes.push(
          `Showing the first ${maxRows.toLocaleString()} rows and ${maxCols.toLocaleString()} columns. Queries and exports cover the first ${MAX_TABLE_ROWS.toLocaleString()} rows.`,
        );
      } else if (source.totalRows > MAX_TABLE_ROWS) {
        notes.push(`Queries and exports cover the first ${MAX_TABLE_ROWS.toLocaleString()} rows.`);
      }
    } else if (preview.truncated) {
      notes.push(
        `The preview shows the first ${maxRows.toLocaleString()} rows and ${maxCols.toLocaleString()} columns — the export uses the whole sheet.`,
      );
    }
    return {
      outputs: [],
      report: {
        output: JSON.stringify({ headers: preview.headers, rows: preview.rows }),
        render: 'table',
      },
      stats: {
        rows: source.totalRows,
        cols: source.totalCols,
        format,
      },
      notes: notes.length ? notes : undefined,
    };
  }

  input.onProgress?.(0.7, 'Converting');
  const filename = outputNameFor(file.name, format);
  const warnings: string[] = [];
  const notes: string[] = [];

  if (source.kind === 'sheet') {
    const XLSX = await import('xlsx');
    const preview = projectSheet(source.sheet, maxRows, maxCols);
    if (preview.truncated) {
      notes.push(
        `The preview shows the first ${maxRows.toLocaleString()} rows and ${maxCols.toLocaleString()} columns — the export uses the whole sheet.`,
      );
    }
    let blob: Blob;
    if (format === 'csv') {
      blob = new Blob([toCsvText(worksheetToCells(source.sheet))], {
        type: 'text/csv;charset=utf-8',
      });
    } else if (format === 'json') {
      blob = new Blob([toJsonText(worksheetToCells(source.sheet))], {
        type: 'application/json;charset=utf-8',
      });
    } else {
      const out = XLSX.write(source.wb, {
        bookType: 'xlsx',
        type: 'array',
        compression: true,
      }) as ArrayBuffer;
      blob = new Blob([out], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    }
    if (source.totalRows * source.totalCols > 1_000_000) {
      warnings.push(
        'This sheet has over a million cells. Converting the whole sheet may take a moment in the background worker.',
      );
    }
    if (format === 'xlsx' && /\.(xlsm|xlsb)$/i.test(file.name)) {
      warnings.push('Re-saved as a modern XLSX — VBA macros are not carried over.');
    }
    if (source.totalRows > MAX_TABLE_ROWS) {
      notes.push(
        `SQL queries cover the first ${MAX_TABLE_ROWS.toLocaleString()} rows of this sheet; the converted file uses the whole sheet.`,
      );
    }
    input.onProgress?.(1, 'Done');
    return {
      outputs: [{ filename, blob }],
      report: {
        output: JSON.stringify({ headers: preview.columnLabels, rows: preview.cells }),
        render: 'table',
      },
      stats: {
        sheets: source.sheets,
        rows: source.totalRows,
        cols: source.totalCols,
        cells: source.totalRows * source.totalCols,
        format,
        bytes: blob.size,
      },
      notes: notes.length ? notes : undefined,
      warnings: warnings.length ? warnings : undefined,
    };
  }

  const XLSX = await import('xlsx');
  let blob: Blob;
  if (format === 'csv') {
    blob = new Blob([tableToCsv(source.table)], { type: 'text/csv;charset=utf-8' });
  } else if (format === 'json') {
    blob = new Blob([tableToJson(source.table)], { type: 'application/json;charset=utf-8' });
  } else {
    const sheet = XLSX.utils.aoa_to_sheet([
      source.table.headers,
      ...source.table.rows.map((row) => row.map((value) => value ?? '')),
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Data');
    const out = XLSX.write(wb, {
      bookType: 'xlsx',
      type: 'array',
      compression: true,
    }) as ArrayBuffer;
    blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }
  if (source.totalRows > MAX_TABLE_ROWS) {
    notes.push(
      `The converted file covers the first ${MAX_TABLE_ROWS.toLocaleString()} rows of the Parquet file.`,
    );
  }
  input.onProgress?.(1, 'Done');
  const preview = previewTable(source, maxRows, maxCols);
  return {
    outputs: [{ filename, blob }],
    report: {
      output: JSON.stringify({ headers: preview.headers, rows: preview.rows }),
      render: 'table',
    },
    stats: {
      rows: source.totalRows,
      cols: source.totalCols,
      format,
      bytes: blob.size,
    },
    notes: notes.length ? notes : undefined,
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
