import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { zipSync } from 'fflate';
import tool from './metadata-scrubber.tool';
import { inspectOfficeXml, scrubOfficeEntries, scrubPdfBytes } from './metadata-scrubber.core';

describe('office metadata inspection and scrubbing', () => {
  it('detects and scrubs author, company, and comment authors from office XML', () => {
    const textEncoder = new TextEncoder();
    const mockCoreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>Secret Strategy</dc:title>
  <dc:creator>Alice Engineer</dc:creator>
  <cp:lastModifiedBy>Bob Director</cp:lastModifiedBy>
</cp:coreProperties>`;

    const mockAppXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Company>MegaCorp Inc</Company>
  <Manager>Carol VP</Manager>
</Properties>`;

    const mockCommentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:comment w:id="1" w:author="Alice Engineer" w:date="2026-11-15T00:00:00Z">
    <w:p><w:r><w:t>Confidential comment</w:t></w:r></w:p>
  </w:comment>
</w:comments>`;

    const entries = {
      'docProps/core.xml': textEncoder.encode(mockCoreXml),
      'docProps/app.xml': textEncoder.encode(mockAppXml),
      'word/comments.xml': textEncoder.encode(mockCommentXml),
    };

    const findings = inspectOfficeXml(entries, 'report.docx');
    expect(findings.length).toBeGreaterThanOrEqual(4);
    expect(findings.some((f) => f.value === 'Alice Engineer')).toBe(true);
    expect(findings.some((f) => f.value === 'MegaCorp Inc')).toBe(true);

    const cleaned = scrubOfficeEntries(entries);
    const textDecoder = new TextDecoder();
    const cleanCore = textDecoder.decode(cleaned['docProps/core.xml']);
    expect(cleanCore).not.toContain('Alice Engineer');
    expect(cleanCore).not.toContain('Bob Director');

    const cleanApp = textDecoder.decode(cleaned['docProps/app.xml']);
    expect(cleanApp).not.toContain('MegaCorp Inc');

    const cleanComments = textDecoder.decode(cleaned['word/comments.xml']);
    expect(cleanComments).not.toContain('author="Alice Engineer"');
    expect(cleanComments).toContain('author="Anonymous"');
  });
});

describe('pdf metadata scrubbing', () => {
  it('extracts metadata and removes all properties and dictionary entries', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 400]);
    doc.setTitle('Financial Audit 2026');
    doc.setAuthor('John CFO');
    doc.setSubject('Q4 Financials');
    doc.setKeywords(['confidential', 'internal']);
    const rawBytes = await doc.save();

    const { cleanBytes, findings } = await scrubPdfBytes(rawBytes, 'audit.pdf');

    expect(findings.some((f) => f.field === 'Title' && f.value === 'Financial Audit 2026')).toBe(
      true,
    );
    expect(findings.some((f) => f.field === 'Author' && f.value === 'John CFO')).toBe(true);

    const cleanedDoc = await PDFDocument.load(cleanBytes);
    expect(cleanedDoc.getTitle()).toBeUndefined();
    expect(cleanedDoc.getAuthor()).toBeUndefined();
    expect(cleanedDoc.getSubject()).toBeUndefined();
  });
});

describe('metadata-scrubber tool run', () => {
  it('processes batch of PDF and Office files and returns audit report', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 300]);
    doc.setTitle('Project Roadmap');
    doc.setAuthor('Lead Architect');
    const pdfBytes = await doc.save();

    const pdfFile = new File([pdfBytes.buffer as ArrayBuffer], 'roadmap.pdf', {
      type: 'application/pdf',
    });

    const officeEntries = {
      'docProps/core.xml': new TextEncoder().encode(
        '<cp:coreProperties xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Dave</dc:creator></cp:coreProperties>',
      ),
    };
    const docxBytes = zipSync(officeEntries);
    const docxFile = new File([docxBytes.buffer as ArrayBuffer], 'notes.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    const result = await tool.run({
      files: [pdfFile, docxFile],
      options: { mode: 'scrub' },
    });

    expect(result.outputs).toHaveLength(2);
    expect(result.outputs[0]!.filename).toBe('roadmap-clean.pdf');
    expect(result.outputs[1]!.filename).toBe('notes-clean.docx');
    expect(result.report).toBeDefined();
    expect(result.stats?.tagsFound).toBeGreaterThanOrEqual(2);
  });
});
