import type { ToolContent } from '@/lib/types';

export const content: ToolContent = {
  faq: [
    {
      q: 'Can I edit the converted Word DOCX file in Microsoft Office or Google Docs?',
      a: 'Yes. The generated .docx archive contains standard Office Open XML document markup that opens natively in Microsoft Word, LibreOffice Writer, Google Docs, and Apple Pages.',
    },
    {
      q: 'How are tables detected when converting PDF to Excel?',
      a: 'The converter analyses vertical and horizontal text coordinates across each PDF page, clustering aligned cell blocks into discrete rows and spreadsheet columns in the XLSX output.',
    },
    {
      q: 'Are complex multi-column layouts fully preserved?',
      a: 'Text flow, headings, paragraphs, and tables are accurately grouped. Because PDF is a print-oriented coordinate layout format, complex overlapping graphics and floating elements are approximated as sequential sections.',
    },
    {
      q: 'Is my confidential PDF uploaded to any external server?',
      a: 'Never. All parsing, text positioning, table reconstruction, and Office package assembly run 100% on-device inside your web browser sandbox.',
    },
  ],
  article: [
    {
      heading: 'Client-Side Document Reconstruction',
      body: 'Converting fixed-layout PDF files back into reflowable office documents requires structural analysis rather than mere text extraction. Tesserae examines font sizes, baseline coordinates, and bounding geometries on every page to distinguish titles, section headings, body paragraphs, and structured tabular grids. The result is an editable document ready for revision in standard office suites.',
    },
    {
      heading: 'Multi-Format Export Pipeline',
      body: 'Whether converting a legal contract to Word, financial statements to Excel, or a lecture deck to PowerPoint slides, the engine compiles native Open XML packages in memory. Excel spreadsheets receive genuine cell grids, Word documents include structured styles and page breaks, while PowerPoint files organize pages into slide decks with editable titles and bulleted points.',
    },
    {
      heading: 'Privacy and Data Confidentiality',
      body: 'Traditional PDF conversion portals require uploading sensitive corporate or personal records to remote cloud servers. Tesserae eliminates this vulnerability by executing the entire parsing and document synthesis pipeline locally inside your browser. No file data, telemetry, or cached fragments ever leave your machine.',
    },
  ],
};
