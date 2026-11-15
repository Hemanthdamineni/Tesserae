import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { meta } from './pdf-to-office.meta';
import { convertPdfToOffice, type PdfToOfficeOptions } from './pdf-to-office.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, options, signal, onProgress } = input;
  if (!files || files.length === 0) {
    throw new ToolError('No PDF file provided.', 'Please choose a PDF document to convert.');
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  const outputs: OutputFile[] = [];
  const rows: [string, string, string, string][] = [];
  let totalParagraphs = 0;
  let totalTables = 0;

  const targetFormat = (options.targetFormat as PdfToOfficeOptions['targetFormat']) || 'docx';
  const tableDetection = options.tableDetection !== false;
  const pageBreaks = options.pageBreaks !== false;

  const opts: PdfToOfficeOptions = {
    targetFormat,
    tableDetection,
    pageBreaks,
  };

  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('The operation was cancelled.', 'AbortError');
    }

    const file = files[i];
    if (!file) continue;

    onProgress?.(i / files.length, `Converting ${file.name}`);

    try {
      const buffer = new Uint8Array(await file.arrayBuffer());
      const result = await convertPdfToOffice(buffer, file.name, opts);

      outputs.push({
        filename: result.filename,
        blob: new Blob([new Uint8Array(result.bytes)], { type: result.mimeType }),
      });

      totalParagraphs += result.paragraphsCount;
      totalTables += result.tablesCount;

      rows.push([
        file.name,
        result.filename,
        `${result.pageCount} page${result.pageCount > 1 ? 's' : ''}`,
        `${result.paragraphsCount} paragraphs, ${result.tablesCount} tables`,
      ]);
    } catch (err) {
      if (signal?.aborted) throw new DOMException('The operation was cancelled.', 'AbortError');
      const msg = err instanceof Error ? err.message : String(err);
      throw new ToolError(`Failed to convert "${file.name}": ${msg}`);
    }
  }

  onProgress?.(1, 'Complete');

  return {
    outputs,
    report: {
      output: JSON.stringify({
        headers: ['Input PDF', 'Output Document', 'Pages', 'Structure Elements'],
        rows,
      }),
      render: 'table',
    },
    stats: {
      filesConverted: files.length,
      paragraphsExtracted: totalParagraphs,
      tablesExtracted: totalTables,
    },
  };
}

export const tool: FileToolModule = {
  meta,
  run,
};

export default tool;
