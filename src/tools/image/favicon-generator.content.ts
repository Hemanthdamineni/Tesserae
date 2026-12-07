export const content = {
  article: [
    {
      heading: 'A complete icon set from one source',
      body: 'A site needs more than a single image: a 16 and 32 pixel icon for tabs, a 48 for older Windows shells, a 180 "apple-touch-icon" for home screens, and 192 and 512 for Android and the web manifest. This tool renders all of them from one uploaded logo, or from an emoji or a short monogram you type, and packs them with an ICO, an SVG and a manifest into a single ZIP.',
    },
    {
      heading: 'A real ICO, not a renamed PNG',
      body: 'The favicon.ico contains three PNG members at 16, 32 and 48 pixels, described by the ICO directory header so each size reports its own dimensions. Browsers and Windows both pick the closest match; a screenshot tool or shell that only reads the first entry still gets a usable icon.',
    },
    {
      heading: 'Text icons and the SVG',
      body: 'Typed source is drawn as an SVG first: a rounded or square background with the glyph centered, which is then rasterized for every PNG and ICO size. When you type the source, that SVG ships as favicon.svg, so modern browsers can use the vector directly. When you upload a raster logo there is nothing vector to ship, so the file in the ZIP is a placeholder comment and the tool says so rather than pretending it scales.',
    },
    {
      heading: 'Where the files go',
      body: 'favicon.ico belongs in the site root so /favicon.ico resolves. The PNGs, favicon.svg and site.webmanifest can live at any path, as long as the manifest icon paths and the HTML link tags match. The result notes give the three link tags to paste. The crop is centered and never scaled past the source, so a small logo stays sharp instead of being blown up.',
    },
  ],
  faq: [
    {
      q: 'Does the image leave my device?',
      a: 'No. Decoding, resizing and ZIP packing all happen in the page, and the tool works offline.',
    },
    {
      q: 'Why is my uploaded logo cropped?',
      a: 'Favicons are square. The tool takes the largest centered square it can from the image rather than stretching it, so wide logos lose their edges.',
    },
    {
      q: 'Can I get a vector favicon from a PNG?',
      a: 'Not from this tool. Tracing a raster into vectors is a separate job; uploading a logo produces a placeholder SVG, not a trace.',
    },
    {
      q: 'What does site.webmanifest contain?',
      a: 'The site name, the 192 and 512 PNG icons, a white theme and background colour and standalone display mode. Edit the paths if you host the icons somewhere other than the root.',
    },
  ],
};
