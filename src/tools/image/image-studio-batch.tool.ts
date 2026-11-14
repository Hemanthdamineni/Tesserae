import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { checkFiles, stem } from './common';
import {
  assertCanvasBudget,
  context2d,
  createCanvas,
  decodeOriented,
  encodeCanvas,
  flattenForJpeg,
  runBatch,
} from './image-batch';
import {
  applyRenamePattern,
  calculateDimensions,
  resolveOutputFormat,
  searchTargetQuality,
  type ImageDimensionOptions,
} from './image-studio-batch.core';
import { decodeHeic, detectContainer } from './heic-codec';
import { meta } from './image-studio-batch.meta';

interface DecodedSource {
  width: number;
  height: number;
  draw: (ctx: OffscreenCanvasRenderingContext2D, targetW: number, targetH: number) => void;
  close?: () => void;
}

async function decodeSourceImage(file: File): Promise<DecodedSource> {
  const isHeic =
    /\.hei[cf]$/i.test(file.name) ||
    file.type === 'image/heic' ||
    file.type === 'image/heif';

  if (isHeic) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const container = detectContainer(bytes);
    if (container !== 'heic' && container !== 'heif') {
      throw new ToolError(`${file.name} is not a valid HEIC/HEIF file.`);
    }
    const decoded = await decodeHeic(bytes);
    return {
      width: decoded.width,
      height: decoded.height,
      draw: (ctx, targetW, targetH) => {
        // Create an intermediate offscreen canvas to put pixels and draw scaled
        const tempCanvas = createCanvas(decoded.width, decoded.height);
        const tempCtx = context2d(tempCanvas);
        const imgData = tempCtx.createImageData(decoded.width, decoded.height);
        imgData.data.set(decoded.data);
        tempCtx.putImageData(imgData, 0, 0);
        ctx.drawImage(tempCanvas, 0, 0, targetW, targetH);
      },
    };
  }

  const bitmap = await decodeOriented(file);
  return {
    width: bitmap.width,
    height: bitmap.height,
    draw: (ctx, targetW, targetH) => {
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    },
    close: () => bitmap.close(),
  };
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  checkFiles(input.files, true);

  const format = String(o.format ?? 'auto');
  const resizeMode = (o.resizeMode as ImageDimensionOptions['mode']) ?? 'none';
  const maxWidth = Number(o.maxWidth) || 0;
  const maxHeight = Number(o.maxHeight) || 0;
  const percentage = Number(o.percentage) || 100;
  const compressionMode = String(o.compressionMode ?? 'quality');
  const targetSizeKb = Number(o.targetSizeKb) || 0;
  const quality = Math.min(100, Math.max(5, Number(o.quality) || 80)) / 100;
  const renamePattern = String(o.renamePattern ?? '{name}-optimized.{ext}');
  const stripMetadata = o.stripMetadata !== false;

  const warnings: string[] = [];
  let originalBytes = 0;
  let outputBytes = 0;

  const outputs = await runBatch(input.files, input, 'Processing', async (file, index) => {
    originalBytes += file.size;
    const source = await decodeSourceImage(file);

    try {
      assertCanvasBudget(source.width, source.height, 'source image');

      const { mime, ext } = resolveOutputFormat(format, file.type);
      const targetDims = calculateDimensions(source.width, source.height, {
        mode: resizeMode,
        maxWidth,
        maxHeight,
        percentage,
      });

      let blob: Blob;

      if (compressionMode === 'targetSize' && targetSizeKb > 0) {
        const targetBytes = targetSizeKb * 1024;
        const searchResult = await searchTargetQuality(
          async (q, scale) => {
            const w = Math.max(1, Math.round(targetDims.width * scale));
            const h = Math.max(1, Math.round(targetDims.height * scale));
            const canvas = createCanvas(w, h);
            const ctx = context2d(canvas);
            flattenForJpeg(ctx, mime, w, h);
            source.draw(ctx, w, h);
            return encodeCanvas(canvas, mime, q);
          },
          targetBytes,
          1.0,
          6,
        );
        blob = searchResult.blob;
      } else {
        const canvas = createCanvas(targetDims.width, targetDims.height);
        const ctx = context2d(canvas);
        flattenForJpeg(ctx, mime, targetDims.width, targetDims.height);
        source.draw(ctx, targetDims.width, targetDims.height);
        blob = await encodeCanvas(canvas, mime, quality);
      }

      outputBytes += blob.size;

      const filename = applyRenamePattern(renamePattern, {
        name: stem(file.name),
        ext,
        width: targetDims.width,
        height: targetDims.height,
        sizeKb: Math.round(blob.size / 1024),
        index,
      });

      if (!stripMetadata && blob.size >= file.size) {
        warnings.push(`${file.name}: re-encoding removed metadata.`);
      }

      return { filename, blob };
    } finally {
      source.close?.();
    }
  });

  return {
    outputs,
    warnings: warnings.length ? warnings : undefined,
    stats: {
      files: outputs.length,
      originalBytes,
      outputBytes,
      ratio: originalBytes ? Math.round((outputBytes / originalBytes) * 1000) / 1000 : 0,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
