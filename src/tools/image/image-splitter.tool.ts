import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { checkFiles, extension, outputMime, stem } from './common';
import {
  assertCanvasBudget,
  context2d,
  createCanvas,
  decodeOriented,
  encodeCanvas,
  flattenForJpeg,
  runBatch,
  throwIfAborted,
} from './image-batch';
import { meta } from './image-splitter.meta';

/** One cell of the output grid, in source-image pixels. */
export interface Tile {
  /** Zero-based row index. */
  row: number;
  /** Zero-based column index. */
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_GRID = 1;
export const MAX_GRID = 10;

/** Validate a rows/cols setting as a whole number inside the supported range. */
export function parseGridDimension(value: unknown, label: string): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < MIN_GRID || n > MAX_GRID) {
    throw new ToolError(
      `${label} must be a whole number from ${MIN_GRID} to ${MAX_GRID}.`,
      'Use 3 rows and 3 columns for a classic Instagram grid.',
    );
  }
  return n;
}

/**
 * Cut a width × height rectangle into `rows` × `cols` tiles.
 *
 * Boundaries are rounded so remainder pixels are distributed across the grid
 * rather than dumped on one tile, and every pixel of the source appears in
 * exactly one tile.
 */
export function gridTiles(srcW: number, srcH: number, rows: number, cols: number): Tile[] {
  if (!Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW < 1 || srcH < 1) {
    throw new ToolError('The image has no usable dimensions.');
  }
  const r = parseGridDimension(rows, 'Rows');
  const c = parseGridDimension(cols, 'Columns');
  const edges = (n: number, total: number): number[] =>
    Array.from({ length: n + 1 }, (_, i) => Math.round((i * total) / n));
  const xs = edges(c, srcW);
  const ys = edges(r, srcH);
  const tiles: Tile[] = [];
  for (let row = 0; row < r; row++) {
    for (let col = 0; col < c; col++) {
      const x = xs[col]!;
      const y = ys[row]!;
      const w = xs[col + 1]! - x;
      const h = ys[row + 1]! - y;
      if (w < 1 || h < 1) {
        throw new ToolError(
          'The image is too small for that grid.',
          'Use fewer rows or columns, or start from a larger image.',
        );
      }
      tiles.push({ row, col, x, y, w, h });
    }
  }
  return tiles;
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  checkFiles(input.files, true);

  const rows = parseGridDimension(o.rows, 'Rows');
  const cols = parseGridDimension(o.cols, 'Columns');
  let originalBytes = 0;
  let outputBytes = 0;

  const batches = await runBatch(input.files, input, 'Splitting', async (file) => {
    originalBytes += file.size;
    const bitmap = await decodeOriented(file);
    try {
      assertCanvasBudget(bitmap.width, bitmap.height, 'source image');
      const tiles = gridTiles(bitmap.width, bitmap.height, rows, cols);
      const mime = outputMime(o.format, file.type);
      const base = stem(file.name);
      const ext = extension(mime);
      const tilesOut: { filename: string; blob: Blob }[] = [];
      for (const tile of tiles) {
        throwIfAborted(input.signal);
        const canvas = createCanvas(tile.w, tile.h, 'tile');
        const ctx = context2d(canvas);
        flattenForJpeg(ctx, mime, tile.w, tile.h);
        ctx.drawImage(bitmap, tile.x, tile.y, tile.w, tile.h, 0, 0, tile.w, tile.h);
        const blob = await encodeCanvas(canvas, mime);
        outputBytes += blob.size;
        tilesOut.push({ filename: `${base}-r${tile.row + 1}c${tile.col + 1}.${ext}`, blob });
      }
      return tilesOut;
    } finally {
      bitmap.close();
    }
  });

  const outputs = batches.flat();
  return {
    outputs,
    stats: {
      sources: input.files.length,
      tiles: outputs.length,
      originalBytes,
      outputBytes,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
