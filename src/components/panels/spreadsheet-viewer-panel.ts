/**
 * The spreadsheet viewer panel.
 *
 * The pure maths live here so they are testable without a DOM: turning a
 * SheetJS worksheet into a capped grid, labelling columns, escaping CSV and
 * folding a sheet into a JSON array of objects. The panel mounts that logic
 * over a file drop zone — it parses the workbook with SheetJS (loaded on
 * demand from this origin, never a CDN), lets the user switch sheets and scan
 * the preview, then hands the chosen sheet and format to the tool's `run()` so
 * the real export (CSV / JSON / XLSX) happens in the background worker.
 *
 * Nothing here talks to the network: the workbook is read on this device.
 */
import type { CellObject, WorkBook, WorkSheet } from 'xlsx';
import type { FileRunResult } from '@/lib/types';
import { createDropZone, downloadBlob } from '@/lib/files';
import { escapeHtml, formatBytes } from '@/lib/format';
import {
  clearError,
  createRun,
  renderFileOutputs,
  renderTextResult,
  showError,
} from '../workbench/shared';

/** Default preview window, so a huge sheet still opens instantly. */
export const DEFAULT_MAX_ROWS = 200;
export const DEFAULT_MAX_COLS = 30;

/** The export formats the tool understands. */
export type ExportFormat = 'csv' | 'json' | 'xlsx';

/* -------------------------------------------------------------------------- */
/*  Column labels and cell text                                                */
/* -------------------------------------------------------------------------- */

/** `0 → A`, `25 → Z`, `26 → AA`, `51 → AZ` … — Excel-style column letters. */
export function columnLabel(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/**
 * The text a cell shows: its formatted text when SheetJS produced one (dates
 * and numbers then read exactly as they do in the spreadsheet app), otherwise
 * the raw value.
 */
export function cellDisplayText(cell: CellObject | undefined): string {
  if (!cell) return '';
  if (typeof cell.w === 'string' && cell.w !== '') return cell.w;
  if (cell.v === undefined || cell.v === null) return '';
  return String(cell.v);
}

/** The used extent of a worksheet, read from its `!ref` range. Empty → 0×0. */
export function worksheetSize(ws: WorkSheet): { rows: number; cols: number } {
  const ref = ws['!ref'];
  if (typeof ref !== 'string' || ref === '') return { rows: 0, cols: 0 };
  const colon = ref.indexOf(':');
  const last = colon >= 0 ? ref.slice(colon + 1) : ref;
  // The far corner, "C10", carries the width and the height.
  const match = /([A-Z]+)(\d+)$/.exec(last.replace(/\$/g, ''));
  if (!match) return { rows: 0, cols: 0 };
  let cols = 0;
  for (const ch of match[1]!) cols = cols * 26 + (ch.charCodeAt(0) - 64);
  return { rows: Number(match[2]), cols };
}

/* -------------------------------------------------------------------------- */
/*  Grid projection                                                            */
/* -------------------------------------------------------------------------- */

/** A capped preview of a worksheet, plus the sheet's true dimensions. */
export interface GridProjection {
  /** Absolute column labels, one per shown column. */
  columnLabels: string[];
  /** Absolute 1-based row numbers, one per shown row. */
  rowNumbers: number[];
  /** The shown cells, capped to `maxRows` × `maxCols`. */
  cells: string[][];
  /** The sheet's full used size. */
  totalRows: number;
  totalCols: number;
  shownRows: number;
  shownCols: number;
  /** True when a dimension was cut down to the cap. */
  truncatedRows: boolean;
  truncatedCols: boolean;
  /** True when either dimension was cut down. */
  truncated: boolean;
}

/**
 * Project a worksheet onto a bounded grid for display. Only the cells inside
 * the cap are read, so a million-row sheet still opens instantly.
 */
export function projectSheet(ws: WorkSheet, maxRows: number, maxCols: number): GridProjection {
  const { rows: totalRows, cols: totalCols } = worksheetSize(ws);
  const rows = Math.min(Math.max(1, Math.floor(maxRows) || 1), totalRows);
  const cols = Math.min(Math.max(1, Math.floor(maxCols) || 1), totalCols);

  const cells: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < cols; c++) {
      row.push(cellDisplayText(ws[`${columnLabel(c)}${r + 1}`] as CellObject | undefined));
    }
    cells.push(row);
  }

  return {
    columnLabels: Array.from({ length: cols }, (_, c) => columnLabel(c)),
    rowNumbers: Array.from({ length: rows }, (_, r) => r + 1),
    cells,
    totalRows,
    totalCols,
    shownRows: rows,
    shownCols: cols,
    truncatedRows: totalRows > rows,
    truncatedCols: totalCols > cols,
    truncated: totalRows > rows || totalCols > cols,
  };
}

/** The sheet's full used range as text — un-capped, for export. */
export function worksheetToCells(ws: WorkSheet): string[][] {
  const { rows, cols } = worksheetSize(ws);
  const cells: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < cols; c++) {
      row.push(cellDisplayText(ws[`${columnLabel(c)}${r + 1}`] as CellObject | undefined));
    }
    cells.push(row);
  }
  return cells;
}

/* -------------------------------------------------------------------------- */
/*  Header detection                                                           */
/* -------------------------------------------------------------------------- */

/**
 * A cheap guess at whether the first row is a header row. It only annotates the
 * preview — the JSON export always treats the first row as the headers.
 */
