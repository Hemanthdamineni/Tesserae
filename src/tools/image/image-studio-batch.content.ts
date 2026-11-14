/**
 * Editorial content for the image-studio-batch tool page.
 */
export const content = {
  article: [
    {
      heading: 'All-in-one on-device image processing',
      body: 'Image Studio combines batch image conversion, resizing, and compression into a single client-side workspace. You can convert between JPG, PNG, WebP, AVIF, HEIC, and SVG, resize images by percentage or bounding boxes, and compress to exact target file sizes such as 20KB or 50KB.',
    },
    {
      heading: 'Target file size compression',
      body: 'Online application forms, exam portals, and government portals often enforce strict file size caps (e.g. max 50KB or 20KB). Instead of guessing compression sliders, Image Studio uses an automated iterative quality search and downsampler to guarantee the output image meets the required byte threshold.',
    },
    {
      heading: 'Batch conversion and privacy',
      body: 'Every single file is decoded, transformed, and re-encoded purely within your browser using OffscreenCanvas and WebAssembly. Your photos, personal IDs, and documents never leave your computer.',
    },
    {
      heading: 'Preserving transparency and stripping metadata',
      body: 'Formats with transparency like PNG and WebP preserve alpha channels. When exporting to JPEG, transparent areas are smoothly flattened onto clean white backgrounds. All privacy-sensitive EXIF tags including GPS location and camera serial numbers are stripped automatically.',
    },
  ],
  faq: [
    {
      q: 'How do I compress an image to exactly 20KB or 50KB?',
      a: 'Select "Target File Size (KB)" under compression mode and enter 20 or 50. The tool automatically searches the optimal quality level and scales if needed so the file lands under the limit.',
    },
    {
      q: 'Can I convert Apple HEIC photos?',
      a: 'Yes. Apple iPhone HEIC and HEIF photos are decoded on-device using WebAssembly and can be converted to JPG, PNG, or WebP.',
    },
    {
      q: 'Are my images uploaded to any cloud server?',
      a: 'No. All image operations occur strictly on your local machine using standard web APIs and WebAssembly. No network data is transferred.',
    },
    {
      q: 'What rename pattern tokens are available?',
      a: 'You can use {name} for the base filename, {ext} for the extension, {width} and {height} for dimensions, {size} for the size in KB, and {index} for the sequence number.',
    },
  ],
} as const;
