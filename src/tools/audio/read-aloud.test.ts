import { describe, it, expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { ToolError } from '@/lib/types';
import {
  DEFAULT_CHUNK_LENGTH,
  docxToText,
  extractReadableText,
  pdfToText,
  sentenceIndexAt,
  splitSentences,
  splitSpeechChunks,
} from './read-aloud';

describe('splitSentences', () => {
  it('splits on terminal punctuation and keeps offsets exact', () => {
    const text = 'First sentence. Second one! Is this third? Yes.';
    const spans = splitSentences(text);
    expect(spans.map((s) => s.text)).toEqual([
      'First sentence.',
      'Second one!',
      'Is this third?',
      'Yes.',
    ]);
    for (const span of spans) expect(text.slice(span.start, span.end)).toBe(span.text);
  });

  it('does not split abbreviations or initials', () => {
    const text = 'Dr. Smith met J. K. Rowling at 5 p.m. today. They talked.';
    const spans = splitSentences(text);
    expect(spans).toHaveLength(2);
    expect(spans[0]!.text).toBe('Dr. Smith met J. K. Rowling at 5 p.m. today.');
  });

  it('treats a blank line as a sentence boundary', () => {
    const spans = splitSentences('A line without a stop\n\nAnother paragraph.');
    expect(spans.map((s) => s.text)).toEqual(['A line without a stop', 'Another paragraph.']);
  });

  it('accepts quotes after the stop', () => {
    const spans = splitSentences('“Go now.” She left.');
    expect(spans.map((s) => s.text)).toEqual(['“Go now.”', 'She left.']);
  });

  it('returns no spans for blank text', () => {
    expect(splitSentences('   \n\n  ')).toEqual([]);
  });
});

describe('splitSpeechChunks', () => {
  it('keeps short text as one chunk', () => {
    const text = 'Hello there. This is short.';
    expect(splitSpeechChunks(text)).toEqual([
      { text: 'Hello there. This is short.', start: 0, end: text.length },
    ]);
  });

  it('packs sentences up to the limit and preserves source slices', () => {
    const sentence = 'This sentence is moderately long and ends with a stop. ';
    const text = sentence.repeat(40);
    const chunks = splitSpeechChunks(text, 200);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(200);
      // Chunk text is a whitespace-normalised view of its source span.
      const source = text.slice(chunk.start, chunk.end).replace(/\s+/g, ' ').trim();
      expect(chunk.text).toBe(source);
    }
  });

  it('hard-splits an over-long sentence at word boundaries', () => {
    const words = Array.from({ length: 200 }, (_, i) => `word${i}`);
    const text = words.join(' ');
    const chunks = splitSpeechChunks(text, 80);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(80);
      expect(chunk.text.startsWith('word')).toBe(true);
      expect(chunk.text.endsWith('word')).toBe(false);
    }
    // Nothing is lost: every word appears exactly once.
    const joined = chunks.map((c) => c.text).join(' ');
    expect(joined.split(/\s+/)).toEqual(words);
  });

  it('never splits mid-word', () => {
    const text = 'a'.repeat(500);
    const chunks = splitSpeechChunks(text, 100);
    expect(chunks.map((c) => c.text).join('')).toBe(text);
  });

  it('applies the default limit', () => {
    const text = 'Hi. '.repeat(1000);
    const chunks = splitSpeechChunks(text);
    for (const chunk of chunks) expect(chunk.text.length).toBeLessThanOrEqual(DEFAULT_CHUNK_LENGTH);
  });
});

describe('sentenceIndexAt', () => {
  const spans = splitSentences('One. Two. Three.');

  it('maps an offset inside a sentence', () => {
    expect(sentenceIndexAt(spans, 0)).toBe(0);
    expect(sentenceIndexAt(spans, spans[1]!.start + 1)).toBe(1);
  });

  it('returns -1 outside every sentence', () => {
    expect(sentenceIndexAt(spans, -1)).toBe(-1);
    expect(sentenceIndexAt(spans, 9999)).toBe(-1);
  });
});

describe('docxToText', () => {
  it('reads paragraphs, tabs, breaks and entities from document.xml', async () => {
    const xml = `<?xml version="1.0"?><w:document xmlns:w="w">
      <w:body>
        <w:p><w:r><w:t>Hello &amp; welcome</w:t></w:r></w:p>
        <w:p><w:r><w:t>Second</w:t><w:tab/><w:t>line</w:t><w:br/><w:t>next</w:t></w:r></w:p>
      </w:body>
    </w:document>`;
    const bytes = zipSync({
      '[Content_Types].xml': strToU8('<Types/>'),
      'word/document.xml': strToU8(xml),
    });
    await expect(docxToText(bytes)).resolves.toBe('Hello & welcome\n\nSecond\tline\nnext');
  });

  it('rejects an archive without a main document part', async () => {
    const bytes = zipSync({ 'other.xml': strToU8('<x/>') });
    await expect(docxToText(bytes)).rejects.toThrow(/not a Word document/);
  });
});

describe('extractReadableText', () => {
  it('reads plain text and markdown', async () => {
    const file = new File(['Hello world'], 'notes.txt', { type: 'text/plain' });
    await expect(extractReadableText(file)).resolves.toEqual({ text: 'Hello world' });
    const md = new File(['# Title\n\nBody'], 'notes.md', { type: '' });
    await expect(extractReadableText(md)).resolves.toEqual({ text: '# Title\n\nBody' });
  });

  it('rejects empty text files', async () => {
    const file = new File(['  '], 'empty.txt', { type: 'text/plain' });
    await expect(extractReadableText(file)).rejects.toThrow(ToolError);
  });

  it('rejects legacy .doc with an instruction', async () => {
    const file = new File(['x'], 'old.doc', { type: 'application/msword' });
    const error = await extractReadableText(file).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ToolError);
    expect((error as ToolError).message).toMatch(/Legacy .doc/);
    expect((error as ToolError).hint).toMatch(/save it as \.docx or PDF/);
  });

  it('rejects unsupported binary types', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    await expect(extractReadableText(file)).rejects.toThrow(/cannot be read aloud/);
  });

  it('extracts the text layer of a real PDF', async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage([300, 200]);
    page.drawText('Hello from a PDF', { x: 20, y: 100, size: 18, font });
    const bytes = await pdf.save();
    const file = new File([bytes.slice().buffer as ArrayBuffer], 'sample.pdf', {
      type: 'application/pdf',
    });
    const { text } = await extractReadableText(file);
    expect(text).toContain('Hello from a PDF');
  });
});

describe('pdfToText', () => {
  it('rejects a file that is not a PDF', async () => {
    await expect(pdfToText(new Uint8Array([1, 2, 3]))).rejects.toThrow(/not a valid/);
  });
});