export function detectHeaderRow(ws: WorkSheet): boolean {
  const { cols } = worksheetSize(ws);
  if (cols === 0) return false;
  let text = 0;
  let filled = 0;
  for (let c = 0; c < cols; c++) {
    const cell = ws[`${columnLabel(c)}1`] as CellObject | undefined;
    if (!cell || cell.v === undefined || cell.v === null || cell.v === '') continue;
    filled += 1;
    if (cell.t === 's' || typeof cell.v === 'string') text += 1;
  }
  return filled > 0 && text / filled >= 0.75;
}

/* -------------------------------------------------------------------------- */
/*  CSV export escaping                                                        */
/* -------------------------------------------------------------------------- */

/** Escape one field for RFC 4180 CSV: quote when needed, and double any `"`. */
export function csvEscape(field: string): string {
  const s = field ?? '';
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Join a matrix of text cells into a CSV document. Blank rows are dropped and
 * lines end with LF — the same convention `csv-to-json` reads back.
 */
export function toCsvText(cells: string[][]): string {
  return cells
    .map((row) => row.map(csvEscape).join(','))
    .filter((line) => line !== '' && !/^,*$/.test(line))
    .join('\n');
}

/* -------------------------------------------------------------------------- */
/*  JSON export                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Fold a matrix into a JSON array of objects, using the first non-empty row as
 * the object keys. Returns a pretty-printed JSON string (`[]` for no rows).
 */
export function toJsonText(cells: string[][]): string {
  const rows = cells.filter((row) => row.some((cell) => cell !== ''));
  if (rows.length === 0) return '[]';
  const headers = rows[0]!;
  const objects: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]!;
    const obj: Record<string, string> = {};
    headers.forEach((header, c) => {
      obj[header || `col${c + 1}`] = row[c] ?? '';
    });
    objects.push(obj);
  }
  return JSON.stringify(objects, null, 2);
}

/* -------------------------------------------------------------------------- */
/*  Data tables for SQL, charts and result export                              */
/* -------------------------------------------------------------------------- */

/**
 * Rows loaded into SQLite are capped so a huge CSV cannot exhaust the worker.
 * The same cap bounds a Parquet preview and a Parquet conversion.
 */
export const MAX_TABLE_ROWS = 50_000;
export const MAX_TABLE_COLS = 200;

/** A cell value SQLite can hold: text, a real number, or nothing. */
export type DataValue = string | number | null;

/** A header row plus data rows — the shape the grid, SQL and charts share. */
export interface DataTable {
  headers: string[];
  rows: DataValue[][];
}

/** A cell as data: numbers stay numbers so SQL can sum them. */
export function cellDataValue(cell: CellObject | undefined): DataValue {
  if (!cell || cell.v === undefined || cell.v === null) return null;
  if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? cell.v : null;
  if (typeof cell.v === 'boolean') return cell.v ? 1 : 0;
  if (cell.v instanceof Date) return cell.v.toISOString();
  return String(cell.v);
}

/** Header names that work as SQLite columns: never blank, never repeated. */
export function uniqueHeaders(headers: DataValue[]): string[] {
  const seen = new Set<string>();
  return headers.map((header, index) => {
    const base = String(header ?? '').trim() || `col${index + 1}`;
    let name = base;
    let n = 2;
    while (seen.has(name.toLowerCase())) name = `${base}_${n++}`;
    seen.add(name.toLowerCase());
    return name;
  });
}

/** The first non-empty row becomes the header; blank rows are dropped. */
export function tableFromMatrix(matrix: DataValue[][]): DataTable {
  const rows = matrix.filter((row) => row.some((value) => value !== null && value !== ''));
  if (rows.length === 0) return { headers: [], rows: [] };
  return { headers: uniqueHeaders(rows[0]!), rows: rows.slice(1) };
}

/** Read a worksheet into SQL-ready rows, capped to the table limits. */
export function sheetToTable(
  ws: WorkSheet,
  maxRows = MAX_TABLE_ROWS,
  maxCols = MAX_TABLE_COLS,
): DataTable {
  const { rows, cols } = worksheetSize(ws);
  const height = Math.min(Math.max(0, maxRows), rows);
  const width = Math.min(Math.max(0, maxCols), cols);
  const matrix: DataValue[][] = [];
  for (let r = 0; r < height; r++) {
    const row: DataValue[] = [];
    for (let c = 0; c < width; c++) {
      row.push(cellDataValue(ws[`${columnLabel(c)}${r + 1}`] as CellObject | undefined));
    }
    matrix.push(row);
  }
  return tableFromMatrix(matrix);
}

