/**
 * Editorial content for the spreadsheet-viewer tool page.
 *
 * Kept out of ``spreadsheet-viewer.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What it opens',
      body: 'SheetJS detects the format from the file contents, so XLSX, the legacy XLS binary, LibreOffice ODS and plain CSV all open the same way. Parquet files are read separately with hyparquet, and their real column names become the table headers. A workbook with several tabs shows them as a tab bar, and the size beside each name tells you how big it is.',
    },
    {
      heading: 'A preview window, not a smaller export',
      body: 'A sheet can hold a million rows, and drawing them all would lock up the tab, so the grid shows the first 200 rows and 30 columns by default — pick a larger window from the row menu if you need more. The summary line reports the real size, and converting a spreadsheet uses every row. Parquet files and SQL tables are capped at the first 50,000 rows, because that is what is loaded into memory.',
    },
    {
      heading: 'SQL over what you loaded',
      body: 'Each loaded file becomes one table, named after the file (a second file’s first sheet is used), and queries run read-only in SQLite via sql.js. SELECT, WITH, VALUES, TABLE and EXPLAIN are accepted; anything that writes is refused. Add a second file in the join drop zone and query both tables together — a join on a shared key is a normal SQL JOIN. Queries run in a background worker, so the page stays responsive.',
    },
    {
      heading: 'Charts and exports',
      body: 'A query result can be charted as a bar, line or pie: the first column supplies the labels and the second column the values, with rows skipped when that column is not a number. Query results save as CSV or JSON, with the rows that are shown. Converting a spreadsheet writes CSV to RFC 4180 (fields are quoted only when they hold a comma, a quote or a line break), JSON as an array of objects keyed by the first row, or the whole workbook re-saved as XLSX — VBA macros are not carried over. A Parquet file converts to CSV, JSON or a one-sheet XLSX from its loaded rows.',
    },
    {
      heading: 'Nothing leaves the tab',
      body: 'The workbook is parsed, the queries run and the converted file is built entirely in your browser — the parsers, the grid, SQLite and the worker all come from this page. Nothing reaches a server, and the tool works offline once loaded.',
    },
  ],
  faq: [
    {
      q: 'Which file types can I open?',
      a: 'XLSX, the legacy XLS binary format, XLSM, XLSB, ODS (LibreOffice / OpenOffice), plain CSV and TSV, and Apache Parquet. SheetJS reads the spreadsheets and hyparquet reads Parquet; both detect the format from the file contents.',
    },
    {
      q: 'Are my files uploaded?',
      a: 'No. The file is parsed, queried and converted entirely in your browser — the page never makes a network request.',
    },
    {
      q: 'My file is huge — will it freeze?',
      a: 'The grid preview is capped to the rows and columns you set (200 × 30 by default), so a million-row sheet still opens quickly. Conversion, Parquet reading and SQL queries run in a background worker. SQL tables and Parquet loads cover the first 50,000 rows.',
    },
    {
      q: 'Which SQL engine runs the queries?',
      a: 'SQLite, compiled to WebAssembly with sql.js. Queries are read-only: SELECT, WITH, VALUES, TABLE and EXPLAIN are accepted, and writing statements are refused.',
    },
    {
      q: 'Can I join two files?',
      a: 'Yes. Load a second file in the join drop zone and write a JOIN over the two tables. Each file becomes one table named after the file; the second file’s first sheet is used.',
    },
    {
      q: 'How is JSON exported?',
      a: 'For a spreadsheet, each data row becomes an object whose keys are the values in the first row, so a sheet with a header row maps cleanly onto an array of objects. For Parquet and query results, the column names are the keys.',
    },
    {
      q: 'Does Parquet conversion keep every row?',
      a: 'No. A Parquet file is loaded up to 50,000 rows, and the conversion and queries use those loaded rows.',
    },
  ],
} as const;
