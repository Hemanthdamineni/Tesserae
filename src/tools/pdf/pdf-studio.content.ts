/**
 * Editorial and SEO content for PDF Studio.
 */
export const content = {
  article: [
    {
      heading: 'A comprehensive PDF workshop in your browser',
      body: 'PDF Studio unifies every core PDF document manipulation workflow into a single private browser workspace. You can assemble multiple PDF files into unified packages, split large documents by specific ranges, extract individual pages, quarter-turn rotate orientation, trim white margins, and re-impose pages into 2-up or 4-up presentation grids. Foldable booklet imposition is also supported for standard saddle-stitch printing, along with extracting embedded raster images directly from document streams. Existing bookmark outlines are read back into an editable tree, and exports from Organize and Merge write a standard PDF outline.',
    },
    {
      heading: 'Guaranteed on-device privacy and offline operation',
      body: 'Your private legal contracts, academic publications, identification scans, and personal records never touch an external server or third-party cloud infrastructure. All document transformations, stream reconstructions, and page geometry computations run locally in client-side memory using WebAssembly and Web Workers. Once loaded in your browser, the workspace functions completely offline without an internet connection.',
    },
    {
      heading: 'Fast background processing for multi-page archives',
      body: 'Heavy PDF reorganizations and image extractions run inside background threads to keep the user interface smooth, responsive, and stutter-free even when handling archives with hundreds of pages. Live progress updates inform you of each page operation, and the resulting documents are prepared for immediate high-speed downloading without server queues or watermarks.',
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
      q: 'Can I read and edit PDF bookmarks?',
      a: "Yes. Opening a PDF lists its existing outline with each bookmark's title, nesting level, and target page. In Organize mode you can rename entries, add new ones, change their nesting, and retarget them; the export writes a standard PDF outline. Merge mode creates one top-level entry per file, with each file's own bookmarks nested underneath. Split, crop, resize, N-up, booklet, halve, and image extraction build fresh documents without an outline.",
    },
    {
      q: 'Can I extract images from a PDF?',
      a: 'Yes. PDF Studio scans the document for embedded image XObjects and extracts them as lossless JPEG/PNG files packaged into a zip archive.',
    },
  ],
} as const;
