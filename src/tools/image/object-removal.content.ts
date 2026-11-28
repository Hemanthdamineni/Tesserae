/**
 * Editorial content for the object-removal tool page.
 *
 * Kept out of `object-removal.meta.ts` so the eager client registry never ships
 * this prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'Mark the object, fill from its surroundings',
      body: 'Open a PNG, JPEG or WebP, enter one or more rectangles as x,y,w,h percentages, and run the tool. Every pixel inside those rectangles is replaced with colour borrowed from the pixels around them. The image is re-encoded as PNG, so the export carries no EXIF, GPS or XMP metadata.',
    },
    {
      heading: 'Two classical fills, no AI model',
      body: 'Diffusion averages the surrounding pixels inward until the hole is smooth — quick and convincing on sky, walls and other plain backgrounds. Patch searches the rest of the image for the patch that best matches the edge of the hole and copies it in, which keeps texture such as grass or brickwork. Both are deterministic pixel algorithms running in your browser; no model is downloaded and nothing is uploaded.',
    },
    {
      heading: 'Results are approximate, not AI inpainting',
      body: 'A model trained on millions of images can invent plausible detail; these classical fills can only reuse what is already in the photo. A plain background usually disappears cleanly, while a face-shaped hole on a busy street may leave a visible smudge or repeated texture. Keep the rectangle tight, use patch mode for texture, and check the export before you rely on it.',
    },
    {
      heading: 'Feather softens the seam',
      body: 'Feather blends the fill with the original pixels across the inside edge of each rectangle. At 0 every selected pixel is replaced outright; a few pixels of feather hide a hard seam without keeping the object visible, because the ramp still moves every masked pixel toward the fill.',
    },
    {
      heading: 'Everything stays on your device',
      body: 'Decoding, the fill and the final PNG encode all happen in a worker in this tab. The rectangles are percentages, so changing the method or feather re-runs the same selection without redrawing it.',
    },
  ],
  faq: [
    {
      q: 'Is this AI inpainting?',
      a: 'No. It fills from surrounding pixels with classical diffusion or exemplar-patch algorithms — there is no AI model and nothing is downloaded. Results are approximate, so a busy background may show a smudge where the object was.',
    },
    {
      q: 'How do I describe a region?',
      a: 'Use x,y,w,h in percent of the image, separated by semicolons: 30,30,40,40 is a rectangle starting 30% from the left and top, 40% wide and 40% tall. Several rectangles are allowed, for example 10,10,20,20;60,60,25,25.',
    },
    {
      q: 'Which method should I pick?',
      a: 'Diffusion for plain backgrounds such as sky, walls or paper — it blends the surroundings smoothly. Patch for textured areas such as grass, gravel or fabric — it copies the best-matching patch from elsewhere in the photo. Patch is slower and limited to smaller regions.',
    },
    {
      q: 'Does it keep the original pixels anywhere?',
      a: 'No. The fill is written into the exported pixels and the file is re-encoded as PNG, so there is no layer, mask or original data to recover from the download.',
    },
    {
      q: 'Which files can I use?',
      a: 'PNG, JPEG and WebP, up to about 24 megapixels. Convert or resize anything else first with the Image Converter or Image Resizer.',
    },
    {
      q: 'Is anything uploaded?',
      a: 'No. Decoding, filling and encoding all happen in your browser; the image never leaves your device.',
    },
  ],
} as const;
