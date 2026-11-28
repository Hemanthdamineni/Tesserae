import { PDFDocument, PDFName, PDFRef } from 'pdf-lib';
import { unzipSync, zipSync } from 'fflate';
import { sniffFormat, stripImage } from '../image/strip-metadata.core';

export interface MetadataProperty {
  file: string;
  category: 'image' | 'pdf' | 'office' | 'other';
  field: string;
  value: string;
}

/**
 * Inspect and sanitize Office Open XML documents (DOCX, XLSX, PPTX).
 */
export function inspectOfficeXml(
  entries: Record<string, Uint8Array>,
  filename: string,
): MetadataProperty[] {
  const findings: MetadataProperty[] = [];
  const textDecoder = new TextDecoder();

  // Inspect docProps/core.xml
  const coreBytes = entries['docProps/core.xml'];
  if (coreBytes) {
    const xml = textDecoder.decode(coreBytes);
    const creator = /<dc:creator>([^<]+)<\/dc:creator>/i.exec(xml)?.[1];
    if (creator)
      findings.push({
        file: filename,
        category: 'office',
        field: 'Author / Creator',
        value: creator,
      });

    const modifier = /<cp:lastModifiedBy>([^<]+)<\/cp:lastModifiedBy>/i.exec(xml)?.[1];
    if (modifier)
      findings.push({
        file: filename,
        category: 'office',
        field: 'Last Modified By',
        value: modifier,
      });

    const title = /<dc:title>([^<]+)<\/dc:title>/i.exec(xml)?.[1];
    if (title)
      findings.push({ file: filename, category: 'office', field: 'Document Title', value: title });
  }

  // Inspect docProps/app.xml
  const appBytes = entries['docProps/app.xml'];
  if (appBytes) {
    const xml = textDecoder.decode(appBytes);
    const company = /<Company>([^<]+)<\/Company>/i.exec(xml)?.[1];
    if (company)
      findings.push({
        file: filename,
        category: 'office',
        field: 'Company / Organization',
        value: company,
      });

    const manager = /<Manager>([^<]+)<\/Manager>/i.exec(xml)?.[1];
    if (manager)
      findings.push({ file: filename, category: 'office', field: 'Manager', value: manager });

    const app = /<Application>([^<]+)<\/Application>/i.exec(xml)?.[1];
    if (app)
      findings.push({
        file: filename,
        category: 'office',
        field: 'Application / Software',
        value: app,
      });
  }

  // Inspect comments for author names
  for (const [path, bytes] of Object.entries(entries)) {
    if (path.includes('comment') && path.endsWith('.xml')) {
      const xml = textDecoder.decode(bytes);
      const authors = [...xml.matchAll(/author="([^"]+)"/g)]
        .map((m) => m[1])
        .filter((a): a is string => Boolean(a));
      for (const author of new Set(authors)) {
        findings.push({
          file: filename,
          category: 'office',
          field: 'Comment Author',
          value: author,
        });
      }
    }
  }

  return findings;
}

/**
 * Remove all identifying metadata and author names from Office zip entries.
 */
export function scrubOfficeEntries(
  entries: Record<string, Uint8Array>,
): Record<string, Uint8Array> {
  const cleaned: Record<string, Uint8Array> = { ...entries };
  const textDecoder = new TextDecoder();
  const textEncoder = new TextEncoder();

  if (cleaned['docProps/core.xml']) {
    let xml = textDecoder.decode(cleaned['docProps/core.xml']);
    xml = xml.replace(/<dc:creator>[^<]*<\/dc:creator>/gi, '<dc:creator></dc:creator>');
    xml = xml.replace(
      /<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/gi,
      '<cp:lastModifiedBy></cp:lastModifiedBy>',
    );
    xml = xml.replace(/<dc:title>[^<]*<\/dc:title>/gi, '<dc:title></dc:title>');
    xml = xml.replace(/<dc:subject>[^<]*<\/dc:subject>/gi, '<dc:subject></dc:subject>');
    xml = xml.replace(/<cp:keywords>[^<]*<\/cp:keywords>/gi, '<cp:keywords></cp:keywords>');
    xml = xml.replace(
      /<dc:description>[^<]*<\/dc:description>/gi,
      '<dc:description></dc:description>',
    );
    cleaned['docProps/core.xml'] = textEncoder.encode(xml);
  }

  if (cleaned['docProps/app.xml']) {
    let xml = textDecoder.decode(cleaned['docProps/app.xml']);
    xml = xml.replace(/<Company>[^<]*<\/Company>/gi, '<Company></Company>');
    xml = xml.replace(/<Manager>[^<]*<\/Manager>/gi, '<Manager></Manager>');
    cleaned['docProps/app.xml'] = textEncoder.encode(xml);
  }

  // Scrub comment authors
  for (const [path, bytes] of Object.entries(cleaned)) {
    if (path.includes('comment') && path.endsWith('.xml')) {
      let xml = textDecoder.decode(bytes);
      xml = xml.replace(/author="[^"]*"/gi, 'author="Anonymous"');
      xml = xml.replace(/initials="[^"]*"/gi, 'initials="A"');
      cleaned[path] = textEncoder.encode(xml);
    }
  }

  return cleaned;
}

