/**
 * Editorial content for the csv-split tool page.
 *
 * Kept out of ``csv-split.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'Two ways to split a file',
      body: 'Row count mode cuts the file after a fixed number of data rows, so 2,500 rows with 1,000 rows per part become three files. Column mode reads one header column and writes a file for each distinct value in it, which is how a single national export becomes one file per region or customer.',
    },
    {
      heading: 'Headers, delimiters and quoting',
      body: 'Every part repeats the original header row, so each file opens as a complete table. The delimiter is detected from the first lines (comma, tab or semicolon) or forced from the option, and is reused in the output, with a tab-delimited file producing .tsv parts. Fields containing the delimiter, quotes or a line break are quoted, and doubled quotes are written back doubled.',
    },
    {
      heading: 'Limits and part names',
      body: 'A split is capped at 200 parts so a mistake cannot flood your downloads; the error tells you how many rows per part would fit instead. Part names come from the input file name plus either a part number or the column value, with characters that are unsafe in a filename replaced by hyphens and repeats numbered so nothing is overwritten.',
    },
    {
      heading: 'Nothing is uploaded',
      body: 'The file is parsed and the ZIP is assembled in your browser. No copy is sent to a server, and closing the page discards everything.',
    },
  ],
  faq: [
    {
      q: 'Does every part include the header row?',
      a: 'Yes. The first row of the input is repeated at the top of every part, so each file can be opened on its own.',
    },
    {
      q: 'What happens if a column value repeats?',
      a: 'In column mode all rows sharing that value go into the same part. Values are compared after trimming surrounding spaces, and an empty value becomes a part named "blank".',
    },
    {
      q: 'Why does the split stop at 200 parts?',
      a: 'It keeps a mistyped row count from producing thousands of tiny files. The error message states how many rows per part would keep the result within the limit.',
    },
    {
      q: 'Is the original file changed?',
      a: 'No. The tool only reads it and returns a new ZIP; the input file on disk stays as it was.',
    },
    {
      q: 'Which delimiter should I choose?',
      a: 'Leave it on automatic for comma, tab or semicolon files; detection counts separators in the first five lines. Choose a delimiter explicitly when the data contains several of them.',
    },
  ],
} as const;
