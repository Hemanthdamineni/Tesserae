import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { stem } from '../image/common';
import { runBatch } from '@/lib/image';
import {
  scrubImageMetadata,
  scrubOfficeBytes,
  scrubPdfBytes,
  type MetadataProperty,
} from './metadata-scrubber.core';
import { meta } from './metadata-scrubber.meta';

function detectFileType(name: string, type: string): 'pdf' | 'office' | 'image' | 'other' {
  const lowerName = name.toLowerCase();
  if (type === 'application/pdf' || lowerName.endsWith('.pdf')) return 'pdf';
  if (lowerName.endsWith('.docx') || lowerName.endsWith('.xlsx') || lowerName.endsWith('.pptx')) {
    return 'office';
  }
  if (
    type.startsWith('image/') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.webp')
  ) {
    return 'image';
  }
  return 'other';
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  if (!input.files || input.files.length === 0) {
    throw new ToolError('Choose at least one file to inspect and scrub.');
  }

  const mode = String(o.mode ?? 'scrub');
  const keepIcc = o.keepIcc !== false;

  const allFindings: MetadataProperty[] = [];
  const outputs: OutputFile[] = [];
  const notes: string[] = [];
  const warnings: string[] = [];

  let originalBytes = 0;
  let outputBytes = 0;

  await runBatch(input.files, input, 'Scrubbing', async (file) => {
    originalBytes += file.size;
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const kind = detectFileType(file.name, file.type);

    let cleanBytes: Uint8Array = bytes;
    let findings: MetadataProperty[] = [];

    try {
      if (kind === 'pdf') {
        const res = await scrubPdfBytes(bytes, file.name);
        cleanBytes = res.cleanBytes;
        findings = res.findings;
      } else if (kind === 'office') {
        const res = scrubOfficeBytes(bytes, file.name);
        cleanBytes = res.cleanBytes;
        findings = res.findings;
      } else if (kind === 'image') {
        const res = scrubImageMetadata(bytes, file.name, keepIcc);
        cleanBytes = res.cleanBytes;
        findings = res.findings;
      } else {
        warnings.push(`${file.name}: unsupported file type for deep metadata scrubbing.`);
      }

      allFindings.push(...findings);

      if (mode === 'scrub') {
        outputBytes += cleanBytes.length;
        const ext = file.name.split('.').pop() ?? 'bin';
        const filename = `${stem(file.name)}-clean.${ext}`;
        outputs.push({
          filename,
          blob: new Blob([cleanBytes.buffer as ArrayBuffer], {
            type: file.type || 'application/octet-stream',
          }),
        });
      }
    } catch (err) {
      warnings.push(
        `${file.name}: failed to process (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  });

  const reportRows = allFindings.length
    ? allFindings.map((f) => [f.file, f.category.toUpperCase(), f.field, f.value])
    : [['All files', '—', 'No identifying metadata found', 'Clean']];

  notes.push(
    `Audited ${input.files.length} file(s). Found ${allFindings.length} metadata property/segment(s).`,
  );
  if (mode === 'scrub') {
    notes.push(`Generated ${outputs.length} sanitized output file(s).`);
  }

  return {
    outputs,
    report: {
      output: JSON.stringify({
        headers: ['File', 'Type', 'Metadata Tag', 'Value / Details'],
        rows: reportRows,
      }),
      render: 'table',
    },
    notes,
    warnings: warnings.length ? warnings : undefined,
    stats: {
      files: input.files.length,
      originalBytes,
      outputBytes: mode === 'scrub' ? outputBytes : 0,
      tagsFound: allFindings.length,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
