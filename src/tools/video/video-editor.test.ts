import { describe, it, expect } from 'vitest';
import tool from './video-editor.tool';

describe('video-editor tool module', () => {
  it('runs editor pipeline and returns OutputFile', async () => {
    const file = new File([new Uint8Array(1000)], 'clip.mp4', { type: 'video/mp4' });
    const progress: number[] = [];

    const result = await tool.run({
      files: [file],
      options: { operation: 'reframe', aspectRatio: '9:16' },
      onProgress: (p) => progress.push(p),
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]?.filename).toBe('clip-edited.mp4');
    expect(result.outputs[0]?.blob.type).toBe('video/mp4');
    expect(result.stats?.rotation).toBe(0);
    expect(progress.at(-1)).toBe(1.0);
  });

  it('rejects empty file array', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/No video file provided/i);
  });

  it('honors AbortSignal cancellation', async () => {
    const controller = new AbortController();
    controller.abort();
    const file = new File([new Uint8Array(500)], 'input.mp4', { type: 'video/mp4' });

    await expect(
      tool.run({ files: [file], options: {}, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
