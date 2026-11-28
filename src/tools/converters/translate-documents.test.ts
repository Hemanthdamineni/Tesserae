import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { setMlRuntimeLoader, type MlRuntime, type MlRuntimeEnv } from '@/lib/ml';
import tool from './translate-documents.tool';

interface RuntimeHarness {
  runtime: MlRuntime;
  calls: { task: string; model: string; options: Record<string, unknown> }[];
  fail: { value: boolean };
}

function fakeRuntime(): RuntimeHarness {
  const calls: RuntimeHarness['calls'] = [];
  const fail = { value: false };
  const env = {
    allowLocalModels: true,
    allowRemoteModels: true,
    useBrowserCache: true,
    useCustomCache: false,
    customCache: null,
    backends: { onnx: { wasm: {} } },
    remoteHost: 'https://example.invalid/',
    remotePathTemplate: '',
    fetch: (async () => new Response()) as unknown as MlRuntimeEnv['fetch'],
  };
  return {
    calls,
    fail,
    runtime: {
      env,
      async pipeline(task, model, options) {
        calls.push({ task, model, options: options ?? {} });
        if (fail.value) throw new Error('model download failed');
        return async (texts: string[]) =>
          texts.map((text) => ({ translation_text: `REAL:${text}` }));
      },
    },
  };
}

let harness: RuntimeHarness;
let fetchSpy: Mock;

function stubRuntime(): void {
  harness = fakeRuntime();
  setMlRuntimeLoader(() => Promise.resolve(harness.runtime));
  fetchSpy = vi.fn(
    async () => new Response(null, { status: 200, headers: { 'content-length': '30000000' } }),
  );
  vi.stubGlobal('fetch', fetchSpy);
}

afterEach(() => {
  vi.unstubAllGlobals();
  setMlRuntimeLoader(null);
});

describe('translate-documents.tool', () => {
  it('runs the real Opus-MT pipeline, never the mock translator', async () => {
    stubRuntime();
    const textContent =
      'Welcome to privacy-first document processing.\nAll operations are offline.';
    const file = new File([textContent], 'privacy.txt', { type: 'text/plain' });
    const messages: string[] = [];

    const result = await tool.run({
      files: [file],
      options: { sourceLang: 'en', targetLang: 'es' },
      onProgress: (_fraction, message) => messages.push(message ?? ''),
    });

    expect(harness.calls).toHaveLength(1);
    expect(harness.calls[0]?.model).toBe('Xenova/opus-mt-en-es');
    expect(harness.calls[0]?.task).toBe('translation');
    expect(harness.calls[0]?.options).toMatchObject({ device: 'wasm', dtype: 'q8' });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]?.filename).toBe('privacy-es.txt');
    const translated = await new Response(result.outputs[0]?.blob).text();
    expect(translated).toContain('REAL:Welcome to privacy-first document processing.');
    expect(translated).not.toContain('[ES]');
    expect(result.stats?.model).toBe('Xenova/opus-mt-en-es');
    expect(result.notes?.[0]).toContain('Xenova/opus-mt-en-es');
    expect(messages.some((message) => /First run downloads about/.test(message))).toBe(true);
  });

  it('warns with the approximate size when size probes report nothing', async () => {
    stubRuntime();
    fetchSpy.mockImplementation(async () => {
      throw new Error('HEAD blocked');
    });
    const messages: string[] = [];
    await tool.run({
      files: [new File(['Hello.'], 'note.txt', { type: 'text/plain' })],
      options: { sourceLang: 'en', targetLang: 'fr' },
      onProgress: (_fraction, message) => messages.push(message ?? ''),
    });
    expect(messages.some((message) => /First run downloads about 120 MB/.test(message))).toBe(true);
  });

  it('rejects a pair with no model before downloading anything', async () => {
    stubRuntime();
    const file = new File(['text'], 'test.txt', { type: 'text/plain' });
    await expect(
      tool.run({ files: [file], options: { sourceLang: 'en', targetLang: 'it' } }),
    ).rejects.toThrow(/no on-device translation model/i);
    expect(harness.calls).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('surfaces model failures without falling back to mock output', async () => {
    stubRuntime();
    harness.fail.value = true;
    const file = new File(['text'], 'test.txt', { type: 'text/plain' });
    await expect(
      tool.run({ files: [file], options: { sourceLang: 'en', targetLang: 'es' } }),
    ).rejects.toThrow(/Could not load the model/i);
  });

  it('rejects identical source and target languages with ToolError', async () => {
    stubRuntime();
    const file = new File(['text'], 'test.txt', { type: 'text/plain' });
    await expect(
      tool.run({ files: [file], options: { sourceLang: 'en', targetLang: 'en' } }),
    ).rejects.toThrow();
  });
});
