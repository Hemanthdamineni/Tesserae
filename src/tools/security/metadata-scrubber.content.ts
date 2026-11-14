/**
 * Editorial content for the metadata-scrubber tool page.
 */
export const content = {
  article: [
    {
      heading: 'Hidden metadata in photos and documents',
      body: 'Every time you capture a picture with a smartphone or save a document in Word or Acrobat, hidden metadata tags are silently embedded. Photos often record your exact GPS location, camera serial number, and timestamp. PDFs and Office files embed author names, corporate titles, computer usernames, software licenses, and full editing revision histories. When shared online, this data creates significant privacy and security exposures.',
    },
    {
      heading: 'What gets scrubbed',
      body: 'Metadata Scrubber audits and permanently removes:\n- Photos: EXIF, GPS coordinates, camera serial numbers, lens info, and software tags.\n- PDFs: Document Title, Author, Subject, Keywords, Creator Tool, Producer, and XMP streams.\n- Office (DOCX, XLSX, PPTX): Author, Last Modified By, Company, Manager, and comment author identities.',
    },
    {
      heading: 'Lossless byte-level rewriting',
      body: 'Images and Office documents are cleaned by parsing container chunks and XML files directly at the binary byte level without re-encoding pixels or converting formatting. Your image quality is 100% identical, with zero loss in resolution or sharpness.',
    },
    {
      heading: 'Complete on-device privacy guarantee',
      body: 'No files are ever uploaded or transmitted over the network. All inspection and stripping algorithms run locally in your web browser using WebAssembly and memory streams.',
    },
  ],
  faq: [
    {
      q: 'Will scrubbing metadata reduce image quality?',
      a: 'No. The image pixel data is copied byte-for-byte without recompression. Only header chunks containing metadata are removed.',
    },
    {
      q: 'Does it remove GPS location from iPhone photos?',
      a: 'Yes. All GPS latitude, longitude, and altitude tags are completely removed.',
    },
    {
      q: 'Can I inspect what metadata was found before downloading?',
      a: 'Yes. The tool displays a comprehensive "What was found" audit table listing every single metadata property detected.',
    },
    {
      q: 'Are Office comment authors sanitized?',
      a: 'Yes. Author names in document comments are replaced with anonymous placeholders while preserving the comment text.',
    },
  ],
} as const;
