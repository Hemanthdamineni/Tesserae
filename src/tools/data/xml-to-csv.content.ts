/**
 * Editorial content for the xml-to-csv tool page.
 *
 * Kept out of ``xml-to-csv.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'How the rows are chosen',
      body: 'The document is parsed as XML, then one element name becomes the row source. With the row element left empty, the tool walks the tree and takes the first name that appears two or more times among one parent’s children, so a list of item elements under a catalog is found even when it sits a few levels deep. Type a tag name to override that: every element with that name becomes a row, even a single one. If nothing repeats and the typed name matches nothing, the run stops with an error naming the problem rather than producing an empty table.',
    },
    {
      heading: 'Columns, attributes and repeated children',
      body: 'Columns are the union of everything found on the selected rows, in first-seen order, so a field missing from the first row still gets a column and its cell stays empty. Attributes are included by default and prefixed with @, which keeps an id attribute distinct from an id child element; turn the option off for element-only output. When a row holds the same child element twice, the values are joined with a vertical bar, and whitespace inside a value is collapsed to single spaces so pretty-printed XML does not leak newlines into cells. A list of bare-text elements gets a single column named after the row element.',
    },
    {
      heading: 'Delimiters and quoting',
      body: 'Choose a comma, semicolon or tab as the field separator. Any value containing the delimiter, a double quote, or a line break is wrapped in double quotes and its inner quotes are doubled, so the result opens cleanly in Excel, Numbers, LibreOffice or a database import. The first line is always a header row built from the column names.',
    },
    {
      heading: 'What it does not do',
      body: 'Output is CSV text only — there is no spreadsheet file, and nothing is uploaded. Deeply nested structures are flattened one level: a child element that itself contains elements contributes its combined text, not extra columns. Namespaces are matched on the local tag name, so two different namespaces with the same element name are treated as one. Everything runs in the page, with no network call and no stored copy of the document.',
    },
  ],
  faq: [
    {
      q: 'Which element becomes a row when I leave the field empty?',
      a: 'The first element name that repeats among one parent’s children, found by walking the document depth-first. Typing a tag name overrides the detection.',
    },
    {
      q: 'Why do some columns start with @?',
      a: 'Those are attributes. The @ prefix keeps an attribute such as id separate from a child element of the same name. Turn off "Include attributes as columns" to drop them.',
    },
    {
      q: 'What happens when a row has two children with the same name?',
      a: 'Their text is joined with a vertical bar ( | ) in the single matching cell.',
    },
    {
      q: 'Does it produce an Excel or XLSX file?',
      a: 'No. The output is plain CSV text with a header row, which spreadsheet apps can open or import.',
    },
    {
      q: 'Is the XML uploaded anywhere?',
      a: 'No. Parsing and conversion happen in the browser, and no copy of the document leaves the device.',
    },
  ],
} as const;
