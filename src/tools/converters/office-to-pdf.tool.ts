import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { meta } from './office-to-pdf.meta';
import { convertOfficeToPdf, type OfficeToPdfOptions } from './office-to-pdf.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, options, signal, onProgress } = input;
  if (!files || files.length === 0) {
    throw new ToolError('No file provided.', 'Please choose an office file to convert.');
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was cancelled.', 'AbortError');
  }

  const outputs: OutputFile[] = [];
  const rows: [string, string, string][] = [];
  let totalPages = 0;

  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('The operation was cancelled.', 'AbortError');
    }

    const file = files[i];
    if (!file) continue;

    onProgress?.(i / files.length, `Converting ${file.name}`);

    try {
      const buffer = new Uint8Array(await file.arrayBuffer());
      const opts: OfficeToPdfOptions = {
        pageSize: (options.pageSize as 'a4' | 'letter' | 'legal') || 'a4',
        orientation: (options.orientation as 'portrait' | 'landscape') || 'portrait',
        pageNumbers: options.pageNumbers !== false,
      };

      const result = await convertOfficeToPdf(buffer, file.name, opts);
      totalPages += result.pages;

      const outName = file.name.replace(/\.[^.]+$/, '') + '.pdf';
      outputs.push({
        filename: outName,
        blob: new Blob([new Uint8Array(result.pdfBytes)], { type: 'application/pdf' }),
      });

      rows.push([file.name, outName, `${result.pages} page${result.pages > 1 ? 's' : ''}`]);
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
        headers: ['Input File', 'Exported PDF', 'Pages'],
        rows,
      }),
      render: 'table',
    },
    stats: {
      filesConverted: files.length,
      totalPages,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
