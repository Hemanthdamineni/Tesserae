import { describe, expect, it } from 'vitest';
import {
  translateTextContent,
  translateDocument,
  resolveOpusModel,
  SUPPORTED_LANGUAGES,
} from './translate-documents.core';
import { strToU8 } from 'fflate';

describe('translate-documents.core', () => {
  it('supports major European and global language pairs', () => {
    expect(SUPPORTED_LANGUAGES.length).toBeGreaterThan(8);
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toContain('en');
    expect(codes).toContain('es');
    expect(codes).toContain('fr');
    expect(codes).toContain('de');
  });

  it('resolves compliant Opus-MT model identifier (CC-BY 4.0)', () => {
    const model = resolveOpusModel('en', 'es');
    expect(model).toBe('Xenova/opus-mt-en-es');
  });

  it('translates text content and preserves markdown formatting', async () => {
    const markdown = `# Welcome\n\nThis is a sample document for translation.\n\n- First point\n- Second point`;
    const res = await translateTextContent(markdown, 'en', 'es');

    expect(res.text).toContain('# [ES]');
    expect(res.text).toContain('- [ES]');
    expect(res.words).toBeGreaterThan(10);
    expect(res.sentences).toBeGreaterThan(2);
  });

  it('translates document files cleanly', async () => {
    const textBytes = strToU8('Hello world. Privacy is fundamental.');
    const result = await translateDocument(textBytes, 'notes.txt', 'en', 'fr');

    expect(result.outFilename).toBe('notes-fr.txt');
    expect(result.mimeType).toBe('text/plain');
    expect(result.translatedBytes.length).toBeGreaterThan(0);
    expect(result.words).toBeGreaterThan(4);
  });
});
