/**
 * Editorial and SEO content for PDF Studio.
 */
export const content = {
  article: [
    {
      heading: 'A full PDF workshop in your browser',
      body: 'PDF Studio brings together every essential PDF page manipulation task into a single client-side workspace. Merge documents, split chapters, extract pages, crop margins, convert to booklet printing formats, or extract high-resolution images without sending a single byte across the network.',
    },
    {
      heading: 'Private and secure by design',
      body: 'Your sensitive financial records, IDs, and business contracts are processed entirely on-device using WebAssembly and pdf-lib. No external server receives your data, and operations work fully offline once loaded.',
    },
    {
      heading: 'High-performance batch and multi-document assembly',
      body: 'Whether combining dozens of scanned pages or splitting massive 300+ page archives, operations run in dedicated background Web Workers with instant progress tracking and zero browser freezing.',
    },
  ],
  faq: [
    {
      q: 'Do my PDF files get uploaded to any server?',
      a: 'Never. PDF Studio runs 100% on your device inside your browser sandbox. Your files never leave your computer.',
    },
    {
      q: 'Can I split a PDF by custom page numbers or ranges?',
      a: 'Yes. You can specify exact page lists like "1, 3, 5-8", or use presets like "even", "odd", or split every N pages into separate files.',
    },
    {
      q: 'What is booklet imposition?',
      a: 'Booklet imposition arranges pages in pairs on front and back sheets so that when printed double-sided and folded in half, the pages appear in correct reading order like a physical booklet.',
    },
    {
      q: 'Can I extract images from a PDF?',
      a: 'Yes. PDF Studio scans the document for embedded image XObjects and extracts them as lossless JPEG/PNG files packaged into a zip archive.',
    },
  ],
} as const;
