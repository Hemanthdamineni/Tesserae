# xml-to-csv

## Job
Convert nested XML into CSV rows

## Demand
Users arrive with API dumps, SOAP responses and sitemap exports that spreadsheets cannot open. Every competing converter needs a schema; auto-detecting the repeated row element removes that step.

## Overlap
No existing tool reads XML into rows: xml-format only reformats, json-to-csv needs JSON first.

## Test
src/tools/data/xml-to-csv.test.ts — 15 tests
