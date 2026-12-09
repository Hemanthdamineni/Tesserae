import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { decodeImage, readPixels } from '@/lib/image';
import { meta } from './color-palette.meta';
import {
  MAX_EXTRACTED,
  SCHEMES,
  type PaletteColor,
  type Scheme,
  dominantColors,
  harmonies,
  paletteCss,
  paletteJson,
  parseColor,
  rgbToHsl,
} from './color-palette.core';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const text = (input.text ?? '').trim();
  let colors: PaletteColor[];

  if (!input.files.length && text) {
    const rgb = parseColor(text);
    if (!rgb) {
      throw new ToolError(
        `"${text}" is not a colour.`,
        'Use #rgb, #rrggbb or a CSS colour name such as teal.',
      );
    }
    const scheme = String(o.scheme);
    if (!(SCHEMES as readonly string[]).includes(scheme)) {
      throw new ToolError(`Unknown scheme "${scheme}".`, `Use one of: ${SCHEMES.join(', ')}.`);
    }
    colors = harmonies(rgbToHsl(rgb), scheme as Scheme);
  } else if (input.files.length) {
    const count = Number(o.count);
    if (!Number.isInteger(count) || count < 2 || count > MAX_EXTRACTED) {
      throw new ToolError(`Count must be a whole number from 2 to ${MAX_EXTRACTED}.`);
    }
    const file = input.files[0]!;
    if (file.type && !/^image\/(png|jpeg|webp)$/.test(file.type)) {
      throw new ToolError(`${file.name} is not a PNG, JPEG or WebP image.`, 'Convert it first.');
    }
    input.signal?.throwIfAborted?.();
    const bitmap = await decodeImage(file);
    try {
      input.onProgress?.(0.5, 'Sampling colours');
      colors = dominantColors(readPixels(bitmap), count);
    } finally {
      bitmap.close();
    }
    if (!colors.length) {
      throw new ToolError(
        'No opaque pixels found.',
        'Transparent images have no colours to sample.',
      );
    }
  } else {
    throw new ToolError('Type a colour, or upload an image.', 'Both produce a palette.');
  }

  input.onProgress?.(0.9, 'Writing files');
  const hexes = colors.map((c) => c.hex);
  const css = new Blob([paletteCss(hexes, String(o.cssPrefix).trim() || 'palette')], {
    type: 'text/css',
  });
  const json = new Blob([paletteJson(colors)], { type: 'application/json' });
  return {
    outputs: [
      { filename: 'palette.css', blob: css },
      { filename: 'palette.json', blob: json },
    ],
    report: { output: JSON.stringify(hexes), render: 'colors' },
    stats: { colours: colors.length, source: input.files.length ? 'image' : 'colour' },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
