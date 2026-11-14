/**
 * Editorial content for PDF & Image Converter.
 */
export const content = {
  article: [
    {
      heading: 'Bidirectional PDF and image conversion',
      body: 'Transform individual photographs or massive galleries into standardized, cleanly margined PDF files. Or render complex multi-page PDF documents into crisp PNG, JPEG, or WebP images at chosen DPI presets (72, 150, or 300 DPI) for presentations and archiving.',
    },
    {
      heading: '100% on-device privacy guarantee',
      body: 'Neither your images nor your PDF documents ever cross the network. All rasterization and document assembly happens locally inside your browser using WebAssembly and Web Workers.',
    },
    {
      heading: 'Universal format compatibility',
      body: 'Supports input images in JPG, PNG, WebP, HEIC, TIFF, and SVG formats, automatically handling orientation, aspect ratios, and pagination.',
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
