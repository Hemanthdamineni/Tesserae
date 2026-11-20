/**
 * Editorial content for the image-splitter tool page.
 *
 * Kept out of ``image-splitter.meta.ts`` so the eager client registry never
 * ships this prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What it takes and returns',
      body: 'Upload one or more images and the tool returns one file per grid cell, named <original>-r<row>c<column>.<ext>. A 3 × 3 grid therefore produces nine tiles, numbered from the top-left. Rows and columns can each be set from 1 to 10, and the output format can keep the source type or be forced to PNG, JPEG or WebP.',
    },
    {
      heading: 'A concrete use',
      body: 'An Instagram carousel or grid post needs a single image cut into equal squares. Choose 3 × 3, export PNG, and upload the nine tiles in row-major order — the same order they appear in the file list.',
    },
    {
      heading: 'How boundaries are calculated',
      body: 'Tile edges are rounded from exact fractions of the source width and height, so remainder pixels are spread across the grid and every pixel belongs to exactly one tile. If the image is smaller than the requested grid, the tool refuses with a clear message instead of producing empty files. JPEG output flattens transparency onto white because the format has no alpha channel.',
    },
  ],
  faq: [
    {
      q: 'Does splitting reduce image quality?',
      a: 'Each tile is drawn 1:1 from the decoded source with no scaling, then encoded once in the format you choose. PNG and WebP are lossless; JPEG re-encodes at high quality, so use PNG if you want the tiles to be pixel-identical.',
    },
    {
      q: 'Can I split several images at once?',
      a: 'Yes. Every selected file is cut with the same rows and columns, and the outputs are returned in input order with a row/column suffix so they stay grouped.',
    },
    {
      q: 'Why do the tiles not all have exactly the same width?',
      a: 'When the width is not divisible by the number of columns, the leftover pixels are distributed across the grid. The tiles stay within one pixel of each other, which avoids gaps or cropped columns.',
    },
    {
      q: 'Is anything uploaded?',
      a: 'No. Decoding, tiling and encoding all happen in your browser tab, and the page makes no network requests with your images.',
    },
  ],
};