/** A table name SQLite accepts, derived from the file name and deduplicated. */
export function tableNameFor(fileName: string, index: number, taken: string[] = []): string {
  const base = (fileName || '')
    .replace(/\.[^./\\]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const start = base === '' ? `table_${index + 1}` : /^[0-9]/.test(base) ? `t_${base}` : base;
  const used = new Set(taken.map((name) => name.toLowerCase()));
  let name = start;
  let n = 2;
  while (used.has(name)) name = `${start}_${n++}`;
  return name;
}

/** Parquet files are read by hyparquet, not SheetJS. */
export function isParquetName(name: string): boolean {
  return /\.parquet$/i.test(name);
}

/** Back to strings for the CSV writer and the preview grid. */
export function tableToCells(table: DataTable): string[][] {
  return [
    table.headers,
    ...table.rows.map((row) => row.map((value) => (value === null ? '' : String(value)))),
  ];
}

export function tableToCsv(table: DataTable): string {
  return toCsvText(tableToCells(table));
}

/** Query results keep numbers as numbers (unlike the sheet export). */
export function tableToJson(table: DataTable): string {
  const objects = table.rows.map((row) => {
    const obj: Record<string, DataValue> = {};
    table.headers.forEach((header, index) => {
      obj[header] = row[index] ?? null;
    });
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

/** Read the `{headers, rows}` report the tool returns; null for anything else. */
export function parseReportTable(output: string): DataTable | null {
  try {
    const parsed = JSON.parse(output) as { headers?: unknown; rows?: unknown };
    if (!Array.isArray(parsed.headers) || !Array.isArray(parsed.rows)) return null;
    const headers = parsed.headers.map((value) => String(value));
    const rows = parsed.rows
      .filter((row): row is unknown[] => Array.isArray(row))
      .map((row) =>
        row.map((value) =>
          typeof value === 'number'
            ? value
            : value === null || value === undefined
              ? null
              : String(value),
        ),
      );
    return { headers, rows };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Charts                                                                     */
/* -------------------------------------------------------------------------- */

export type ChartKind = 'bar' | 'line' | 'pie';

const CHART_COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#65a30d',
];

/** First column = labels, second column = numbers; at most 24 points. */
export function chartPoints(table: DataTable): { label: string; value: number }[] {
  return table.rows
    .map((row) => ({
      label: row[0] === null ? '' : String(row[0]),
      value: typeof row[1] === 'number' ? row[1] : Number(row[1]),
    }))
    .filter((point) => Number.isFinite(point.value))
    .slice(0, 24);
}

/** A self-contained SVG (no DOM APIs, so it is testable in Node). */
export function renderChartSvg(
  kind: ChartKind,
  table: DataTable,
  width = 640,
  height = 280,
): string {
  const points = chartPoints(table);
  if (points.length === 0) return '';
  const title = `${kind === 'pie' ? 'Pie' : kind === 'line' ? 'Line' : 'Bar'} chart of ${escapeHtml(
    table.headers[1] ?? 'value',
  )} by ${escapeHtml(table.headers[0] ?? 'label')}`;

  if (kind === 'pie') {
    const positive = points.filter((point) => point.value > 0).slice(0, 8);
    if (positive.length === 0) return '';
    const total = positive.reduce((sum, point) => sum + point.value, 0);
    const cx = 150;
    const cy = height / 2;
    const radius = Math.min(cx, cy) - 16;
    let angle = -Math.PI / 2;
    const slices = positive
      .map((point, index) => {
        const sweep = (point.value / total) * Math.PI * 2;
        const x1 = cx + radius * Math.cos(angle);
        const y1 = cy + radius * Math.sin(angle);
        angle += sweep;
        const x2 = cx + radius * Math.cos(angle);
        const y2 = cy + radius * Math.sin(angle);
        const large = sweep > Math.PI ? 1 : 0;
        const percent = Math.round((point.value / total) * 100);
        return `<path d="M${cx} ${cy} L${x1.toFixed(1)} ${y1.toFixed(1)} A${radius} ${radius} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${CHART_COLORS[index % CHART_COLORS.length]}"><title>${escapeHtml(point.label)}: ${point.value} (${percent}%)</title></path>`;
      })
      .join('');
    const legend = positive
      .map((point, index) => {
        const y = 24 + index * 18;
        return `<rect x="320" y="${y - 9}" width="10" height="10" fill="${CHART_COLORS[index % CHART_COLORS.length]}" /><text x="336" y="${y}" font-size="12" fill="currentColor">${escapeHtml(point.label.length > 10 ? `${point.label.slice(0, 9)}…` : point.label)}</text>`;
      })
      .join('');
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}" class="h-auto w-full">${slices}${legend}</svg>`;
  }

  const margin = { top: 16, right: 16, bottom: 40, left: 56 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const values = points.map((point) => point.value);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values) === min ? min + 1 : Math.max(0, ...values);
  const y = (value: number): number => margin.top + ((max - value) / (max - min)) * plotH;
  const x = (index: number): number =>
    margin.left + (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW);
  const zero = y(0);
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  const xLabels = points
    .map((point, index) =>
      index % labelEvery === 0 || index === points.length - 1
        ? `<text x="${x(index).toFixed(1)}" y="${height - 12}" font-size="11" fill="currentColor" text-anchor="middle">${escapeHtml(point.label.length > 10 ? `${point.label.slice(0, 9)}…` : point.label)}</text>`
        : '',
    )
    .join('');
  const axis = `<line x1="${margin.left}" y1="${zero}" x2="${width - margin.right}" y2="${zero}" stroke="currentColor" stroke-opacity="0.25" />`;
  const body =
    kind === 'line'
      ? `<polyline fill="none" stroke="rgb(var(--accent))" stroke-width="2" points="${points
          .map((point, index) => `${x(index).toFixed(1)},${y(point.value).toFixed(1)}`)
          .join(' ')}" />${points
          .map(
            (point, index) =>
              `<circle cx="${x(index).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="2.5" fill="rgb(var(--accent))"><title>${escapeHtml(point.label)}: ${point.value}</title></circle>`,
          )
          .join('')}`
      : points
          .map((point, index) => {
            const barW = Math.max(2, (plotW / points.length) * 0.7);
            const top = Math.min(y(point.value), zero);
            const barH = Math.max(1, Math.abs(y(point.value) - zero));
            return `<rect x="${(x(index) - barW / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="2" fill="rgb(var(--accent))"><title>${escapeHtml(point.label)}: ${point.value}</title></rect>`;
          })
          .join('');

  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}" class="h-auto w-full">${axis}${body}${xLabels}</svg>`;
}

