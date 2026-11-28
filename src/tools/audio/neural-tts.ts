/**
 * Neural text-to-speech (Kokoro-82M, ONNX) — offline, downloadable audio.
 *
 * The browser's Web Speech API can speak through the speakers but cannot
 * write a file, so it cannot produce an MP3 or WAV. This module wraps a small
 * neural model that runs in the browser through transformers.js, which does
 * produce samples we can encode.
 *
 * The model (Apache-2.0) is fetched from the Hugging Face CDN on first use and
 * cached by the browser; after that it can synthesise with the network
 * switched off. Only model weights cross the network — the text never leaves
 * the tab.
 *
 * Every dependence on the model is behind `NeuralTtsBackend`, so the
 * orchestration (chunking, stitching, encoding) is tested with a fake engine.
 */
import type { GenerateOptions } from 'kokoro-js';
import { assertAllowedModel, type ModelLicenseEntry } from '@/lib/ml/licenses';
import { ToolError } from '@/lib/types';
import { wavBlob } from '@/lib/audio';
import { splitSpeechChunks, type SpeechChunk } from './read-aloud';
import { toMp3 } from './encode';

/** The approved Kokoro ONNX repository (Apache-2.0, verified 2026-11-20). */
export const KOKORO_MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

/** Allow-list entry used when loading the model. */
export const KOKORO_LICENSE: ModelLicenseEntry = {
  id: KOKORO_MODEL_ID,
  license: 'apache-2.0',
  url: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX',
  note: 'Kokoro-82M text-to-speech (ONNX) — downloadable audio in text-to-speech.',
};

/** A curated voice list, mirroring the model card's language/gender labels. */
export interface KokoroVoice {
  id: string;
  name: string;
  language: string;
  gender: 'Female' | 'Male';
}

export const KOKORO_VOICES: readonly KokoroVoice[] = [
  { id: 'af_heart', name: 'Heart', language: 'English (US)', gender: 'Female' },
  { id: 'af_bella', name: 'Bella', language: 'English (US)', gender: 'Female' },
  { id: 'af_nicole', name: 'Nicole', language: 'English (US)', gender: 'Female' },
  { id: 'af_sarah', name: 'Sarah', language: 'English (US)', gender: 'Female' },
  { id: 'af_sky', name: 'Sky', language: 'English (US)', gender: 'Female' },
  { id: 'am_adam', name: 'Adam', language: 'English (US)', gender: 'Male' },
  { id: 'am_michael', name: 'Michael', language: 'English (US)', gender: 'Male' },
  { id: 'am_onyx', name: 'Onyx', language: 'English (US)', gender: 'Male' },
  { id: 'bf_emma', name: 'Emma', language: 'English (GB)', gender: 'Female' },
  { id: 'bf_isabella', name: 'Isabella', language: 'English (GB)', gender: 'Female' },
  { id: 'bm_george', name: 'George', language: 'English (GB)', gender: 'Male' },
  { id: 'bm_lewis', name: 'Lewis', language: 'English (GB)', gender: 'Male' },
];

/** A mono buffer of samples in -1..1 at `sampleRate` Hz. */
export interface NeuralAudio {
  samples: Float32Array;
  sampleRate: number;
}

/** Progress for model download and synthesis, as a 0..1 fraction. */
export type NeuralTtsProgress = (fraction: number, message?: string) => void;

/** One engine that can turn text into samples. */
export interface NeuralTtsBackend {
  generate(
    text: string,
    options: { voice: string; speed: number; signal?: AbortSignal },
  ): Promise<NeuralAudio>;
}

export interface NeuralTtsLoadOptions {
  onProgress?: NeuralTtsProgress;
  signal?: AbortSignal;
}

/** Loads (or reuses) the engine. Replaced by tests via `setNeuralTtsLoader`. */
export type NeuralTtsLoader = (options: NeuralTtsLoadOptions) => Promise<NeuralTtsBackend>;

/** The silence inserted between chunks, in seconds. */
const CHUNK_GAP_SECONDS = 0.12;

/** How much text one chunk carries before synthesis is split again. */
const SYNTHESIS_CHUNK_LENGTH = 900;

let cachedBackend: Promise<NeuralTtsBackend> | undefined;

