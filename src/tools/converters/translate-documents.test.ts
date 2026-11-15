import { describe, expect, it } from 'vitest';
import tool from './translate-documents.tool';

describe('translate-documents.tool', () => {
  it('translates text document and produces translated output file', async () => {
    const textContent = 'Welcome to privacy-first document processing.\nAll operations are offline.';
    const file = new File([textContent], 'privacy.txt', { type: 'text/plain' });

    const result = await tool.run({
      files: [file],
      options: { sourceLang: 'en', targetLang: 'es' },
    });

    expect(result.outputs).toBeDefined();
    expect(result.outputs.length).toBe(1);
    expect(result.outputs[0]?.filename).toBe('privacy-es.txt');
    expect(result.notes?.[0]).toContain('Translated "privacy.txt" to ES');
  });

  it('rejects identical source and target languages with ToolError', async () => {
    const file = new File(['text'], 'test.txt', { type: 'text/plain' });
    await expect(
      tool.run({
        files: [file],
        options: { sourceLang: 'en', targetLang: 'en' },
      }),
    ).rejects.toThrow();
  });
});
