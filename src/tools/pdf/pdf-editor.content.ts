export const content = {
  article: [
    {
      heading: 'In-browser PDF editing and annotation',
      body: 'Make corrections and additions to your PDF documents directly on your device. Add free-floating text boxes, apply white-out over outdated text to retype clean corrections, highlight passages, and draw shapes without sending your data to any external server.',
    },
    {
      heading: 'Fillable forms and electronic signatures',
      body: 'Turn standard static documents into interactive forms by adding text input boxes, checkboxes, and date fields. Draw or upload your digital signature mark, place it anywhere on your document, and optionally flatten all fields on download to protect the final output.',
    },
  ],
  faq: [
    {
      q: 'Can I edit existing text in a PDF?',
      a: 'PDF text is stored as positioned glyphs rather than reflowable paragraphs. You can use the White-out tool to mask outdated text and retype corrections directly over it.',
    },
    {
      q: 'What does "Flatten on export" do?',
      a: 'Flattening bakes your annotations, white-outs, form inputs, and signatures permanently into the page graphics, locking them against accidental tampering.',
    },
  ],
} as const;
