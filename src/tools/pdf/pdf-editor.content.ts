export const content = {
  article: [
    {
      heading: 'In-browser PDF editing and annotation',
      body: 'Make corrections, additions, and notes to your PDF documents directly on your device without subscription fees or server uploads. Add free-floating text boxes with selectable fonts and sizing, apply opaque white-out blocks over outdated text to type clean replacements, highlight crucial passages, and draw clean geometric shapes. Everything renders immediately in high fidelity.',
    },
    {
      heading: 'Interactive forms and digital signatures',
      body: 'Turn static paperwork into fillable electronic forms with ease. Insert interactive text fields, multi-choice checkboxes, and date stamps directly onto document pages. You can draw your digital handwritten signature on-screen or place signature images onto agreement lines. All form fields can be tested interactively right inside the browser before finalizing.',
    },
    {
      heading: 'Security flattening and client-side processing',
      body: 'Before sharing completed documents, use the export flattening option to merge all annotations, text boxes, and signature stamps directly into the underlying page graphics. This locks the content against accidental alteration and ensures consistent rendering across third-party viewers. All processing happens 100% on your device, keeping sensitive legal documents entirely private.',
    },
  ],
  faq: [
    {
      q: 'Can I edit existing text in a PDF?',
      a: 'PDF files store text as absolute coordinates rather than fluid paragraphs. You can use the White-out tool to mask outdated text and place a new text box directly over the area to type clean corrections.',
    },
    {
      q: 'What does "Flatten on export" do?',
      a: 'Flattening permanently converts your annotations, signatures, white-out rectangles, and form values into static page graphics, preventing subsequent viewers from editing or separating them.',
    },
    {
      q: 'Can I sign documents with my drawn signature?',
      a: 'Yes. You can draw a signature directly on the canvas or insert a signature graphic, position it on the signature line, and resize it to fit perfectly.',
    },
  ],
} as const;
