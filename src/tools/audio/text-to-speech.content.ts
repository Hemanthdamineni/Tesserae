/**
 * Editorial content for the text-to-speech tool page.
 *
 * Kept out of ``text-to-speech.meta.ts`` so the eager client registry never ships this
 * prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'What the run produces',
      body: 'Speaking cannot happen inside a pure function, so the tool validates the text and settings and returns the exact speech plan as JSON: the guarded text, the chosen voice URI or null, the clamped rate, pitch and volume, character and word counts, and how many sentence-aligned chunks the panel will speak. The report and the audio always agree.',
    },
    {
      heading: 'When to use it',
      body: 'Reach for this when you want hands-free or assistive reading: an article, a set of notes, a report, or a whole PDF. Type or paste text, or open a .txt, .md, .docx or PDF file and its text is extracted in this tab. Pick a browser voice, or switch to the Kokoro neural voice when you need an audio file.',
    },
    {
      heading: 'What the three sliders change',
      body: 'Rate runs 0.1 to 10 with 1 as normal speed, pitch runs 0 to 2 with 1 as the natural tone, and volume runs 0 to 1. Every value is clamped before use, so a malformed or out-of-range number silently becomes the nearest valid setting instead of breaking the plan.',
    },
    {
      heading: 'Limits and privacy',
      body: 'Long text is split into sentence-sized chunks and spoken one after another, with pause and stop working across the whole document. The panel accepts up to 100,000 characters and shows a note when that overall limit cuts the text. Browser voices play through your speakers and cannot be captured into a file; the Kokoro neural voice runs on-device after a one-time model download and can export WAV or MP3. PDFs need a text layer — a scan without one needs OCR first. The page does not upload document text.',
    },
  ],
  faq: [
    {
      q: 'Can I download the spoken audio as a file?',
      a: 'With the Kokoro neural voice, yes — it exports WAV or MP3. Browser voices play their output through your speakers and offer no way to capture the audio as a file, so that path has no download rather than a button that quietly produces nothing.',
    },
    {
      q: 'Why is my preferred voice missing?',
      a: 'The voice list comes from `speechSynthesis.getVoices()`, which is asynchronous — it can return an empty list until the browser’s engine is ready, so the panel also listens for the “voiceschanged” event and refills the list when the voices arrive. If a voice still does not appear, your browser may not have one installed for that language; Chromium and Firefox generally expose the voices your operating system ships.',
    },
    {
      q: 'Is there a length limit?',
      a: 'Up to 100,000 characters. Long text is split into sentence-sized chunks and read without cutting the document short; only past 100,000 characters is the text cut, with a visible note. That keeps extremely large files from exhausting the tab.',
    },
    {
      q: 'Can it read a scanned PDF?',
      a: 'No. A scanned page is an image with no text layer, so there is nothing to speak; the panel says so. Run the PDF OCR tool first, then open the searchable PDF here.',
    },
    {
      q: 'Does the text leave my device?',
      a: 'No. PDF and DOCX extraction runs in this tab, and browser voices are supplied by your browser and operating system. The optional Kokoro voice downloads its model from Hugging Face once, but the page never uploads the document text.',
    },
  ],
} as const;
