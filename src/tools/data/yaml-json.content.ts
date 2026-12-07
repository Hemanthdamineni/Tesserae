/**
 * Editorial content for the yaml-json tool page.
 *
 * Kept out of ``yaml-json.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'One box, both directions',
      body: 'YAML → JSON turns an indentation-based document into strict JSON, which is what a shell script, an API call or a jq pipeline wants. JSON → YAML goes the other way, producing a block-style document you can paste into a Compose file, a Kubernetes manifest or a CI config. Auto-detect tries JSON first: if the text parses as JSON it becomes YAML, otherwise it is read as YAML and becomes JSON.',
    },
    {
      heading: 'Anchors, aliases and shared references',
      body: 'YAML lets a node be declared once with an anchor and reused by alias. On the way to JSON those aliases are expanded, so a shared mapping appears in full at every place it was referenced — the JSON output is larger but semantically identical. Multi-document YAML is not split; the parser reads the first document, so convert one document at a time.',
    },
    {
      heading: 'Errors point at the line',
      body: 'A YAML parse failure reports the parser message with its line and column, plus the caret frame that shows exactly where the indentation or bracket went wrong. A JSON failure is translated the same way: the position reported by the engine is converted into a line and column, so a trailing comma in a hand-edited config is easy to find.',
    },
    {
      heading: 'Privacy',
      body: 'Parsing and serialising run in the page with the bundled YAML library; nothing is uploaded, there is no telemetry and no network call, so a manifest with secrets stays on your device and the tool keeps working offline.',
    },
  ],
  faq: [
    {
      q: 'What does auto-detect do?',
      a: 'It tries to parse the text as JSON. If that succeeds the input is treated as JSON and converted to YAML; otherwise it is parsed as YAML and converted to JSON.',
    },
    {
      q: 'Does sorting keys change the data?',
      a: 'No. Only the order in which mapping keys are written changes, recursively at every level. Arrays keep their order.',
    },
    {
      q: 'Are YAML comments preserved?',
      a: 'No. The document is parsed into a value and re-serialised, so comments, anchors and original quoting style are not carried over. The data itself round-trips.',
    },
    {
      q: 'Can it convert multiple YAML documents?',
      a: 'No. The first document in the stream is converted; split a multi-document file on its --- separators first.',
    },
  ],
} as const;
