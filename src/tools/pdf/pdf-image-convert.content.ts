/**
 * Editorial content for PDF & Image Converter.
 */
export const content = {
  article: [
    {
      heading: 'Bidirectional PDF and image conversion',
      body: 'Transform photo galleries, receipts, diagrams, and graphic assets into cleanly formatted, standardized PDF documents. You can configure custom margins, page dimensions (A4, Letter, A3, Legal), orientation, and layout styles such as single image per page or multi-image grid sheets. In the other direction, render complex multi-page PDF documents into crisp PNG, JPEG, or WebP images at selected resolution presets (72, 150, or 300 DPI) for presentations, archiving, or image editing.',
    },
    {
      heading: '100% on-device privacy guarantee',
      body: 'Neither your private photos nor your PDF contracts ever cross a network wire or touch external cloud servers. All page rasterization, color decoding, and document compilation take place exclusively inside your browser using WebAssembly and Web Workers. Your data remains strictly sandboxed and confidential, and the converter works completely offline without network connectivity.',
    },
    {
      heading: 'Broad format support and automatic bundling',
      body: 'Input photographs across JPEG, PNG, WebP, AVIF, HEIC, and SVG formats are smoothly normalized with proper aspect ratios and EXIF orientation corrections — HEIC files are decoded on-device by a bundled libheif build, not uploaded anywhere. TIFF is not supported yet: those files are rejected with a clear explanation instead of being silently mis-converted. When exporting multi-page PDF documents to individual image files, each rendered page is automatically bundled into a single ZIP archive for fast, one-click downloading.',
    },
  ],
  faq: [
    {
      q: 'What DPI should I choose when converting PDF to images?',
      a: 'Choose 72 DPI for web use and small file sizes, 150 DPI for crisp reading on standard displays, or 300 DPI for high-resolution printing.',
    },
    {
      q: 'Can I combine multiple pictures onto a single PDF page?',
      a: 'Yes. Switch the Page layout setting from "One image per page" to "Fit multiple (grid)" to place up to 4 images per sheet.',
    },
    {
      q: 'Are multi-page PDF exports zipped?',
      a: 'Yes. If your PDF has multiple pages, all rendered image files are conveniently packed into a single zip archive for one-click downloading.',
    },
  ],
} as const;