/** The real loader: dynamic import so the model code is a lazy chunk. */
async function defaultLoader(options: NeuralTtsLoadOptions): Promise<NeuralTtsBackend> {
  assertAllowedModel(KOKORO_MODEL_ID, [KOKORO_LICENSE]);
  let KokoroTTS: typeof import('kokoro-js').KokoroTTS;
  try {
    ({ KokoroTTS } = await import('kokoro-js'));
  } catch {
    throw new ToolError(
      'The offline voice engine could not be loaded.',
      'Check your connection for the first download, then try again.',
    );
  }
  options.signal?.throwIfAborted();
  const model = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, {
    dtype: 'q8',
    device: null,
    progress_callback: (event) => {
      if (event.status === 'progress' && typeof event.progress === 'number') {
        options.onProgress?.(
          event.progress / 100,
          `Downloading the voice model… ${Math.round(event.progress)}%`,
        );
      } else if (event.status === 'ready') {
        options.onProgress?.(1, 'Voice model ready.');
      }
    },
  });
  return {
    async generate(text, { voice, speed, signal }) {
      signal?.throwIfAborted();
      const audio = await model.generate(text, {
        voice: voice as GenerateOptions['voice'],
        speed,
      });
      signal?.throwIfAborted();
      return { samples: new Float32Array(audio.audio), sampleRate: audio.sampling_rate };
    },
  };
}

let loader: NeuralTtsLoader = defaultLoader;

/**
 * Replace the engine loader (tests inject a fake backend; pass `null` to
 * restore the real Kokoro loader).
 */
export function setNeuralTtsLoader(next: NeuralTtsLoader | null): void {
  loader = next ?? defaultLoader;
  cachedBackend = undefined;
}

/** Load the engine, reusing the in-flight/last successful load. */
export function loadNeuralTts(options: NeuralTtsLoadOptions = {}): Promise<NeuralTtsBackend> {
  cachedBackend ??= loader(options).catch((error: unknown) => {
    cachedBackend = undefined;
    throw error;
  });
  return cachedBackend;
}

/** A synthesised chunk and where it sits in the output timeline. */
export interface SynthesizedChunk extends SpeechChunk {
  startSample: number;
  endSample: number;
}

export interface SynthesisResult {
  audio: NeuralAudio;
  chunks: SynthesizedChunk[];
}

/**
 * Synthesise a whole document: split it into sentence-aligned chunks, render
 * each one, and stitch them with a short silence. Returns the audio plus the
 * chunk timeline used for highlighting.
 */
export async function synthesizeLongText(
  text: string,
  options: {
    voice: string;
    speed: number;
    backend: NeuralTtsBackend;
    signal?: AbortSignal;
    onProgress?: NeuralTtsProgress;
  },
): Promise<SynthesisResult> {
  if (!text.trim()) throw new ToolError('Enter some text to speak first.');
  const chunks = splitSpeechChunks(text, SYNTHESIS_CHUNK_LENGTH);
  if (!chunks.length) throw new ToolError('Enter some text to speak first.');

  const parts: Float32Array[] = [];
  const timeline: SynthesizedChunk[] = [];
  let sampleRate = 24_000;
  let total = 0;
  let done = 0;

  for (const chunk of chunks) {
    options.signal?.throwIfAborted();
    const audio = await options.backend.generate(chunk.text, {
      voice: options.voice,
      speed: options.speed,
      signal: options.signal,
    });
    options.signal?.throwIfAborted();
    sampleRate = audio.sampleRate;
    if (done > 0) {
      const gap = new Float32Array(Math.round(CHUNK_GAP_SECONDS * sampleRate));
      parts.push(gap);
      total += gap.length;
    }
    const startSample = total;
    parts.push(audio.samples);
    total += audio.samples.length;
    timeline.push({ ...chunk, startSample, endSample: total });
    done += chunk.text.length;
    options.onProgress?.(done / Math.max(1, text.trim().length), 'Synthesising…');
  }

  const samples = new Float32Array(total);
  let offset = 0;
  for (const part of parts) {
    samples.set(part, offset);
    offset += part.length;
  }
  options.onProgress?.(1, 'Audio ready.');
  return { audio: { samples, sampleRate }, chunks: timeline };
}

/** Encode synthesised speech as a WAV blob. */
export function encodeSpeechWav(audio: NeuralAudio): Blob {
  return wavBlob([audio.samples], audio.sampleRate);
}

/** Encode synthesised speech as an MP3 blob (lamejs, 128 kbps by default). */
export async function encodeSpeechMp3(
  audio: NeuralAudio,
  bitrate = 128,
  onProgress?: NeuralTtsProgress,
): Promise<Blob> {
  const { blob } = await toMp3([audio.samples], audio.sampleRate, bitrate, (fraction, message) =>
    onProgress?.(fraction, message),
  );
  return blob;
}

/**
 * The chunk that contains a playback time, for sentence highlighting.
 * Returns -1 when the time is in a gap or outside the audio.
 */
export function chunkAtTime(
  chunks: readonly SynthesizedChunk[],
  sampleRate: number,
  seconds: number,
): number {
  const sample = seconds * sampleRate;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (sample >= chunk.startSample && sample < chunk.endSample) return i;
  }
  return -1;
}
