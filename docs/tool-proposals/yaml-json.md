# yaml-json

## Job
Convert a YAML document to JSON, or JSON to YAML, in either direction with configurable indent and key sorting.

## Demand
Pasting a Kubernetes manifest, Compose file or CI config and needing strict JSON for an API call, or turning an API response into a YAML config; both are daily requests that a text editor cannot do.

## Overlap
json-format formats and validates JSON only, and xml-format / csv-to-json / json-to-csv cover other formats. None parses YAML or emits it.

## Test
src/tools/data/yaml-json.test.ts — 12 tests
