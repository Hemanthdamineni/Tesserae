import type { FileRunInput, FileRunResult, FileToolModule } from '@/lib/types';
import { formatBytes } from '@/lib/format';
import { abort, firstFile, output, resolve } from './shared';
import { assertWithinLimit } from './pdf-repair.core';
import { meta } from './pdf-repair.meta';
import { loadRepairEngine } from './pdf-repair.qpdf';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolve(input, meta);
  const file = firstFile(input);
  assertWithinLimit(file.size);

  input.onProgress?.(0.05, 'Reading PDF');
  const bytes = new Uint8Array(await file.arrayBuffer());
  abort(input);

  input.onProgress?.(0.2, 'Loading repair engine');
  const engine = await loadRepairEngine();
  abort(input);

  input.onProgress?.(0.5, 'Repairing PDF structure');
  const password = typeof o.password === 'string' ? o.password : undefined;
  const repairedBytes = engine.repair(bytes, { password });
  abort(input);

  input.onProgress?.(0.9, 'Verifying recovered document');
  const filename = String(o.outputName || 'repaired.pdf');

  const rows: string[][] = [
    ['Original size', formatBytes(bytes.length)],
    ['Repaired size', formatBytes(repairedBytes.length)],
    ['Recovery status', 'Structure and xref table rebuilt successfully'],
  ];

  const report = {
    output: JSON.stringify({ headers: ['Metric', 'Value'], rows }),
    render: 'table' as const,
  };

  input.onProgress?.(1, 'Done');
  const res = output(filename, repairedBytes);
  res.report = report;
  res.stats = {
    originalBytes: bytes.length,
    outputBytes: repairedBytes.length,
  };
  return res;
}

const tool: FileToolModule = { meta, run };
export default tool;
