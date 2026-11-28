import { describe, expect, it } from 'vitest';
import { strToU8 } from 'fflate';
import {
  createPipelineTranslator,
  defaultMockTranslator,
  isSupportedPair,
  resolveOpusModel,
  SUPPORTED_LANGUAGES,
  SUPPORTED_PAIRS,
  translateDocument,
  translateTextContent,
  type TranslatorFn,
} from './translate-documents.core';

/** Fake neural translator: deterministic and call-recording. */
function fakeTranslator(): { translator: TranslatorFn; calls: string[][] } {
  const calls: string[][] = [];
  return {
    calls,
    translator: async (texts) => {
      calls.push(texts);
      return texts.map((text) => `ES:${text}`);
    },
  };
}

describe('translate-documents.core', () => {
  it('supports English, Spanish, French and German in all twelve directions', () => {
    expect(SUPPORTED_LANGUAGES.map((language) => language.code)).toEqual(['en', 'es', 'fr', 'de']);
    expect(SUPPORTED_PAIRS).toHaveLength(12);
    expect(isSupportedPair('en', 'es')).toBe(true);
    expect(isSupportedPair('de', 'fr')).toBe(true);
    expect(isSupportedPair('en', 'it')).toBe(false);
  });

  it('resolves only pairs that have a published Opus-MT model', () => {
    expect(resolveOpusModel('en', 'es')).toBe('Xenova/opus-mt-en-es');
    expect(resolveOpusModel('de', 'fr')).toBe('Xenova/opus-mt-de-fr');
    expect(() => resolveOpusModel('en', 'it')).toThrow(/no on-device translation model/i);
    expect(() => resolveOpusModel('xx', 'es')).toThrow(/no on-device translation model/i);
  });

  it('translates the whole document in one translator call, preserving markdown', async () => {
    const { translator, calls } = fakeTranslator();
    const markdown = '# Welcome\n\nThis is a sample document.\n\n- First point\n- Second point';
    const res = await translateTextContent(markdown, 'en', 'es', translator);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual([
      'Welcome',
      'This is a sample document.',
      'First point',
      'Second point',
    ]);
    expect(res.text).toContain('# ES:Welcome');
    expect(res.text).toContain('- ES:First point');
    expect(res.text).not.toContain('[ES]');
    expect(res.words).toBeGreaterThan(5);
    expect(res.sentences).toBe(4);
  });

  it('translates document files cleanly', async () => {
    const { translator } = fakeTranslator();
    const textBytes = strToU8('Hello world. Privacy is fundamental.');
    const result = await translateDocument(textBytes, 'notes.markdown', 'en', 'fr', translator);

    expect(result.outFilename).toBe('notes-fr.md');
    expect(result.mimeType).toBe('text/markdown');
    expect(new TextDecoder().decode(result.translatedBytes)).toContain('ES:Hello world.');
    expect(result.words).toBeGreaterThan(4);
  });

  it('adapts a transformers.js translation pipeline and rejects row-count mismatches', async () => {
    const translator = createPipelineTranslator(async (texts) =>
      texts.map((text) => ({ translation_text: `Hola ${text}` })),
    );
    await expect(translator(['one', 'two'], 'en', 'es')).resolves.toEqual(['Hola one', 'Hola two']);
    await expect(translator([], 'en', 'es')).resolves.toEqual([]);

    const broken = createPipelineTranslator(async () => [{ translation_text: 'only one' }]);
    await expect(broken(['one', 'two'], 'en', 'es')).rejects.toThrow(
      /unexpected number of results/i,
    );
  });

  it('never fabricates a translation when no runtime is wired', async () => {
    const res = await translateTextContent('Hello', 'en', 'es');
    expect(res.text).toBe('Hello');
    await expect(defaultMockTranslator(['hi'], 'en', 'es')).resolves.toEqual(['[ES] hi']);
  });
});
