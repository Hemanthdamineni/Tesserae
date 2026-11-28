export const content = {
  faq: [
    {
      q: 'Does the scanner detect the page edges automatically?',
      a: 'No. Corner selection is manual by design: four handles start at the image edges and you drag each one onto the paper corner. That keeps the result predictable on pages with dark backgrounds, tabs, or a hand holding the paper, where automatic detection often guesses wrong.',
    },
    {
      q: 'How are multiple pages combined into one PDF?',
      a: 'Each photo becomes one PDF page, in the order shown in the page list. Add or remove photos before exporting, drag each page’s corners, then save once — the output is a single PDF containing every page.',
    },
    {
      q: 'What does the perspective correction do?',
      a: 'The four corners define a quadrilateral. The scanner maps that quadrilateral onto a rectangle whose size follows the page’s real width and height, so a photo taken at an angle comes out flat and square instead of trapezoid-shaped.',
    },
    {
      q: 'Are my photos uploaded anywhere?',
      a: 'Never. Decoding, perspective flattening, greyscale conversion, contrast adjustment and PDF assembly all run inside your browser. No image or PDF data is sent to a server.',
    },
  ],
  article: [
    {
      heading: 'From angled photo to flat page',
      body: 'A phone photo of a sheet of paper is a perspective projection: the edge nearest the camera is wider than the far edge, and the whole page is rotated. The scanner solves this with a projective transform. The four corners you place define a quadrilateral in the photo, and a homography maps that shape onto a rectangle. Output dimensions come from the quadrilateral’s edge lengths, so a portrait page stays portrait and a landscape page stays landscape rather than being squashed into a fixed frame.',
    },
    {
      heading: 'Tone control for readable text',
      body: 'After flattening, each pixel is optionally converted to greyscale using a luminance weighting that matches how text and pencil marks read on paper. The contrast control pushes values away from mid-grey, which recovers faint print and faded ink; the shadow option stretches near-white tones to pure white so uneven lighting and the grey cast of a desk fall away. Both adjustments run on the full-resolution pixels before the page is encoded.',
    },
    {
      heading: 'One PDF, many pages',
      body: 'Photos are collected in a page list, each with its own four corners, so pages of different sizes and angles can be scanned in one pass. On export, every page is flattened, toned and encoded, then written into a single PDF with a standard A4 page size in the matching orientation. The document is assembled locally with pdf-lib and offered as one download; nothing is uploaded and no page leaves the device.',
    },
  ],
};