/* -------------------------------------------------------------------------- */
/*  Workbook metadata                                                          */
/* -------------------------------------------------------------------------- */

/** One entry per sheet, for the tab bar and the summary line. */
export interface SheetSummary {
  name: string;
  index: number;
  rows: number;
  cols: number;
}

/** Every sheet in the workbook with its live size. */
export function sheetSummaries(wb: WorkBook): SheetSummary[] {
  return wb.SheetNames.map((name, index) => {
    const ws = wb.Sheets[name];
    const size = ws ? worksheetSize(ws) : { rows: 0, cols: 0 };
    return { name, index, rows: size.rows, cols: size.cols };
  });
}

/**
 * Resolve the `sheet` option — a sheet name or a 1-based index — to a real
 * sheet name. Blank picks the first sheet; an unknown name is an error the user
 * can act on. Pure, so `run()` and the panel agree on which sheet is meant.
 */
export function resolveSheetName(wb: WorkBook, sheetOption: unknown): string {
  const names = wb.SheetNames;
  if (names.length === 0) throw new Error('This workbook has no sheets.');
  const value = typeof sheetOption === 'string' ? sheetOption.trim() : '';
  if (value === '') return names[0]!;
  if (names.includes(value)) return value;
  const index = Number(value);
  if (Number.isInteger(index) && index >= 1 && index <= names.length) return names[index - 1]!;
  throw new Error(`There is no sheet called “${value}”.`);
}

/* -------------------------------------------------------------------------- */
/*  File kinds                                                                 */
/* -------------------------------------------------------------------------- */

/** Extensions SheetJS can read as a workbook. */
export const SPREADSHEET_EXTENSIONS = ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'csv', 'tsv'];

/**
 * Whether a file name looks like a spreadsheet this tool can open.
 *
 * SheetJS parses almost any bytes as CSV rather than failing, so a text file
 * with the wrong extension would silently become a one-cell workbook. Checking
 * the name keeps that from happening.
 */
export function isSpreadsheetName(name: string): boolean {
  const match = /\.([A-Za-z0-9]+)$/.exec(name ?? '');
  return match ? SPREADSHEET_EXTENSIONS.includes(match[1]!.toLowerCase()) : false;
}

/* -------------------------------------------------------------------------- */
/*  SheetJS                                                                    */
/* -------------------------------------------------------------------------- */

/** The slice of SheetJS this panel calls — `read` — loaded on demand. */
interface XlsxModule {
  read(data: Uint8Array, options: { type: 'array' }): WorkBook;
}

let xlsxPromise: Promise<XlsxModule> | null = null;

/**
 * Load SheetJS once, lazily.
 *
 * A static import would put the ~1 MB parser in the panel chunk, which loads
 * the moment the tool page opens; the module is only fetched when a file is
 * actually chosen. It is bundled from `node_modules` by the build, so it is
 * served from this origin — there is no CDN request.
 */
function loadXlsx(): Promise<XlsxModule> {
  xlsxPromise ??= import('xlsx');
  return xlsxPromise;
}

/** Parse a workbook from a file, or throw a message the user can act on. */
export async function parseWorkbook(file: File): Promise<WorkBook> {
  if (!isSpreadsheetName(file.name)) {
    throw new Error('This file is not a spreadsheet this tool can read (XLSX, XLS, ODS or CSV).');
  }
  const XLSX = await loadXlsx();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let wb: WorkBook;
  try {
    wb = XLSX.read(bytes, { type: 'array' });
  } catch {
    throw new Error('This file is not a spreadsheet this tool can read (XLSX, XLS, ODS or CSV).');
  }
  if (!wb.SheetNames.length) {
    throw new Error('This file has no sheets to show.');
  }
  return wb;
}

/* -------------------------------------------------------------------------- */
/*  Panel state                                                                */
/* -------------------------------------------------------------------------- */

export interface GridViewModel {
  tabs: SheetSummary[];
  activeIndex: number;
  projection: GridProjection;
  /** Whether the first row reads as a header (shown as a hint). */
  headerLooksLikeHeader: boolean;
}

/** Build the whole view model for a workbook and a selected sheet. */
export function buildGridViewModel(
  wb: WorkBook,
  activeIndex: number,
  maxRows: number,
  maxCols: number,
): GridViewModel {
  const tabs = sheetSummaries(wb);
  const index = Math.min(Math.max(0, activeIndex), Math.max(0, tabs.length - 1));
  const ws = wb.Sheets[tabs[index]?.name ?? ''];
  return {
    tabs,
    activeIndex: index,
    projection: projectSheet(ws ?? ({} as WorkSheet), maxRows, maxCols),
    headerLooksLikeHeader: ws ? detectHeaderRow(ws) : false,
  };
}

/** "3 columns · 1,204 rows · showing the first 200" — the summary line. */
export function describeSheet(view: GridViewModel): string {
  const { projection } = view;
  const rows = projection.totalRows.toLocaleString();
  const cols = projection.totalCols.toLocaleString();
  if (!projection.truncated) {
    return `${rows} row${projection.totalRows === 1 ? '' : 's'} × ${cols} column${projection.totalCols === 1 ? '' : 's'}.`;
  }
  const shown = `${projection.shownRows.toLocaleString()} row${projection.shownRows === 1 ? '' : 's'}`;
  const shownCols = `${projection.shownCols.toLocaleString()} column${projection.shownCols === 1 ? '' : 's'}`;
  return `Showing the first ${shown} and ${shownCols} of ${rows} rows × ${cols} columns. The export uses the whole sheet.`;
}

