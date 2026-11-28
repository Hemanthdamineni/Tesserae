import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { formatBytes } from '@/lib/format';
import {
  estimateDownloadSize,
  isAbortError,
  loadModel,
  modelFileUrl,
  type LoadProgress,
  type LoadedModel,
} from '@/lib/ml';
import { meta } from './translate-documents.meta';
import {
  createPipelineTranslator,
  resetTranslator,
  resolveOpusModel,
  setTranslator,
  translateDocument,
  type TranslationPipeline,
} from './translate-documents.core';

/** The transformers.js task that produces a text-to-text translation pipeline. */
const MODEL_TASK = 'translation';

/** Files a quantised (q8) Marian conversion downloads, for the pre-flight size. */
const OPUS_MODEL_FILES: readonly string[] = [
  'config.json',
  'generation_config.json',
  'special_tokens_map.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'vocab.json',
  'source.spm',
  'target.spm',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

/** Announce the download before fetching anything larger than this. */
const DOWNLOAD_NOTICE_BYTES = 20 * 1024 * 1024;

/** Rough q8 size of one Opus-MT pair, used when HEAD probes report no sizes. */
const OPUS_APPROX_BYTES = 120 * 1024 * 1024;

/** Turn an unexpected model failure into a friendly, user-facing error. */
function translationError(error: unknown): unknown {
  if (error instanceof ToolError || isAbortError(error)) return error;
  const detail = error instanceof Error ? error.message : String(error);
  const trimmed = detail.length > 160 ? `${detail.slice(0, 157)}…` : detail;
  return new ToolError(
    'The document could not be translated.',
    trimmed
      ? `The translation model failed to run: ${trimmed}`
      : 'The translation model failed to run. Try a recent Chrome, Edge, Firefox or Safari.',
  );
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const { files, signal, onProgress } = input;
  const file = files[0];
  if (!file) {
    throw new ToolError('Choose a document to translate.', 'PDF, DOCX, Markdown, HTML or TXT.');
  }

  const sourceLang = String(o.sourceLang ?? 'en');
  const targetLang = String(o.targetLang ?? 'es');
  if (sourceLang === targetLang) {
    throw new ToolError('Source and target languages must be different for translation.');
  }

  // Throws a clear ToolError for pairs with no published Opus-MT model, before
  // any weights are downloaded.
  const modelId = resolveOpusModel(sourceLang, targetLang);
  signal?.throwIfAborted?.();

  const warnings: string[] = [];
  const notes: string[] = [];
  let loaded: LoadedModel<TranslationPipeline> | undefined;
  let estimateBytes = 0;

  try {
    onProgress?.(0.02, `Reading ${file.name}`);
    const buffer = new Uint8Array(await file.arrayBuffer());
    signal?.throwIfAborted?.();

    onProgress?.(0.04, 'Checking the translation model…');
    try {
      const estimate = await estimateDownloadSize(
        OPUS_MODEL_FILES.map((name) => modelFileUrl(modelId, name)),
        { signal },
      );
      const uncached = estimate.files.filter((entry) => !entry.cached);
      estimateBytes = uncached.reduce((sum, entry) => sum + (entry.size ?? 0), 0);
      // If every probe came back without a Content-Length (blocked HEAD, missing
      // file), fall back to the known approximate size so the warning still shows.
      if (uncached.length > 0 && uncached.every((entry) => entry.size == null)) {
        estimateBytes = OPUS_APPROX_BYTES;
      }
    } catch (error) {
      if (isAbortError(error)) throw error;
      // A failed HEAD probe must not block the translation; warn with the
      // approximate size instead and let live progress take over.
      estimateBytes = OPUS_APPROX_BYTES;
    }

    if (estimateBytes > DOWNLOAD_NOTICE_BYTES) {
      onProgress?.(
        0.06,
        `First run downloads about ${formatBytes(estimateBytes)} of Opus-MT weights; they are cached for offline use.`,
      );
    }

    onProgress?.(0.1, 'Loading the translation model…');
    loaded = await loadModel<TranslationPipeline>({
      task: MODEL_TASK,
      model: modelId,
      // WASM/q8 keeps the pre-flight file list (and so the size warning) exact.
      backend: 'wasm',
      dtype: 'q8',
      signal,
      onProgress: (progress: LoadProgress) => {
        for (const warning of progress.warnings) {
          if (!warnings.includes(warning)) warnings.push(warning);
        }
        const fraction = Math.min(1, Math.max(0, progress.fraction ?? 0));
        if (progress.phase === 'downloading') {
          onProgress?.(
            0.1 + 0.55 * fraction,
            progress.total > 0
              ? `Downloading the translation model (first run only): ${formatBytes(progress.loaded)} of ${formatBytes(progress.total)}`
              : `Downloading the translation model (first run only): ${formatBytes(progress.loaded)}`,
          );
        } else {
          onProgress?.(0.1 + 0.55 * fraction, progress.message);
        }
      },
    });

    // Production wiring: every translation below runs on the real Opus-MT
    // pipeline, never on `defaultMockTranslator`.
    setTranslator(createPipelineTranslator(loaded.pipeline));

    onProgress?.(
      0.7,
      `Translating from ${sourceLang.toUpperCase()} to ${targetLang.toUpperCase()}…`,
    );
    const result = await translateDocument(buffer, file.name, sourceLang, targetLang);
    signal?.throwIfAborted?.();

    const outputs: OutputFile[] = [
      {
        filename: result.outFilename,
        blob: new Blob([result.translatedBytes as unknown as BlobPart], { type: result.mimeType }),
      },
    ];

    notes.push(
      `Translated "${file.name}" to ${targetLang.toUpperCase()} (${result.words} words, ${result.sentences} sentences) with ${modelId}.`,
    );
    notes.push(
      loaded.fromCache
        ? 'The Opus-MT model was reused from your browser’s cache — no download this time.'
        : estimateBytes > 0
          ? `Downloaded about ${formatBytes(estimateBytes)} of Opus-MT weights and cached them for offline use.`
          : 'Downloaded the Opus-MT weights and cached them for offline use.',
    );
    notes.push(
      'Translation by Helsinki-NLP Opus-MT (Apache-2.0; en→de CC BY 4.0), Language Technology Research Group, University of Helsinki.',
    );
    if (result.mimeType === 'application/pdf') {
      notes.push(
        'PDF output is best-effort: the text layer is extracted and re-typeset as a clean PDF, so the original layout is not preserved.',
      );
    } else if (result.mimeType.includes('wordprocessingml')) {
      notes.push(
        'DOCX output keeps the document structure; each text run is translated in place, so formatting is preserved best-effort.',
      );
    }

    onProgress?.(1, 'Done');
    return {
      outputs,
      notes,
      warnings: warnings.length ? warnings : undefined,
      stats: {
        model: modelId,
        sourceLang,
        targetLang,
        words: result.words,
        sentences: result.sentences,
        bytes: result.translatedBytes.byteLength,
      },
    };
  } catch (error) {
    throw translationError(error);
  } finally {
    await loaded?.dispose();
    // Drop the disposed pipeline so it cannot be reused by a later run.
    resetTranslator();
  }
}

export const tool: FileToolModule = {
  meta,
  run,
};

export default tool;
