/**
 * Editorial content for the face-blur tool page.
 *
 * Kept out of `face-blur.meta.ts` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'Detect, then blur or pixelate',
      body: 'Open a PNG, JPEG or WebP. A face detector scans the image and every face it finds is covered with a blur or a mosaic. The effect is baked into the exported pixels — it is a real change to the image data, not an overlay a viewer could peel off.',
    },
    {
      heading: 'Why the box is a little larger than the face',
      body: 'Each detected face is padded by 15% on every side before the effect is applied, then clipped to the image edges. The padding covers ears, chin and hair that a tight box can clip, which is where a face often stays recognisable.',
    },
    {
      heading: 'Detection can miss faces',
      body: 'The detector is tuned for frontal faces at a reasonable size. Profiles, heavy shadow, sunglasses, masks and faces in the background can be missed entirely. Always look at the exported copy before you share it, and use the manual Blur & Redact tool for anything the detector did not catch.',
    },
    {
      heading: 'Nothing is uploaded',
      body: 'The detector model and its WebAssembly runtime are served from this site, and the scan and the redaction run in this tab. The image is never sent anywhere, and the tool works offline once the page has loaded.',
    },
  ],
  faq: [
    {
      q: 'Is the photo uploaded?',
      a: 'No. The face detector and the pixel effects run on your device. The model and runtime files are served from this site, and the image never leaves the tab.',
    },
    {
      q: 'Can the blur be reversed?',
      a: 'No. The blur or mosaic is written into the exported pixels when the image is re-encoded, so there is no layer, mask or original data to recover. A light blur can still hint at the face underneath, so raise the strength when in doubt.',
    },
    {
      q: 'Why did it miss a face?',
      a: 'The detector works best on frontal faces of a reasonable size. Profiles, poor light, sunglasses, masks, heavy cropping and small background faces can be missed. Review the result and use the manual Blur & Redact tool to cover what is left.',
    },
    {
      q: 'What does strength mean?',
      a: 'For blur it is the radius in pixels; for pixelate it is the size of each mosaic cell. Bigger values destroy more detail. The default of 16 px is enough for a face at normal viewing size.',
    },
    {
      q: 'Which formats can I use?',
      a: 'PNG, JPEG and WebP. The copy keeps the source format, so a JPEG stays a JPEG.',
    },
  ],
} as const;
