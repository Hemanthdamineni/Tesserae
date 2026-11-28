# spreadsheet-diff

## Job

Compare two workbooks cell by cell

## Demand

Reviewing revised budgets and exports is a recurring office task; spreadsheets have no built-in address-level diff, and csv-diff only handles flat CSV.

## Overlap

csv-diff is the nearest tool but ignores sheets, workbooks and formats.

Decision note: shipped as its own tool rather than extending `csv-diff` — workbooks need sheet selection and multi-sheet addressing that csv-diff's flat-row model does not have.

## Test

src/tools/data/spreadsheet-diff.test.ts — 12 tests
