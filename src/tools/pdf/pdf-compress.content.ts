/**
 * Editorial content for the pdf-compress tool page.
 *
 * Kept out of ``pdf-compress.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'Where the size goes',
      body: 'Most of a PDF\u2019s weight is its embedded raster pictures, so compression re-encodes those images and rebuilds the file. The report shows original and compressed sizes, the bytes and percent saved, how many images were re-encoded and left alone, and how many unused objects were removed. Text and vector artwork are rebuilt intact.',
    },
    {
      heading: 'Target size compression (100 KB, 200 KB, 500 KB, 1 MB)',
      body: 'Many government, employment, and university upload portals (such as UPSC, SSC, IBPS, and state portals) enforce strict file size ceilings, commonly under 100 KB or 200 KB. The target size engine iteratively steps through downsampling and compression tiers to achieve your desired byte limit while keeping the document readable.',
    },
    {
      heading: 'Greyscale, dark mode & rasterisation',
      body: 'Converting embedded pictures to greyscale strips colour data for significant size savings. Invert colours provides a high-contrast dark reading mode for document review. Full-page rasterisation renders every page to an image, permanently stripping selectable text, interactive forms, and hidden annotations.',
    },
    {
      heading: 'Flattening forms and annotations',
      body: 'Flattening merges AcroForm form fields and markup annotations directly into the static page streams. This prevents form tampering and guarantees identical rendering across every PDF viewer.',
    },
    {
      heading: 'When you get your original back',
      body: 'If standard compression would not help and no functional transformation (such as greyscale, invert colours, or flattening) was requested, you receive the original bytes unchanged with a note that the PDF is already optimised. Everything runs in a Web Worker, so your files never leave your device.',
    },
  ],
  faq: [
    {
      q: 'Is my PDF uploaded anywhere?',
      a: 'No. The whole process runs in a Web Worker on your device; the file never leaves your browser.',
    },
    {
      q: 'How do I compress a PDF under 100 KB or 200 KB?',
      a: 'Select the Target file size option and choose "Under 100 KB" or "Under 200 KB". The tool will automatically calibrate resolution and JPEG quality to fit under the ceiling.',
    },
    {
      q: 'What is the difference between flattening and rasterising?',
      a: 'Flattening burns form inputs and annotations into the page while preserving sharp vector text. Rasterising converts the whole document into bitmap images, stripping all text layers.',
    },
    {
      q: 'What if the result is bigger?',
      a: 'When standard compression does not reduce file size, you get the original file back untouched and a note explaining why.',
    },
  ],
} as const;
