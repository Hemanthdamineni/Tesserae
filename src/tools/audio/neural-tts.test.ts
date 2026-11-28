import { describe, it, expect, afterEach, vi } from 'vitest';
import { ToolError } from '@/lib/types';
import {
  chunkAtTime,
  encodeSpeechMp3,
  encodeSpeechWav,
  KOKORO_LICENSE,
  KOKORO_MODEL_ID,
  loadNeuralTts,
  setNeuralTtsLoader,
  synthesizeLongText,
  type NeuralTtsBackend,
} from './neural-tts';

/** A fake engine that renders each chunk as a constant tone. */
function fakeBackend(rate = 24_000, samplesPerChar = 4): NeuralTtsBackend {
  return {
    async generate(text, { speed }) {
      const length = Math.max(1, Math.round(text.length * samplesPerChar * speed));
      return { samples: new Float32Array(length).fill(0.25), sampleRate: rate };
    },
  };
}

afterEach(() => setNeuralTtsLoader(null));

describe('Kokoro allow-list entry', () => {
  it('is an Apache-2.0 model repository', () => {
    expect(KOKORO_MODEL_ID).toBe('onnx-community/Kokoro-82M-v1.0-ONNX');
    expect(KOKORO_LICENSE.license).toBe('apache-2.0');
  });
});

describe('loadNeuralTts', () => {
  it('caches the loaded engine and clears the cache when the loader changes', async () => {
    const load = vi.fn(async () => fakeBackend());
    setNeuralTtsLoader(load);
    const first = await loadNeuralTts();
    const second = await loadNeuralTts();
    expect(first).toBe(second);
    expect(load).toHaveBeenCalledTimes(1);
    setNeuralTtsLoader(async () => fakeBackend());
    await loadNeuralTts();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not cache a failed load', async () => {
    const load = vi
      .fn<() => Promise<NeuralTtsBackend>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(fakeBackend());
    setNeuralTtsLoader(load);
    await expect(loadNeuralTts()).rejects.toThrow('offline');
    await expect(loadNeuralTts()).resolves.toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('synthesizeLongText', () => {
  it('stitches chunks with silence and builds a highlight timeline', async () => {
    const text = 'First sentence about a topic. '.repeat(60) + 'Last one!';
    const result = await synthesizeLongText(text, {
      voice: 'af_heart',
      speed: 1,
      backend: fakeBackend(),
      onProgress: vi.fn(),
    });
    expect(result.chunks.length).toBeGreaterThan(1);
    expect(result.audio.sampleRate).toBe(24_000);
    // Total samples = chunk samples + one gap between neighbours.
    const chunkSamples = result.chunks.reduce((sum, c) => sum + (c.endSample - c.startSample), 0);
    const gaps = (result.chunks.length - 1) * Math.round(0.12 * 24_000);
    expect(result.audio.samples.length).toBe(chunkSamples + gaps);
    expect(result.chunks[0]!.startSample).toBe(0);
    expect(result.chunks.at(-1)!.endSample).toBe(result.audio.samples.length);
    // Timeline is contiguous apart from the gaps.
    for (let i = 1; i < result.chunks.length; i++) {
      expect(result.chunks[i]!.startSample).toBeGreaterThan(result.chunks[i - 1]!.endSample);
    }
  });

  it('reports progress ending at 1', async () => {
    const progress = vi.fn();
    await synthesizeLongText('One sentence here.', {
      voice: 'af_heart',
      speed: 1,
      backend: fakeBackend(),
      onProgress: progress,
    });
    expect(progress).toHaveBeenLastCalledWith(1, 'Audio ready.');
  });

  it('honours the abort signal between chunks', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      synthesizeLongText('First. Second.', {
        voice: 'af_heart',
        speed: 1,
        backend: fakeBackend(),
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });

  it('rejects blank text', async () => {
    await expect(
      synthesizeLongText('   ', { voice: 'af_heart', speed: 1, backend: fakeBackend() }),
    ).rejects.toThrow(ToolError);
  });
});

describe('encodeSpeechWav', () => {
  it('writes a RIFF/WAVE file with 16-bit mono PCM', async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const blob = encodeSpeechWav({ samples, sampleRate: 24_000 });
    expect(blob.type).toBe('audio/wav');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(bytes.subarray(8, 12))).toBe('WAVE');
    expect(view.getUint32(24, true)).toBe(24_000); // sample rate
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint16(34, true)).toBe(16); // bit depth
    expect(bytes.length).toBe(44 + samples.length * 2);
  });
});

describe('encodeSpeechMp3', () => {
  it('encodes a short clip to an MP3 blob', async () => {
    const samples = new Float32Array(24_000).map(
      (_, i) => Math.sin((i / 24_000) * 2 * Math.PI * 440) * 0.2,
    );
    const blob = await encodeSpeechMp3({ samples, sampleRate: 24_000 });
    expect(blob.type).toBe('audio/mpeg');
    expect(blob.size).toBeGreaterThan(0);
  });
});

describe('chunkAtTime', () => {
  const chunks = [
    { text: 'a', start: 0, end: 1, startSample: 0, endSample: 24_000 },
    { text: 'b', start: 1, end: 2, startSample: 26_880, endSample: 50_880 },
  ];

  it('maps playback time to the active chunk', () => {
    expect(chunkAtTime(chunks, 24_000, 0)).toBe(0);
    expect(chunkAtTime(chunks, 24_000, 0.5)).toBe(0);
    expect(chunkAtTime(chunks, 24_000, 1.2)).toBe(1);
  });

  it('returns -1 in a gap or past the end', () => {
    expect(chunkAtTime(chunks, 24_000, 1.0)).toBe(-1); // inside the 0.12s gap
    expect(chunkAtTime(chunks, 24_000, 5)).toBe(-1);
  });
});
