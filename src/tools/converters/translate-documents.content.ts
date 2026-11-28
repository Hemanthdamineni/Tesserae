/**
 * Editorial content for the translate-documents tool page.
 */
export const content = {
  article: [
    {
      heading: 'On-device translation, with one download you can see',
      body: 'Document Translator runs an Opus-MT neural translation model inside your browser using WebAssembly. Your document never leaves your computer: the only network request is fetching the model files from huggingface.co on first use. Because that download is about 120 MB per language pair, the tool tells you the size before it starts fetching and caches the files afterwards, so later translations work offline.',
    },
    {
      heading: 'Which language pairs actually work',
      body: 'This build supports English, Spanish, French and German in all 12 directions (English→Spanish, Spanish→English, French→German, and so on). Each direction has its own published Opus-MT model; there is no single multilingual model behind the tool. Pairs involving other languages are rejected with a clear message instead of producing placeholder text.',
    },
    {
      heading: 'What the output keeps — and what it does not',
      body: 'Plain text, Markdown and HTML are translated line by line, preserving heading markers and list bullets. DOCX files are translated in place inside word/document.xml, so paragraphs, tables and styles survive, but text split across several runs can read awkwardly. PDF is best-effort: the tool extracts the text layer and re-typesets it as a clean new PDF, so the original layout, images and columns are not preserved. Scanned PDFs without a text layer produce little or no translatable text.',
    },
    {
      heading: 'Licensed for commercial use',
      body: 'The models are Helsinki-NLP Opus-MT conversions published for transformers.js. Eleven of the twelve pairs are Apache-2.0; English→German is CC BY 4.0, which requires attribution to the Language Technology Research Group at the University of Helsinki — shown in the tool credits. Neither licence restricts commercial use, unlike non-commercial translation models such as NLLB.',
    },
  ],
  faq: [
    {
      q: 'Is my document uploaded anywhere?',
      a: 'No. Translation runs locally in your browser. The only download is the Opus-MT model for the selected language pair, fetched from huggingface.co and cached by your browser.',
    },
    {
      q: 'Which languages can I translate between?',
      a: 'English, Spanish, French and German, in all 12 directions. Other languages have no model in this build and are rejected with an error rather than a fake translation.',
    },
    {
      q: 'Which formats are supported?',
      a: 'PDF with a text layer, DOCX, Markdown (.md/.markdown), HTML and plain text. DOCX keeps its structure best-effort; PDF output is a re-typeset of the extracted text, not a layout-preserving translation.',
    },
    {
      q: 'Does it work offline?',
      a: 'After the model for a pair has been downloaded once, yes — it is cached in your browser and reused offline. Switching to a different pair requires another first-run download.',
    },
  ],
};
