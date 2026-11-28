# csv-split

## Job
Split a CSV by row count or column value

## Demand
Large exports exceed spreadsheet and mail limits; splitting by a column value is the common per-region/per-customer case.

## Overlap
csv-dedupe and csv-to-json transform but do not partition.

## Test
src/tools/data/csv-split.test.ts — 11 tests
