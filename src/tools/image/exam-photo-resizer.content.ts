/**
 * Editorial content for the exam-photo-resizer tool page.
 */
export const content = {
  article: [
    {
      heading: 'Precision resizing for government exams and passports',
      body: 'Government recruitment portals (SSC, UPSC, IBPS, RRB, State PSCs) and entrance exams (NEET, JEE) enforce strict rules on photo dimensions and file sizes. Uploads are rejected if an image is even 1 KB above the maximum or 1 KB below the minimum. Exam Photo Resizer formats photos and signatures to the exact pixel dimensions and guarantees the file size falls precisely within the required range.',
    },
    {
      heading: 'Automated face centering and proportion',
      body: 'Standard passport photos require the face to occupy 70% to 80% of the vertical frame with adequate headroom above the hair. Our intelligent crop engine automatically positions the crop window to preserve head and shoulder proportions while removing excess background.',
    },
    {
      heading: 'Ready-to-print photo sheets',
      body: 'Need physical prints for exam hall admission tickets or visa interviews? Select the 4x6" or A4 Print Sheet option to generate a perfectly spaced multi-photo grid with clean cut marks ready to print on standard glossy photo paper at any local studio or home printer.',
    },
    {
      heading: '100% private and on-device',
      body: 'Identity photos and signatures are sensitive biometric documents. With Tesserae, all processing occurs entirely in your browser using local canvas and WebAssembly technologies. Your photos never leave your device.',
    },
  ],
  faq: [
    {
      q: 'What are the photo dimensions for SSC CGL / CHSL?',
      a: 'SSC requires a passport photograph of 3.5 cm x 4.5 cm (200 x 230 pixels) with a file size between 20 KB and 50 KB in JPEG format.',
    },
    {
      q: 'What are the signature requirements for UPSC?',
      a: 'UPSC requires signatures with dimensions between 350 x 350 and 1000 x 1000 pixels with file size between 20 KB and 300 KB.',
    },
    {
      q: 'Can I print multiple passport photos on 4x6 inch paper?',
      a: 'Yes. Select "4x6 inch Print Sheet" under print options to generate a ready-to-print layout containing multiple passport photos with cut guidelines.',
    },
    {
      q: 'Does it support signatures and thumb impressions?',
      a: 'Yes. Presets include official signature specifications for SSC, UPSC, and IBPS, as well as custom dimensions.',
    },
  ],
} as const;
