export const content = {
  faq: [
    {
      q: 'Are my office documents uploaded to any server for conversion?',
      a: 'No. All conversions happen entirely inside your web browser on this device. Your documents, spreadsheets, presentations, and personal files never leave your computer.',
    },
    {
      q: 'Which file formats are supported for PDF conversion?',
      a: 'You can convert Microsoft Word (DOCX), Excel spreadsheets (XLSX, XLS, CSV), PowerPoint slide decks (PPTX), OpenDocument files (ODT, ODS, ODP), Rich Text (RTF), Markdown, plain text, and HTML.',
    },
    {
      q: 'Can I customize the page dimensions and margins of the exported PDF?',
      a: 'Yes. You can choose standard A4, US Letter, or Legal page sizes, toggle between portrait and landscape orientations, and automatically add page numbers.',
    },
    {
      q: 'Does it work offline without an active internet connection?',
      a: 'Yes. The conversion engines are cached locally by the service worker, allowing you to convert documents to PDF anytime without an internet connection.',
    },
  ],
  article: [
    {
      heading: 'Client-Side Office Document Conversion',
      body: 'Converting office documents into standardized PDF files has historically required uploading confidential business files to cloud servers. Tesserae eliminates this privacy risk by executing the entire document parsing and rendering engine directly within your browser. Word documents, spreadsheets, presentations, and markdown files are transformed into high-fidelity PDF documents using client-side WebAssembly and pure TypeScript rendering engines.',
    },
    {
      heading: 'High-Fidelity Document and Table Rendering',
      body: 'Our converter intelligently parses the underlying document structure. For Word documents, it translates heading hierarchies, formatted paragraphs, bulleted lists, and complex data tables directly into vector PDF drawing commands. For spreadsheets, workbooks are converted into clean tabular layouts with automatic column width calculation, alternating row shading, and multi-page pagination. Presentations are converted with one landscape slide per page.',
    },
    {
      heading: 'Zero-Latency Private Document Processing',
      body: 'Because all parsing and rendering occurs locally on your hardware, conversion speeds are bounded only by your device performance rather than network bandwidth. You can safely convert contracts, financial spreadsheets, medical records, and legal briefs knowing that no telemetry, analytics, or third-party servers ever touch your sensitive information.',
    },
  ],
};
