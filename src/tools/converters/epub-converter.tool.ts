import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { meta } from './epub-converter.meta';
import { createEpub, epubToPdf, parseEpub } from './epub-converter.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, options, signal, onProgress } = input;
  if (!files || files.length === 0) {
    throw new ToolError('No file provided.', 'Please choose an EPUB or document file.');
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  const file = files[0];
  if (!file) {
    throw new ToolError('No file selected.', 'Please select a valid file.');
  }

  onProgress?.(0.1, `Reading ${file.name}`);
  const buffer = new Uint8Array(await file.arrayBuffer());

  const mode = (options.mode as string) || 'epub-to-pdf';
  const isEpub = file.name.toLowerCase().endsWith('.epub');

  const outputs: OutputFile[] = [];

  if (mode === 'text-to-epub' || (!isEpub && mode !== 'read')) {
    onProgress?.(0.4, 'Packaging EPUB archive');
    const text = new TextDecoder().decode(buffer);
    const title = file.name.replace(/\.[^.]+$/, '');
    const epubBytes = createEpub({
      title,
      author: 'Author',
      chapters: [
        {
          title,
          content: text,
        },
      ],
    });

    const outName = `${title}.epub`;
    outputs.push({
      filename: outName,
      blob: new Blob([epubBytes as unknown as BlobPart], { type: 'application/epub+zip' }),
    });

    return {
      outputs,
      notes: [`Created EPUB ebook "${title}" with 1 chapter (${epubBytes.byteLength} bytes).`],
      stats: {
        chapters: 1,
        bytes: epubBytes.byteLength,
      },
    };
  }

  if (mode === 'read') {
    onProgress?.(0.5, 'Parsing EPUB chapters');
    const parsed = parseEpub(buffer);
    const chapterList = parsed.chapters
      .map((ch, i) => `${i + 1}. ${ch.title} (~${ch.text.split(/\s+/).length} words)`)
      .join('\n');
    const summaryText = `Title: ${parsed.metadata.title}\nAuthor: ${parsed.metadata.author}\nLanguage: ${parsed.metadata.language}\nChapters: ${parsed.chapters.length}\nTotal Words: ~${parsed.totalWords}\n\nOutline:\n${chapterList}`;

    outputs.push({
      filename: `${file.name.replace(/\.[^.]+$/, '')}-outline.txt`,
      blob: new Blob([summaryText], { type: 'text/plain' }),
    });

    return {
      outputs,
      report: {
        output: summaryText,
        render: 'text',
      },
      notes: [
        `Parsed EPUB: "${parsed.metadata.title}" by ${parsed.metadata.author} (${parsed.chapters.length} chapters, ~${parsed.totalWords} words).`,
      ],
      stats: {
        chapters: parsed.chapters.length,
        words: parsed.totalWords,
      },
    };
  }

  // Default: epub-to-pdf
  onProgress?.(0.5, 'Converting EPUB to PDF');
  const pageSize = (options.pageSize as 'a4' | 'letter') || 'a4';
  const pdfBytes = await epubToPdf(buffer, { pageSize });

  const outName = `${file.name.replace(/\.[^.]+$/, '')}.pdf`;
  outputs.push({
    filename: outName,
    blob: new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' }),
  });

  return {
    outputs,
    notes: [`Converted "${file.name}" to PDF (${pdfBytes.byteLength} bytes).`],
    stats: {
      bytes: pdfBytes.byteLength,
    },
  };
}

export const tool: FileToolModule = {
  meta,
  run,
};

export default tool;
