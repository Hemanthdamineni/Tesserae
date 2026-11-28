/**
 * Editorial content for the spreadsheet-diff tool page.
 *
 * Kept out of ``spreadsheet-diff.meta.ts`` so the eager client registry never
 * ships this prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What gets compared',
      body: 'Both workbooks are read with SheetJS and compared cell by cell at the same address, so B2 in the first file is checked against B2 in the second. Every sheet is compared unless you name one. A cell that exists only in one file is reported with an empty value on the other side, and a sheet that exists in only one workbook is listed separately rather than treated as a failure.',
    },
    {
      heading: 'Values, tolerance and case',
      body: 'The comparison uses cell values, not formulas: a cell whose formula changed but whose result stayed the same is not reported, and formatting-only edits such as a new fill colour are ignored. Numbers are compared numerically, so a CSV “1000” matches an Excel 1000, and the tolerance option lets small deltas pass — 0.01 accepts 10.00 against 10.004. Text is compared exactly unless you tick Ignore letter case.',
    },
    {
      heading: 'The report and the downloads',
      body: 'The page shows a table of sheet, cell, before and after, capped at 500 rows for speed, with counts of changed, added and removed cells. The downloadable CSV holds every difference, and the text summary groups them by sheet so a review can be pasted into a ticket. Rows are matched by position, not by a key column, so an inserted row shows as a run of changed cells.',
    },
    {
      heading: 'Nothing leaves the tab',
      body: 'Both workbooks are parsed and compared in a background worker inside your browser. No bytes are uploaded, no copy is kept, and the tool keeps working offline once the page has loaded.',
    },
  ],
  faq: [
    {
      q: 'Which file types can I compare?',
      a: 'XLSX, the legacy XLS format, ODS and CSV. SheetJS detects the format from the contents. A CSV file counts as a one-sheet workbook.',
    },
    {
      q: 'Does it compare formulas or values?',
      a: 'Values. The cached result of each cell is compared, so a formula edit that leaves the result unchanged is not reported. Formatting and comments are ignored.',
    },
    {
      q: 'How does numeric tolerance work?',
      a: 'A difference of at most the tolerance counts as equal. With 0.01, 10.00 and 10.004 match while 10.00 and 10.02 are reported. Numeric text such as “1000” is compared as a number, so CSV and Excel exports line up.',
    },
    {
      q: 'What if the two files have different sheets?',
      a: 'Shared sheets are compared by name, case-insensitively. Sheets present in only one workbook are listed in the notes and skipped, so the comparison still finishes.',
    },
    {
      q: 'Why does a moved row show many changes?',
      a: 'Cells are matched by address, not by a key column. Inserting or deleting a row shifts everything below it, so each shifted cell reads as changed. For key-based matching of CSV exports, use the CSV Diff tool.',
    },
  ],
} as const;
