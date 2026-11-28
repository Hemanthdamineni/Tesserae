/**
 * Editorial content for the docx-to-markdown tool page.
 */
export const content = {
  article: [
    {
      heading: 'Word documents without the upload',
      body: 'A .docx file is a ZIP archive of XML parts, so it can be read directly in the browser with no server involved. This tool unpacks the package in memory, walks the document body, and converts its headings, paragraphs, lists, tables, and basic emphasis into Markdown. Contracts, drafts, and internal notes never leave your device, and the page keeps working offline once it has loaded.',
    },
    {
      heading: 'Structural conversion, not a layout copy',
      body: 'The output follows the document structure: heading styles become Markdown headings, bullet and numbered lists become list items, tables become pipe tables, and bold and italic runs keep their markers. Images, text boxes, columns, footnotes, embedded fonts, and exact spacing are not reproduced, so expect a clean editable outline rather than a pixel-perfect copy of the original page.',
    },
    {
      heading: 'OpenDocument and HTML input',
      body: 'OpenDocument text files (.odt) are also ZIP packages and are read the same way, with headings taken from the outline level and paragraphs and lists preserved. Plain HTML files are passed straight to the Markdown converter, which is useful when you exported a page or a newsletter and want editable text instead of markup.',
    },
    {
      heading: 'Choosing Markdown options',
      body: 'ATX headings (# Heading) are compact and work everywhere; Setext headings underline the first two levels and read well in plain text. The bullet marker only affects unordered lists, and the code block style only matters for preformatted blocks in HTML input. All three settings are applied locally and can be changed before downloading the .md file.',
    },
  ],
  faq: [
    {
      q: 'Is my document uploaded anywhere?',
      a: 'No. The file is read and converted entirely inside your browser tab. Nothing is sent to a server and the tool works offline after the page loads.',
    },
    {
      q: 'Does it preserve the original formatting exactly?',
      a: 'No. Headings, lists, tables, bold, and italic are preserved approximately as Markdown. Images, colours, fonts, columns, text boxes, and exact page spacing are not reproduced.',
    },
    {
      q: 'Can I convert old .doc files or .odt presentations?',
      a: 'No. Only .docx, .odt, .html, and .htm are supported. Legacy binary .doc files must be re-saved as .docx in your office suite first.',
    },
    {
      q: 'Are numbered lists kept as numbers?',
      a: 'Yes. The numbering definitions inside the .docx are read, so ordered lists become 1. 2. 3. and bullet lists keep their marker. Nested list levels are flattened to a single level.',
    },
  ],
};
