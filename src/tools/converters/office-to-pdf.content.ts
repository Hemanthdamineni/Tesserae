export const content = {
  faq: [
    {
      q: 'Are my office documents uploaded to any server for conversion?',
      a: 'No. All conversions happen entirely inside your web browser on this device. Your documents, spreadsheets, presentations, and personal files never leave your computer.',
    },
    {
      q: 'Which file formats are supported for PDF conversion?',
      a: 'DOCX, XLSX, XLS, ODS, CSV, TSV, PPTX, ODT, RTF, Markdown, HTML, and plain text. Legacy binary formats (.doc, .ppt) and OpenDocument presentations (.odp) are not supported — re-save .doc and .ppt as .docx and .pptx in your office suite first.',
    },
    {
      q: 'Can I customize the exported PDF page size and orientation?',
      a: 'Yes. You can choose A4, US Letter, or Legal page size, switch between portrait and landscape, and toggle page numbers. Margins are fixed and cannot be changed.',
    },
    {
      q: 'Does it work offline without an active internet connection?',
      a: 'Yes. The app and its conversion libraries are cached by the service worker, so you can convert documents to PDF without an internet connection once the page has loaded.',
    },
  ],
  article: [
    {
      heading: 'Client-Side Office Document Conversion',
      body: 'Converting office documents into PDF files has historically required uploading confidential business files to cloud servers. Tesserae eliminates that privacy risk by parsing the document and drawing the PDF directly in your browser with pure TypeScript and pdf-lib. DOCX, XLSX, PPTX, and ODT packages are unpacked in memory and their XML read structurally; nothing is rendered by a full office layout engine, so no desktop office software is involved.',
    },
    {
      heading: 'Structural Rendering, Not a Layout Copy',
      body: 'The output is a clean, searchable text PDF built from the document structure. Word documents keep paragraph text, heading levels, bold runs, and tables. Each spreadsheet sheet becomes a table with a shaded header row and alternating row tint. Presentations produce one landscape page per slide with the slide title and its text as bullets. ODT files contribute paragraph text only, and RTF is reduced to plain text. Images, shapes, text boxes, multi-column layouts, embedded fonts, and exact spacing are not reproduced, so expect a readable document rather than a pixel-perfect copy of the original.',
    },
    {
      heading: 'Zero-Latency Private Document Processing',
      body: 'Because all parsing and rendering occurs locally on your hardware, conversion speeds are bounded only by your device performance rather than network bandwidth. You can safely convert contracts, financial spreadsheets, medical records, and legal briefs knowing that no telemetry, analytics, or third-party servers ever touch your sensitive information.',
    },
  ],
};
