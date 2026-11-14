export const content = {
  article: [
    {
      heading: 'How PDF recovery works',
      body: 'PDF files frequently become corrupted during interrupted downloads, broken email attachments, or failed disk writes. The repair tool utilizes qpdf compiled to WebAssembly to rebuild damaged cross-reference (xref) tables, restore orphaned object streams, and re-index document pages into a healthy PDF structure.',
    },
    {
      heading: 'Privacy and on-device processing',
      body: 'Your sensitive contracts, medical reports, and identity documents are repaired 100% locally on your computer. No data is transmitted to remote servers.',
    },
  ],
  faq: [
    {
      q: 'Can all corrupted PDFs be repaired?',
      a: 'If the PDF contains intact page data and content streams, structural recovery can rebuild the file. Files truncated before any content was written cannot be recovered.',
    },
    {
      q: 'What if the damaged PDF is password protected?',
      a: 'Enter the password in the optional password field so the engine can authenticate and repair encrypted structures.',
    },
  ],
} as const;
