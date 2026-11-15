import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { meta } from './translate-documents.meta';
import { translateDocument } from './translate-documents.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, options, signal, onProgress } = input;
  if (!files || files.length === 0) {
    throw new ToolError('No file provided.', 'Please choose a document to translate.');
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  const file = files[0];
  if (!file) {
    throw new ToolError('No file selected.');
  }

  const sourceLang = (options.sourceLang as string) || 'en';
  const targetLang = (options.targetLang as string) || 'es';

  if (sourceLang === targetLang) {
    throw new ToolError('Source and target languages must be different for translation.');
  }

  onProgress?.(0.2, `Reading ${file.name}`);
  const buffer = new Uint8Array(await file.arrayBuffer());

  onProgress?.(0.5, `Translating from ${sourceLang.toUpperCase()} to ${targetLang.toUpperCase()}`);
  const result = await translateDocument(buffer, file.name, sourceLang, targetLang);

  const outputs: OutputFile[] = [
    {
      filename: result.outFilename,
      blob: new Blob([result.translatedBytes as unknown as BlobPart], { type: result.mimeType }),
    },
  ];

  return {
    outputs,
    notes: [
      `Translated "${file.name}" to ${targetLang.toUpperCase()} (${result.words} words, ${result.sentences} sentences).`,
    ],
    stats: {
      sourceLang,
      targetLang,
      words: result.words,
      sentences: result.sentences,
      bytes: result.translatedBytes.byteLength,
    },
  };
}

export const tool: FileToolModule = {
  meta,
  run,
};

export default tool;