/* -------------------------------------------------------------------------- */
/*  Mount                                                                      */
/* -------------------------------------------------------------------------- */

/** Mount the spreadsheet panel into a `[data-spreadsheet-viewer-panel]` element. */
export function mountSpreadsheetViewerPanel(root: HTMLElement): void {
  const toolId = root.dataset.toolId || 'spreadsheet-viewer';
  const dropEl = root.querySelector<HTMLElement>('[data-drop]')!;
  const listEl = root.querySelector<HTMLUListElement>('[data-file-list]')!;
  const statusEl = root.querySelector<HTMLElement>('[data-status]')!;
  const tabsEl = root.querySelector<HTMLElement>('[data-tabs]')!;
  const gridEl = root.querySelector<HTMLElement>('[data-grid]')!;
  const summaryEl = root.querySelector<HTMLElement>('[data-summary]')!;
  const headerHintEl = root.querySelector<HTMLElement>('[data-header-hint]')!;
  const rowsSel = root.querySelector<HTMLSelectElement>('[data-max-rows]')!;
  const formatSel = root.querySelector<HTMLSelectElement>('[data-format]')!;
  const runBtn = root.querySelector<HTMLButtonElement>('[data-run]')!;
  const cancelBtn = root.querySelector<HTMLButtonElement>('[data-cancel]')!;
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const errorBox = root.querySelector<HTMLElement>('[data-error]')!;
  const progressWrap = root.querySelector<HTMLElement>('[data-progress-wrap]')!;
  const progressBar = root.querySelector<HTMLElement>('[data-progress-bar]')!;
  const progressMsg = root.querySelector<HTMLElement>('[data-progress-msg]')!;
  const resultWrap = root.querySelector<HTMLElement>('[data-result-wrap]')!;
  const reportEl = root.querySelector<HTMLElement>('[data-report]')!;
  const outputsEl = root.querySelector<HTMLUListElement>('[data-outputs]')!;
  const notesEl = root.querySelector<HTMLUListElement>('[data-notes]')!;
  const joinDropEl = root.querySelector<HTMLElement>('[data-join-drop]')!;
  const joinListEl = root.querySelector<HTMLUListElement>('[data-join-list]')!;
  const tableNamesEl = root.querySelector<HTMLElement>('[data-table-names]')!;
  const sqlEl = root.querySelector<HTMLTextAreaElement>('[data-sql]')!;
  const queryBtn = root.querySelector<HTMLButtonElement>('[data-query]')!;
  const chartSel = root.querySelector<HTMLSelectElement>('[data-chart]')!;
  const chartHost = root.querySelector<HTMLElement>('[data-chart-host]')!;
  const queryResultEl = root.querySelector<HTMLElement>('[data-query-result]')!;
  const queryNoteEl = root.querySelector<HTMLElement>('[data-query-note]')!;
  const exportCsvBtn = root.querySelector<HTMLButtonElement>('[data-export-csv]')!;
  const exportJsonBtn = root.querySelector<HTMLButtonElement>('[data-export-json]')!;

  if (
    !dropEl ||
    !listEl ||
    !statusEl ||
    !tabsEl ||
    !gridEl ||
    !summaryEl ||
    !headerHintEl ||
    !rowsSel ||
    !formatSel ||
    !runBtn ||
    !cancelBtn ||
    !resetBtn ||
    !errorBox ||
    !progressWrap ||
    !progressBar ||
    !progressMsg ||
    !resultWrap ||
    !reportEl ||
    !outputsEl ||
    !notesEl ||
    !joinDropEl ||
    !joinListEl ||
    !tableNamesEl ||
    !sqlEl ||
    !queryBtn ||
    !chartSel ||
    !chartHost ||
    !queryResultEl ||
    !queryNoteEl ||
    !exportCsvBtn ||
    !exportJsonBtn
  ) {
    return;
  }

  let file: File | null = null;
  let joinFile: File | null = null;
  let workbook: WorkBook | null = null;
  let parquetTable: DataTable | null = null;
  let parquetRows = 0;
  let queryTable: DataTable | null = null;
  let activeIndex = 0;
  // Bumped on every file open and reset, so a late parse can never publish.
  let generation = 0;

  const maxRows = (): number => {
    const value = Number(rowsSel.value);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : DEFAULT_MAX_ROWS;
  };

  function announce(message: string): void {
    statusEl.textContent = message;
  }

  /* ---------------------------------------------------------------------- */
  /*  Rendering                                                              */
  /* ---------------------------------------------------------------------- */

  function renderList(): void {
    listEl.innerHTML = file
      ? `<li class="flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5">
          <span class="truncate">${escapeHtml(file.name)}</span>
          <span class="flex items-center gap-2 shrink-0 text-xs text-[rgb(var(--text-muted))]">
            ${formatBytes(file.size)}
            <button type="button" data-remove aria-label="Remove ${escapeHtml(file.name)}" class="hover:text-[rgb(var(--danger))]">✕</button>
          </span>
        </li>`
      : '';
    resetBtn.hidden = !file && !joinFile;
  }

  function renderJoinList(): void {
    joinListEl.innerHTML = joinFile
      ? `<li class="flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5">
          <span class="truncate">${escapeHtml(joinFile.name)}</span>
          <span class="flex items-center gap-2 shrink-0 text-xs text-[rgb(var(--text-muted))]">
            ${formatBytes(joinFile.size)}
            <button type="button" data-remove-join aria-label="Remove ${escapeHtml(joinFile.name)}" class="hover:text-[rgb(var(--danger))]">✕</button>
          </span>
        </li>`
      : '';
  }

  /**
   * The names the worker will give the tables, in file order. Both sides run
   * `tableNameFor`, so a query can name a table it has never seen.
   */
  function loadedTables(): { name: string; file: File }[] {
    const tables: { name: string; file: File }[] = [];
    const taken: string[] = [];
    for (const candidate of [file, joinFile]) {
      if (!candidate) continue;
      const name = tableNameFor(candidate.name, tables.length, taken);
      taken.push(name);
      tables.push({ name, file: candidate });
    }
    return tables;
  }

  function updateTableNames(): void {
    const tables = loadedTables();
    tableNamesEl.innerHTML = tables.length
      ? tables.map((table) => `<code>${escapeHtml(table.name)}</code>`).join(', ')
      : 'none yet';
    queryBtn.disabled = tables.length === 0;
  }

  function clearQuery(): void {
    queryTable = null;
    chartSel.value = '';
    chartHost.innerHTML = '';
    queryResultEl.innerHTML = '';
    queryNoteEl.hidden = true;
    queryNoteEl.textContent = '';
    exportCsvBtn.hidden = true;
    exportJsonBtn.hidden = true;
  }

  function renderTabs(tabs: SheetSummary[], active: number): void {
    tabsEl.innerHTML = tabs
      .map((tab) => {
        const on = tab.index === active;
        const cls = on
          ? 'bg-[rgb(var(--accent-soft))] text-[rgb(var(--text))]'
          : 'text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text))]';
        return `<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-tab="${tab.index}"
          class="rounded-md px-3 py-1.5 text-sm font-medium ${cls}">${escapeHtml(tab.name)}
          <span class="ml-1 text-xs opacity-60">${tab.rows.toLocaleString()}×${tab.cols.toLocaleString()}</span></button>`;
      })
      .join('');
  }

  function renderGrid(view: GridViewModel): void {
    const { projection } = view;
    const rows = projection.cells
      .map((row, r) => {
        const head = view.headerLooksLikeHeader && r === 0;
        const cells = row
          .map(
            (cell) =>
              `<td class="whitespace-nowrap border px-2 py-1${head ? ' font-semibold' : ''}">${escapeHtml(cell)}</td>`,
          )
          .join('');
        return `<tr><th scope="row" class="border px-2 py-1 text-right text-xs text-[rgb(var(--text-muted))]">${projection.rowNumbers[r]}</th>${cells}</tr>`;
      })
      .join('');
    const columns = projection.columnLabels
      .map(
        (label) =>
          `<th scope="col" class="sticky top-0 border px-2 py-1 text-left text-xs font-medium text-[rgb(var(--text-muted))]" style="background-color: rgb(var(--bg-inset))">${label}</th>`,
      )
      .join('');
    gridEl.innerHTML =
      projection.totalRows === 0
        ? `<p class="text-sm text-[rgb(var(--text-muted))]">This sheet is empty.</p>`
        : `<div class="max-h-[26rem] overflow-auto rounded-lg border">
            <table class="w-full border-collapse text-left text-sm" aria-label="Sheet preview">
              <thead><tr><th class="sticky top-0 border px-2 py-1" style="background-color: rgb(var(--bg-inset))">#</th>${columns}</tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`;
    summaryEl.textContent = describeSheet(view);
    headerHintEl.hidden = !view.headerLooksLikeHeader;
  }

  function renderDataTable(table: DataTable, totalRows: number): void {
    const columns = table.headers
      .map(
        (header) =>
          `<th scope="col" class="sticky top-0 border px-2 py-1 text-left text-xs font-medium text-[rgb(var(--text-muted))]" style="background-color: rgb(var(--bg-inset))">${escapeHtml(header)}</th>`,
      )
      .join('');
    const rows = table.rows
      .map(
        (row, r) =>
          `<tr><th scope="row" class="border px-2 py-1 text-right text-xs text-[rgb(var(--text-muted))]">${r + 1}</th>${row
            .map(
              (value) =>
                `<td class="whitespace-nowrap border px-2 py-1">${escapeHtml(value === null ? '' : String(value))}</td>`,
            )
            .join('')}</tr>`,
      )
      .join('');
    gridEl.innerHTML =
      table.headers.length === 0
        ? `<p class="text-sm text-[rgb(var(--text-muted))]">This file has no rows to show.</p>`
        : `<div class="max-h-[26rem] overflow-auto rounded-lg border">
            <table class="w-full border-collapse text-left text-sm" aria-label="Parquet preview">
              <thead><tr><th class="sticky top-0 border px-2 py-1" style="background-color: rgb(var(--bg-inset))">#</th>${columns}</tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>`;
    summaryEl.textContent = `Showing the first ${table.rows.length.toLocaleString()} row${table.rows.length === 1 ? '' : 's'} of ${totalRows.toLocaleString()} rows × ${table.headers.length.toLocaleString()} columns. Queries and exports cover the first ${MAX_TABLE_ROWS.toLocaleString()} rows.`;
    headerHintEl.hidden = true;
  }

  function redraw(): void {
    if (parquetTable) {
      tabsEl.innerHTML = '';
      renderDataTable(parquetTable, parquetRows);
      runBtn.disabled = false;
      return;
    }
    if (!workbook) {
      tabsEl.innerHTML = '';
      gridEl.innerHTML = '';
      summaryEl.textContent = '';
      headerHintEl.hidden = true;
      runBtn.disabled = true;
      return;
    }
    const view = buildGridViewModel(workbook, activeIndex, maxRows(), DEFAULT_MAX_COLS);
    activeIndex = view.activeIndex;
    renderTabs(view.tabs, view.activeIndex);
    renderGrid(view);
    runBtn.disabled = false;
  }

  /* ---------------------------------------------------------------------- */
  /*  File selection                                                         */
  /* ---------------------------------------------------------------------- */

  function setFile(next: File | null): void {
    file = next;
    workbook = null;
    parquetTable = null;
    parquetRows = 0;
    activeIndex = 0;
    clearError(errorBox);
    clearQuery();
    resultWrap.hidden = true;
    outputsEl.innerHTML = '';
    notesEl.innerHTML = '';
    reportEl.hidden = true;
    renderList();
    updateTableNames();
    redraw();

    if (!next) {
      announce('Choose a spreadsheet or Parquet file to see its rows.');
      return;
    }

    if (isParquetName(next.name)) {
      void openParquet(next);
      return;
    }
    if (!isSpreadsheetName(next.name)) {
      showError(
        errorBox,
        `“${next.name}” is not a spreadsheet or Parquet file.`,
        'Open an XLSX, XLS, ODS, CSV or Parquet file.',
      );
      announce('The file could not be opened.');
      return;
    }

    const token = ++generation;
    lifecycle.invalidate();
    announce('Opening the workbook…');
    void parseWorkbook(next)
      .then((wb) => {
        if (token !== generation) return;
        workbook = wb;
        const count = wb.SheetNames.length;
        announce(`${count} sheet${count === 1 ? '' : 's'} — pick one below, then convert it.`);
        redraw();
      })
      .catch((error: unknown) => {
        if (token !== generation) return;
        const message = error instanceof Error ? error.message : 'That file could not be opened.';
        showError(errorBox, message, 'SheetJS reads XLSX, XLS, ODS and CSV.');
        announce('The file could not be opened.');
      });
  }

  async function openParquet(next: File): Promise<void> {
    const token = ++generation;
    lifecycle.invalidate();
    announce('Reading the Parquet file…');
    runBtn.disabled = true;
    try {
      const { runToolById } = await import('@/lib/worker/client');
      const result = await runToolById<FileRunResult>(
        toolId,
        { files: [next], options: { action: 'preview', maxRows: maxRows() } },
        {},
      );
      if (token !== generation) return;
      const table = result.report ? parseReportTable(result.report.output) : null;
      if (!table) throw new Error('The Parquet file produced no table.');
      parquetTable = table;
      parquetRows = Number(result.stats?.rows ?? table.rows.length);
      announce(`Parquet file ready — ${parquetRows.toLocaleString()} rows.`);
      redraw();
    } catch (error) {
      if (token !== generation) return;
      const message =
        error instanceof Error ? error.message : 'That Parquet file could not be read.';
      showError(errorBox, message, 'hyparquet reads Apache Parquet files on this device.');
      announce('The file could not be opened.');
      redraw();
    }
  }

  function setJoinFile(next: File | null): void {
    if (next && !isSpreadsheetName(next.name) && !isParquetName(next.name)) {
      showError(
        errorBox,
        `“${next.name}” is not a spreadsheet or Parquet file.`,
        'Open an XLSX, XLS, ODS, CSV or Parquet file.',
      );
      return;
    }
    joinFile = next;
    clearError(errorBox);
    renderJoinList();
    updateTableNames();
    if (!next) {
      announce(
        file
          ? 'Second file removed — queries use the first file only.'
          : 'Choose a spreadsheet or Parquet file to see its rows.',
      );
      return;
    }
    announce(`${next.name} will be loaded as a second table — run a query to join them.`);
  }

  const dz = createDropZone(dropEl, {
    accept: root.dataset.accept || undefined,
    multiple: false,
    onFiles: (files) => {
      const next = files[0] ?? null;
      if (next) setFile(next);
    },
  });

  const joinDz = createDropZone(joinDropEl, {
    accept: root.dataset.accept || undefined,
    multiple: false,
    onFiles: (files) => setJoinFile(files[0] ?? null),
  });

  listEl.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-remove]')) setFile(null);
  });

  joinListEl.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-remove-join]')) setJoinFile(null);
  });

  tabsEl.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (!button) return;
    activeIndex = Number(button.dataset.tab) || 0;
    redraw();
  });

  rowsSel.addEventListener('change', () => {
    if (parquetTable && file) void openParquet(file);
    else redraw();
  });

  /* ---------------------------------------------------------------------- */
  /*  Running an export or a query                                           */
  /* ---------------------------------------------------------------------- */

  function renderResult(result: FileRunResult): void {
    resultWrap.hidden = false;
    renderFileOutputs(result, {
      host: outputsEl,
      notes: notesEl,
      layout: 'plain',
      report: reportEl,
    });
  }

  /** Paint a query's table, note, export buttons and chart. */
  function applyQueryResult(result: FileRunResult, table: DataTable): void {
    queryTable = table;
    renderTextResult(queryResultEl, { output: result.report!.output, render: 'table' });
    queryNoteEl.hidden = false;
    queryNoteEl.textContent =
      [...(result.warnings ?? []), ...(result.notes ?? [])].join(' ') ||
      `Showing ${table.rows.length.toLocaleString()} row${table.rows.length === 1 ? '' : 's'}.`;
    exportCsvBtn.hidden = false;
    exportJsonBtn.hidden = false;
    renderChart();
  }

  /** The per-call args of the shared lifecycle: which button, which payload. */
  let pending: {
    mode: 'export' | 'query';
    runBtn: HTMLButtonElement;
    payload: Record<string, unknown>;
  } | null = null;

  const runUi = { runBtn, cancelBtn, errorBox, progressWrap, progressBar, progressMsg };

  /**
   * One lifecycle for both runs: starting either aborts the one in flight, and
   * a late reply can never publish over a newer run.
   */
  const lifecycle = createRun<{ result: FileRunResult; table: DataTable | null }>({
    ui: runUi,
    failureMessage: 'The conversion failed',
    task: async (signal, onProgress) => {
      // The worker is loaded on demand, so the registry stays out of every
      // page that never converts anything.
      const { runToolById } = await import('@/lib/worker/client');
      const { mode, payload } = pending!;
      const result = await runToolById<FileRunResult>(toolId, payload, { signal, onProgress });
      if (mode === 'export') return { result, table: null };
      const table = result.report ? parseReportTable(result.report.output) : null;
      if (!table) throw new Error('The query returned no table.');
      return { result, table };
    },
    onStart: () => {
      // The working message differs per run; set it before the first paint.
      if (pending!.mode === 'export') {
        resultWrap.hidden = true;
        progressMsg.textContent = 'Converting…';
      } else {
        progressMsg.textContent = 'Running the query…';
      }
    },
    onResult: ({ result, table }) => {
      if (table) applyQueryResult(result, table);
      else renderResult(result);
    },
    onError: (err) =>
      showError(
        errorBox,
        err.message || (pending!.mode === 'query' ? 'The query failed' : 'The conversion failed'),
        err.hint,
      ),
    onDone: () => {
      if (pending!.mode === 'query') queryBtn.disabled = loadedTables().length === 0;
    },
  });

  function run(): void {
    if (!file || (!workbook && !parquetTable)) return;
    pending = {
      mode: 'export',
      runBtn,
      payload: {
        files: [file],
        options: {
          sheet: workbook?.SheetNames[activeIndex] ?? '',
          format: formatSel.value,
          maxRows: maxRows(),
          maxCols: DEFAULT_MAX_COLS,
        },
      },
    };
    runUi.runBtn = runBtn;
    void lifecycle.run();
  }

  function runQuery(): void {
    const tables = loadedTables();
    const query = sqlEl.value.trim();
    if (tables.length === 0) return;
    if (!query) {
      showError(
        errorBox,
        'Write a SQL query first.',
        `For example: SELECT * FROM ${tables[0]!.name} LIMIT 20;`,
      );
      sqlEl.focus();
      return;
    }

    clearQuery();
    pending = {
      mode: 'query',
      runBtn: queryBtn,
      payload: {
        files: tables.map((table) => table.file),
        options: {
          action: 'query',
          query,
          sheet: workbook?.SheetNames[activeIndex] ?? '',
          maxRows: maxRows(),
        },
      },
    };
    runUi.runBtn = queryBtn;
    void lifecycle.run();
  }

  function renderChart(): void {
    const kind = chartSel.value;
    if (!queryTable || (kind !== 'bar' && kind !== 'line' && kind !== 'pie')) {
      chartHost.innerHTML = '';
      return;
    }
    const svg = renderChartSvg(kind, queryTable);
    chartHost.innerHTML = svg
      ? `${svg}<p class="mt-2 text-xs text-[rgb(var(--text-muted))]">First column: labels. Second column: numbers.</p>`
      : `<p class="text-xs text-[rgb(var(--text-muted))]">The result needs a numeric second column to chart.</p>`;
  }

  function exportResult(format: 'csv' | 'json'): void {
    if (!queryTable) return;
    const base = (file?.name ?? 'query').replace(/\.[^./\\]+$/, '') || 'query';
    const text = format === 'csv' ? tableToCsv(queryTable) : tableToJson(queryTable);
    downloadBlob(
      new Blob([text], {
        type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
      }),
      `${base}-result.${format}`,
    );
  }

  runBtn.addEventListener('click', run);
  cancelBtn.addEventListener('click', () => lifecycle.abort());
  queryBtn.addEventListener('click', runQuery);
  chartSel.addEventListener('change', renderChart);
  exportCsvBtn.addEventListener('click', () => exportResult('csv'));
  exportJsonBtn.addEventListener('click', () => exportResult('json'));
  sqlEl.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      runQuery();
    }
  });
  resetBtn.addEventListener('click', () => {
    generation += 1;
    lifecycle.invalidate();
    setJoinFile(null);
    setFile(null);
    progressWrap.hidden = true;
    resultWrap.hidden = true;
  });

  window.addEventListener(
    'beforeunload',
    () => {
      lifecycle.invalidate();
      generation += 1;
      dz.destroy();
      joinDz.destroy();
    },
    { once: true },
  );

  renderList();
  renderJoinList();
  updateTableNames();
  redraw();
}
