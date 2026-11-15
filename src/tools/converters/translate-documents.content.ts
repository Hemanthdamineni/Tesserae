/**
 * Editorial content for the translate-documents tool page.
 */
export const content = {
  article: [
    {
      heading: 'Offline neural document translation with total privacy',
      body: 'Translating contracts, business plans, medical documents, and correspondence usually requires sending text to remote translation APIs where confidentiality cannot be guaranteed. Document Translator changes this by executing translation pipelines entirely inside your web browser using on-device machine learning. Your sensitive documents never leave your local computer.',
    },
    {
      heading: 'Permissive Opus-MT neural models and commercial compliance',
      body: 'Unlike non-commercial translation models such as NLLB, Document Translator utilizes the permissive CC-BY 4.0 licensed Opus-MT translation models developed by the Language Technology Research Group at the University of Helsinki. This ensures compliant, unrestricted personal and enterprise usage without legal licensing risks.',
    },
    {
      heading: 'Preserving document layout, headings, and formatting',
      body: 'Translating rich documents should never destroy their structure. The translation engine carefully parses paragraph hierarchies, bulleted items, table structures, and headings. For Microsoft Word (.docx) files, XML node boundaries are respected; for PDF files, translated text is automatically wrapped and formatted into clean printable pages.',
    },
    {
      heading: 'On-demand language packs and offline PWA functionality',
      body: 'Language models are downloaded on demand upon first selection and cached securely in your local browser storage. Once cached, the application functions seamlessly as a Progressive Web App (PWA) with zero active internet connection required, making it ideal for travel, air-gapped environments, and sensitive operations.',
    },
  ],
  faq: [
    {
      q: 'Are my translated documents uploaded to Google or Microsoft servers?',
      a: 'No. All machine translation inference occurs 100% locally on your computer using in-browser WebAssembly and WebGPU execution. Zero document bytes are uploaded.',
    },
    {
      q: 'Which document formats can I translate?',
      a: 'You can translate PDF documents with text layers, Microsoft Word files (.docx), Markdown documents (.md), HTML web pages, and plain text files (.txt).',
    },
    {
      q: 'Does it work offline without an active internet connection?',
      a: 'Yes. Once a language pair is initialized in your browser cache, the tool translates documents completely offline without network access.',
    },
  ],
};
