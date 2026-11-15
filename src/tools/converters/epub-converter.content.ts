/**
 * Editorial content for the epub-converter tool page.
 */
export const content = {
  article: [
    {
      heading: 'Reading and converting ebooks privately',
      body: 'EPUB is the open industry standard for digital books, publications, and reflowable documents across modern e-readers. This tool parses EPUB packages directly on your device using in-memory WebAssembly decompression, extracting chapters, structured table of contents, and metadata with zero server interaction. Sensitive manuscripts, personal notes, and confidential documents remain completely private within your local browser session.',
    },
    {
      heading: 'Converting EPUB to clean PDF documents',
      body: 'When you need to print an ebook, share an individual chapter as an academic handout, or read it on a document viewer that prefers fixed layout, the EPUB to PDF engine typesets the entire book into standardized A4 or Letter PDF pages. The generator automatically formats chapter headings, wraps body paragraphs cleanly, and calculates margins for optimal readability and printing.',
    },
    {
      heading: 'Packaging manuscripts and documents into EPUB',
      body: 'Writers, researchers, and developers can bundle markdown files, plain text notes, or HTML documents into fully compliant EPUB archives. The generator automatically synthesizes the required XML metadata containers, package manifests, and navigational spine structures so that the output opens smoothly in Apple Books, Kobo, and Android ereader applications.',
    },
    {
      heading: 'Kindle format support and proprietary MOBI/AZW3',
      body: 'Amazon has deprecated legacy proprietary MOBI and AZW formats in favor of standard EPUB for all Send-to-Kindle workflows and modern Kindle devices. Converting your manuscripts and documents to clean EPUB format guarantees maximum cross-platform compatibility across all electronic ink hardware and reading software without lock-in.',
    },
  ],
  faq: [
    {
      q: 'Is my book or document uploaded anywhere?',
      a: 'No. Parsing, rendering, and conversion happen entirely inside your browser tab. No bytes leave your device and the tool works offline.',
    },
    {
      q: 'Does it support images embedded in EPUBs?',
      a: 'Text content and chapters are extracted and converted into formatted text and PDF pages cleanly without memory bloat.',
    },
    {
      q: 'Can I use this for academic papers and fiction manuscripts?',
      a: 'Yes. It handles multi-chapter books, academic treatises, and short articles with equal fidelity.',
    },
  ],
};
