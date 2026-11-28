/**
 * Editorial content for the pdf-diff tool page.
 *
 * Kept out of ``pdf-diff.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What PDF Diff compares',
      body: 'PDF Diff reads the selectable text layer of two documents, page by page, and reports the differences between matching page numbers. Each page gets a line stating how many lines (or words) were added and removed, followed by a unified diff with @@ hunk headers. Pages that exist in only one file are compared against empty text, so an inserted page shows up as added lines rather than being skipped.',
    },
    {
      heading: 'Choosing line or word granularity',
      body: 'Line mode is the default and works best for contracts, reports and books, where edits usually replace whole sentences or paragraphs. Word mode isolates a single changed term inside a long line, which is useful when reviewing a small correction. The counts in the report follow the chosen unit, so word mode counts words rather than lines.',
    },
    {
      heading: 'Whitespace and extraction noise',
      body: 'PDF text extraction can introduce spacing differences even when the visible page looks unchanged. Ignore whitespace is on by default: runs of spaces collapse and lines are trimmed before comparison, so reflowed text does not produce false changes. Turn it off to treat indentation and spacing as real edits.',
    },
    {
      heading: 'Scanned PDFs and limits',
      body: 'A scanned document stores pixels, not letters, so there is nothing to diff. When either file yields no text on any page, the tool stops with a message asking for an OCR pass first. Password-protected or corrupt files also stop with a plain explanation. Everything runs locally in a Web Worker, and the diff downloads as a plain .txt file.',
    },
  ],
  faq: [
    {
      q: 'Can I compare a scanned PDF?',
      a: 'No. A scan has no text layer, so there is nothing to diff. Run OCR on the scan first, then compare the searchable version.',
    },
    {
      q: 'What do the per-page counts mean?',
      a: 'Each page line reports how many units were added and removed on that page. The unit is lines or words, depending on the Compare by setting.',
    },
    {
      q: 'Why do I see differences on pages that look identical?',
      a: 'Different PDF producers encode spacing and line breaks differently. Keep Ignore whitespace enabled, or compare by words, to filter that noise out.',
    },
    {
      q: 'Are my PDFs uploaded?',
      a: 'No. Both files are parsed and compared in your browser, and the tool keeps working with the network switched off.',
    },
  ],
} as const;
