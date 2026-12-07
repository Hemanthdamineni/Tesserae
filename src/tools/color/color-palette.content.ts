export const content = {
  article: [
    {
      heading: 'A palette from a colour, or from a photo',
      body: 'Type a hex value or a CSS colour name and the base is converted to HSL, where hue rotation and lightness steps are simple. Upload an image instead and the pixels are grouped into coarse 5-bit buckets, counted, and the fullest buckets averaged back into hex values — a fast dominant-colour read rather than a full median cut.',
    },
    {
      heading: 'The six harmony schemes',
      body: 'Complementary pairs the base with the hue 180° away. Analogous lists five neighbours at ±30° and ±60°. Triadic and tetradic rotate by 120° and 90° respectively. Shades hold the hue and walk lightness from 95% down to 10%, which gives a usable light-to-dark ramp for a single brand colour.',
    },
    {
      heading: 'Tailwind-style scales',
      body: 'The Tailwind scheme produces the eleven steps a Tailwind config expects, named 50 to 950. The base keeps its own lightness and the steps around it move up and down from there, with saturation easing off at the light and dark ends. The centre step reproduces your input exactly.',
    },
    {
      heading: 'Taking the result elsewhere',
      body: 'Every run downloads palette.css, a :root block of custom properties named with the prefix you choose, and palette.json, an array of { hex, name } objects for a design token script. The palette is also listed as swatches on the page. Nothing is uploaded, and the image is never copied anywhere but this tab.',
    },
  ],
  faq: [
    {
      q: 'How are image colours chosen?',
      a: 'Opaque pixels are counted in coarse colour buckets and the fullest buckets are averaged. Near-transparent pixels are skipped, so a cut-out logo does not return a black or white background.',
    },
    {
      q: 'Does a palette guarantee accessible contrast?',
      a: 'No. A pairing is only accessible if you check it: run the foreground and background through the contrast checker before shipping.',
    },
    {
      q: 'Which colour formats can I type?',
      a: '#rgb, #rrggbb and the built-in CSS colour names. rgb(), hsl() and oklch() are not parsed here; use the colour converter to turn those into hex first.',
    },
    {
      q: 'Is my image uploaded?',
      a: 'No. Decoding and sampling happen in this page, and the tool works offline.',
    },
  ],
};
