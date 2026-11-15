export const content = {
  article: [
    {
      heading: 'How PDF structure recovery works',
      body: 'PDF documents can become corrupt when transfers are interrupted, email attachments are mangled, or disk blocks fail. This tool uses qpdf compiled to WebAssembly to perform surgical structural recovery. It reconstructs missing or damaged cross-reference (xref) tables, unzips and verifies object streams, reconnects orphaned page trees, and resets byte offset pointers to create an intact, spec-compliant PDF file.',
    },
    {
      heading: 'Fixing invalid object streams and metadata',
      body: 'Beyond basic table repair, the recovery engine detects broken compression filters and recovers damaged page contents. It validates trailer dictionaries, restores broken catalog roots, and clears syntax irregularities that trigger reader errors like "file is damaged" or "cannot be opened" in Adobe Acrobat, Chrome, and Preview. Repaired documents open cleanly without rendering warnings.',
    },
    {
      heading: 'Guaranteed local privacy and client-side processing',
      body: 'Your sensitive business contracts, medical histories, and confidential financial reports are analyzed and repaired entirely inside your local browser memory. No document data is ever sent to external cloud servers, ensuring strict adherence to privacy compliance standards. Once downloaded, the application runs entirely offline.',
    },
  ],
  faq: [
    {
      q: 'Can all corrupted PDFs be repaired?',
      a: 'If the PDF contains surviving page streams and content dictionaries, structural reconstruction can reliably rebuild the document. Files truncated before any content streams were written cannot be recovered.',
    },
    {
      q: 'What if the damaged PDF is password protected?',
      a: 'Provide the document password in the optional password field so that the recovery engine can decrypt object streams and reconstruct encrypted table structures.',
    },
    {
      q: 'Does repairing change my original PDF layout or text?',
      a: 'No. The repair process restores the internal structural indexes, pointers, and object tables without altering text content, vectors, or image data.',
    },
  ],
} as const;
