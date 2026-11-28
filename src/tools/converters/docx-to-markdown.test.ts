import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import type { FileRunResult } from '@/lib/types';
import tool from './docx-to-markdown.tool';
import { meta } from './docx-to-markdown.meta';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function makeDocx(bodyXml: string, extra: Record<string, Uint8Array> = {}): File {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}"><w:body>${bodyXml}</w:body></w:document>`;
  const zip = zipSync({
    'word/document.xml': strToU8(documentXml),
    ...extra,
  });
  return new File([zip as unknown as BlobPart], 'sample.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function paragraph(text: string, style?: string): string {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : '';
  return `<w:p>${pPr}<w:r><w:t>${text}</w:t></w:r></w:p>`;
}

function listItem(text: string, numId: string): string {
  return `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
}

async function outputText(result: FileRunResult): Promise<string> {
  const output = result.outputs[0];
  if (!output) throw new Error('no output file');
  return output.blob.text();
}

describe('docx-to-markdown', () => {
  it('converts docx headings, lists, and tables to Markdown', async () => {
    const numbering = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<w:numbering xmlns:w="${W_NS}">
  <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>`);

    const file = makeDocx(
      [
        paragraph('Report Title', 'Heading1'),
        paragraph('A short introduction.'),
        listItem('First bullet', '2'),
        listItem('Second bullet', '2'),
        listItem('Step one', '1'),
        `<w:tbl><w:tr><w:tc>${paragraph('Name')}</w:tc><w:tc>${paragraph('Value')}</w:tc></w:tr><w:tr><w:tc>${paragraph('Alpha')}</w:tc><w:tc>${paragraph('1')}</w:tc></w:tr></w:tbl>`,
      ].join(''),
      { 'word/numbering.xml': numbering },
    );

    const result = await tool.run({ files: [file], options: {} });
    const markdown = await outputText(result);

    expect(result.outputs[0]?.filename).toBe('sample.md');
    expect(markdown).toContain('# Report Title');
    expect(markdown).toContain('A short introduction.');
    expect(markdown).toMatch(/^-\s+First bullet/m);
    expect(markdown).toMatch(/^-\s+Second bullet/m);
    expect(markdown).toMatch(/^1\.\s+Step one/m);
    expect(markdown).toContain('| Name | Value |');
    expect(markdown).toContain('| --- | --- |');
    expect(markdown).toContain('| Alpha | 1 |');
  });

  it('converts HTML input', async () => {
    const html =
      '<h2>Overview</h2><p>Some <strong>bold</strong> text.</p><ul><li>Alpha</li><li>Beta</li></ul>';
    const file = new File([html], 'page.html', { type: 'text/html' });

    const result = await tool.run({ files: [file], options: {} });
    const markdown = await outputText(result);

    expect(markdown).toContain('## Overview');
    expect(markdown).toContain('**bold**');
    expect(markdown).toMatch(/^-\s+Alpha/m);
    expect(markdown).toMatch(/^-\s+Beta/m);
  });

  it('honours heading, bullet, and code block options', async () => {
    const html = '<h1>Title</h1><ul><li>One</li></ul><pre><code>let x = 1;</code></pre>';
    const file = new File([html], 'page.htm', { type: 'text/html' });

    const result = await tool.run({
      files: [file],
      options: { headingStyle: 'setext', bulletListMarker: '*', codeBlockStyle: 'indented' },
    });
    const markdown = await outputText(result);

    expect(markdown).toContain('Title\n=====');
    expect(markdown).toMatch(/^\*\s+One/m);
    expect(markdown).toContain('    let x = 1;');
  });

  it('rejects an invalid .docx with a ToolError', async () => {
    const file = new File(['this is not a zip'], 'broken.docx');

    await expect(tool.run({ files: [file], options: {} })).rejects.toMatchObject({
      name: 'ToolError',
      message: expect.stringMatching(/not a valid \.docx/),
    });
  });

  it('rejects unsupported file types', async () => {
    const file = new File(['plain text'], 'notes.txt', { type: 'text/plain' });

    await expect(tool.run({ files: [file], options: {} })).rejects.toThrow(
      /Unsupported file type "\.txt"/,
    );
  });

  it('rejects empty input', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/No file provided/i);
  });

  it('returns an empty Markdown file for empty HTML input', async () => {
    const file = new File([''], 'empty.html', { type: 'text/html' });

    const result = await tool.run({ files: [file], options: {} });

    expect(result.outputs).toHaveLength(1);
    expect(await outputText(result)).toBe('');
  });

  it('declares the expected metadata', () => {
    expect(meta.id).toBe('docx-to-markdown');
    expect(meta.category).toBe('converters');
    expect(meta.input).toBe('file');
    expect(meta.accept).toContain('.docx');
  });
});
