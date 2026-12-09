export const content = {
  article: [
    {
      heading: 'Two inputs, one frame',
      body: 'Drop a screenshot and it becomes the subject of the mockup. Paste text or code instead and that text is rendered as a dark code card first, then framed the same way, which covers the "share a snippet" case without opening an editor. Either way the frame, the background and the shadow are painted into the exported image, so the file is self-contained.',
    },
    {
      heading: 'Frames and backgrounds',
      body: 'The macOS frame draws three traffic lights in a light title bar; the browser frame draws an address pill with the text you type; minimal is a plain title bar; none places the subject edge to edge. Backgrounds are two-stop gradients (aurora, sunset, ocean, mono, dark) painted across the canvas, plus a flat solid option for screenshots that need a neutral setting.',
    },
    {
      heading: 'Sizing and aspect presets',
      body: 'Auto keeps the subject ratio, 16:9 suits slides and video, 1200×630 is the usual Open Graph card, and 1:1 is for square posts. The canvas is built at that ratio up to 2400 px on the long edge, and the subject is fitted inside the padded content box without cropping or upscaling — a small screenshot stays at its own size rather than turning into a blur.',
    },
    {
      heading: 'Padding, corners and shadow',
      body: 'Padding is a percentage of the shorter side, so the margin looks even on tall and wide canvases. Corner radius applies to the frame and clips the subject to match. The shadow is cast by the frame body, so it falls outside the window and never over the content. Export is PNG for crisp text or WebP for a smaller social image.',
    },
  ],
  faq: [
    {
      q: 'Does it upload my screenshot?',
      a: 'No. Decoding, drawing and encoding happen in this page, and the tool works offline.',
    },
    {
      q: 'Which file types can I drop?',
      a: 'PNG, JPEG and WebP. Convert HEIC photos or GIFs first; this tool does not decode them.',
    },
    {
      q: 'Can I add my own logo or heading?',
      a: 'Not in this version. The mockup frames the subject and paints the window chrome; text stamped on top is a job for image-add-text.',
    },
    {
      q: 'Why does a long line of code look small?',
      a: 'The code card sizes its font to the longest line so the whole line fits. Wrap the code or keep lines short for a larger result.',
    },
  ],
};
