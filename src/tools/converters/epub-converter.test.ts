import { describe, expect, it } from 'vitest';
import tool from './epub-converter.tool';
import { createEpub } from './epub-converter.core';

describe('epub-converter.tool', () => {
  it('converts an EPUB file to PDF output', async () => {
    const epubBytes = createEpub({
      title: 'Sample Ebook',
      author: 'Test Author',
      chapters: [
        {
          title: 'Introduction',
          content: 'This is the introduction chapter.',
        },
      ],
    });

    const file = new File([epubBytes as unknown as BlobPart], 'sample.epub', {
      type: 'application/epub+zip',
    });
    const result = await tool.run({
      files: [file],
      options: { mode: 'epub-to-pdf' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('sample.pdf');
  });

  it('converts a text document into EPUB output', async () => {
    const textContent = 'Chapter 1\n\nOnce upon a time in a digital realm...';
    const file = new File([textContent], 'story.txt', { type: 'text/plain' });

    const result = await tool.run({
      files: [file],
      options: { mode: 'text-to-epub' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('story.epub');
  });

  it('reads and outlines EPUB chapters', async () => {
    const epubBytes = createEpub({
      title: 'Guide to Cosmos',
      author: 'Astronomer',
      chapters: [
        {
          title: 'Stars',
          content: 'Stars are massive bodies of plasma.',
        },
      ],
    });

    const file = new File([epubBytes as unknown as BlobPart], 'cosmos.epub', {
      type: 'application/epub+zip',
    });
    const result = await tool.run({
      files: [file],
      options: { mode: 'read' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('cosmos-outline.txt');
    expect(result.notes?.[0]).toContain('Guide to Cosmos');
  });
});
