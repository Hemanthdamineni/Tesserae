import type { FileRunInput, FileRunResult, FileToolModule } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { formatBytes } from '@/lib/format';
import { abort, firstFile, loadPdfBytes, output, resolve } from './shared';
import { meta } from './pdf-editor.meta';
import { applyEditorPlan, type EditAction, type EditorPlan } from './pdf-editor.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolve(input, meta);
  const file = firstFile(input);

  input.onProgress?.(0.05, 'Reading PDF');
  const bytes = new Uint8Array(await file.arrayBuffer());
  abort(input);

  const doc = await loadPdfBytes(bytes, { ignoreEncryption: false, updateMetadata: false });
  abort(input);

  let actions: EditAction[] = [];
  try {
    const rawPlan = typeof o.plan === 'string' ? JSON.parse(o.plan) : o.plan;
    if (Array.isArray(rawPlan)) {
      actions = rawPlan as EditAction[];
    } else if (
      rawPlan &&
      typeof rawPlan === 'object' &&
      Array.isArray((rawPlan as { actions?: unknown }).actions)
    ) {
      actions = (rawPlan as { actions: EditAction[] }).actions;
    }
  } catch {
    throw new ToolError('Invalid editor plan format — JSON must be an array of edit actions.');
  }

  const plan: EditorPlan = {
    actions,
    flatten: Boolean(o.flatten),
  };

  input.onProgress?.(0.3, 'Applying edits and annotations');
  await applyEditorPlan(doc, plan);
  abort(input);

  input.onProgress?.(0.85, 'Saving edited PDF');
  const outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });

  const filename = String(o.outputName || 'edited.pdf');
  const rows: string[][] = [
    ['Original size', formatBytes(bytes.length)],
    ['Output size', formatBytes(outBytes.length)],
    ['Actions applied', String(actions.length)],
    ['Flattened', plan.flatten ? 'Yes' : 'No'],
  ];

  const report = {
    output: JSON.stringify({ headers: ['Metric', 'Value'], rows }),
    render: 'table' as const,
  };

  input.onProgress?.(1, 'Done');
  const res = output(filename, outBytes);
  res.report = report;
  res.stats = {
    originalBytes: bytes.length,
    outputBytes: outBytes.length,
    pages: doc.getPageCount(),
    actionsApplied: actions.length,
  };
  return res;
}

const tool: FileToolModule = { meta, run };
export default tool;