export function scrubOfficeBytes(
  bytes: Uint8Array,
  filename: string,
): { cleanBytes: Uint8Array; findings: MetadataProperty[] } {
  const entries = unzipSync(bytes);
  const findings = inspectOfficeXml(entries, filename);
  const cleanedEntries = scrubOfficeEntries(entries);
  const cleanBytes = zipSync(cleanedEntries);
  return { cleanBytes, findings };
}

/**
 * Inspect and sanitize PDF document metadata.
 */
export async function scrubPdfBytes(
  bytes: Uint8Array,
  filename: string,
): Promise<{ cleanBytes: Uint8Array; findings: MetadataProperty[] }> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const findings: MetadataProperty[] = [];

  const title = doc.getTitle();
  if (title) findings.push({ file: filename, category: 'pdf', field: 'Title', value: title });

  const author = doc.getAuthor();
  if (author) findings.push({ file: filename, category: 'pdf', field: 'Author', value: author });

  const subject = doc.getSubject();
  if (subject) findings.push({ file: filename, category: 'pdf', field: 'Subject', value: subject });

  const keywords = doc.getKeywords();
  if (keywords)
    findings.push({ file: filename, category: 'pdf', field: 'Keywords', value: keywords });

  const creator = doc.getCreator();
  if (creator)
    findings.push({ file: filename, category: 'pdf', field: 'Creator Tool', value: creator });

  const producer = doc.getProducer();
  if (producer)
    findings.push({ file: filename, category: 'pdf', field: 'PDF Producer', value: producer });

  const creationDate = doc.getCreationDate();
  if (creationDate)
    findings.push({
      file: filename,
      category: 'pdf',
      field: 'Creation Date',
      value: creationDate.toISOString(),
    });

  // Clear metadata
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');

  // Delete trailer Info dictionary and catalog Metadata XMP stream
  const context = doc.context;
  const infoRef = context.trailerInfo.Info;
  if (infoRef instanceof PDFRef) {
    context.delete(infoRef);
  }

  const catalog = doc.catalog;
  const metadataRef = catalog.get(PDFName.of('Metadata'));
  if (metadataRef instanceof PDFRef) {
    context.delete(metadataRef);
  }
  catalog.delete(PDFName.of('Metadata'));

  const cleanBytes = await doc.save();
  return { cleanBytes, findings };
}

/**
 * Inspect and sanitize JPEG, PNG, and WebP image metadata.
 */
export function scrubImageMetadata(
  bytes: Uint8Array,
  filename: string,
  keepIcc: boolean = true,
): { cleanBytes: Uint8Array; findings: MetadataProperty[] } {
  const format = sniffFormat(bytes);
  if (!format) {
    return { cleanBytes: bytes, findings: [] };
  }

  const outcome = stripImage(bytes, format, {
    keepColorProfile: keepIcc,
    removeComments: true,
  });

  const findings: MetadataProperty[] = outcome.removed.map((seg) => ({
    file: filename,
    category: 'image',
    field: seg.label,
    value: `${seg.size.toLocaleString()} bytes removed`,
  }));

  return { cleanBytes: outcome.bytes, findings };
}
