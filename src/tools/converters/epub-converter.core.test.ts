import { describe, expect, it } from 'vitest';
import { createEpub, epubToPdf, parseEpub } from './epub-converter.core';
import { ToolError } from '@/lib/types';

describe('epub-converter.core', () => {
  it('creates and parses an EPUB file cleanly', () => {
    const epubBytes = createEpub({
      title: 'The Great Journey',
      author: 'Jane Explorer',
      language: 'en',
      chapters: [
        {
          title: 'Chapter 1: The Departure',
          content:
            'The morning mist clung to the valleys as we set out on our voyage.\n\nEverything was silent.',
        },
        {
          title: 'Chapter 2: The Open Sea',
          content: 'Waves crested along the hull of the vessel.',
        },
      ],
    });

    expect(epubBytes).toBeInstanceOf(Uint8Array);
    expect(epubBytes.length).toBeGreaterThan(100);

    const parsed = parseEpub(epubBytes);
    expect(parsed.metadata.title).toBe('The Great Journey');
    expect(parsed.metadata.author).toBe('Jane Explorer');
    expect(parsed.metadata.language).toBe('en');
    expect(parsed.chapters.length).toBe(2);
    expect(parsed.chapters[0]!.title).toBe('Chapter 1: The Departure');
    expect(parsed.chapters[0]!.text).toContain('The morning mist');
    expect(parsed.chapters[1]!.title).toBe('Chapter 2: The Open Sea');
    expect(parsed.chapters[1]!.text).toContain('Waves crested');
    expect(parsed.totalWords).toBeGreaterThan(15);
  });

  it('converts an EPUB into PDF bytes', async () => {
    const epubBytes = createEpub({
      title: 'A Short Story',
      author: 'Arthur Pen',
      chapters: [
        {
          title: 'Prologue',
          content: 'This is the first chapter of the story with some interesting details.',
        },
      ],
    });

    const pdfBytes = await epubToPdf(epubBytes, { pageSize: 'a4' });
    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    expect(pdfBytes.length).toBeGreaterThan(100);

    // PDF Magic Bytes %PDF-
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });

  it('throws ToolError on corrupt input', () => {
    const corruptBytes = new Uint8Array([1, 2, 3, 4, 5]);
    expect(() => parseEpub(corruptBytes)).toThrow(ToolError);
  });
});
