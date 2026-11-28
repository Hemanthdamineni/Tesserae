import { ToolError } from '@/lib/types';

export interface ImageDimensionOptions {
  mode?: 'none' | 'fit' | 'exact' | 'percentage';
  maxWidth?: number;
  maxHeight?: number;
  exactWidth?: number;
  exactHeight?: number;
  percentage?: number;
}

export interface TargetDimensions {
  width: number;
  height: number;
}

/**
 * Calculate output image dimensions based on source dimensions and resize rules.
 */
export function calculateDimensions(
  srcW: number,
  srcH: number,
  options: ImageDimensionOptions = {},
): TargetDimensions {
  if (!Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW <= 0 || srcH <= 0) {
    throw new ToolError('Invalid source image dimensions.');
  }

  const mode = options.mode ?? 'none';

  if (mode === 'none') {
    return { width: Math.round(srcW), height: Math.round(srcH) };
  }

  if (mode === 'percentage') {
    const pct = options.percentage !== undefined ? Number(options.percentage) : 100;
    if (!Number.isFinite(pct) || pct <= 0) {
      throw new ToolError('Resize percentage must be greater than 0.');
    }
    const factor = pct / 100;
    const w = Math.max(1, Math.round(srcW * factor));
    const h = Math.max(1, Math.round(srcH * factor));
    return { width: w, height: h };
  }

  if (mode === 'exact') {
    const w =
      options.exactWidth !== undefined && options.exactWidth > 0
        ? Math.round(options.exactWidth)
        : srcW;
    const h =
      options.exactHeight !== undefined && options.exactHeight > 0
        ? Math.round(options.exactHeight)
        : srcH;
    return { width: Math.max(1, w), height: Math.max(1, h) };
  }

  // mode === 'fit' (aspect-ratio preserved bounding box)
  const maxW = options.maxWidth !== undefined && options.maxWidth > 0 ? options.maxWidth : 0;
  const maxH = options.maxHeight !== undefined && options.maxHeight > 0 ? options.maxHeight : 0;

  if (maxW === 0 && maxH === 0) {
    return { width: Math.round(srcW), height: Math.round(srcH) };
  }

  let scale = 1;
  if (maxW > 0 && maxH > 0) {
    scale = Math.min(maxW / srcW, maxH / srcH);
  } else if (maxW > 0) {
    scale = maxW / srcW;
  } else if (maxH > 0) {
    scale = maxH / srcH;
  }

  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));
  return { width: targetW, height: targetH };
}

/**
 * Resolve target MIME type and file extension based on desired format.
 */
export function resolveOutputFormat(
  format: string = 'auto',
  sourceType: string = 'image/jpeg',
): { mime: string; ext: string } {
  const norm = format.toLowerCase().trim();
  switch (norm) {
    case 'jpeg':
    case 'jpg':
      return { mime: 'image/jpeg', ext: 'jpg' };
    case 'png':
      return { mime: 'image/png', ext: 'png' };
    case 'webp':
      return { mime: 'image/webp', ext: 'webp' };
    case 'avif':
      return { mime: 'image/avif', ext: 'avif' };
    case 'bmp':
      return { mime: 'image/bmp', ext: 'bmp' };
    case 'auto':
    default: {
      if (sourceType === 'image/png') return { mime: 'image/png', ext: 'png' };
      if (sourceType === 'image/webp') return { mime: 'image/webp', ext: 'webp' };
      if (sourceType === 'image/avif') return { mime: 'image/avif', ext: 'avif' };
      if (sourceType === 'image/bmp') return { mime: 'image/bmp', ext: 'bmp' };
      return { mime: 'image/jpeg', ext: 'jpg' };
    }
  }
}

export interface RenameVariables {
  name: string;
  ext: string;
  width: number;
  height: number;
  sizeKb?: number;
  index?: number;
}

/**
 * Apply a rename pattern template.
 * Supported tokens: {name}, {ext}, {width}, {height}, {size}, {index}
 */
export function applyRenamePattern(pattern: string, vars: RenameVariables): string {
  if (!pattern || !pattern.trim()) {
    return `${vars.name}-optimized.${vars.ext}`;
  }

  let result = pattern
    .replace(/\{name\}/g, vars.name)
    .replace(/\{ext\}/g, vars.ext)
    .replace(/\{width\}/g, String(vars.width))
    .replace(/\{height\}/g, String(vars.height))
    .replace(/\{size\}/g, vars.sizeKb !== undefined ? `${vars.sizeKb}kb` : '')
    .replace(/\{index\}/g, vars.index !== undefined ? String(vars.index + 1) : '1');

  // Ensure extension is included if not explicitly in pattern
  if (!result.toLowerCase().endsWith(`.${vars.ext.toLowerCase()}`)) {
    result = `${result}.${vars.ext}`;
  }

  return result;
}

export interface TargetQualityResult {
  quality: number;
  scaleFactor: number;
}

/**
 * Binary search quality to hit a target byte size.
 */
export async function searchTargetQuality(
  encodeFn: (quality: number, scaleFactor: number) => Promise<Blob>,
  targetBytes: number,
  initialScale: number = 1.0,
  maxSteps: number = 7,
): Promise<{ blob: Blob; quality: number; scaleFactor: number }> {
  let low = 0.05;
  let high = 0.95;
  let currentScale = initialScale;

  let bestBlob: Blob | null = null;
  let bestQuality = 0.5;

  for (let scaleAttempt = 0; scaleAttempt < 4; scaleAttempt++) {
    low = 0.05;
    high = 0.95;

    for (let step = 0; step < maxSteps; step++) {
      const midQuality = (low + high) / 2;
      const blob = await encodeFn(midQuality, currentScale);

      if (blob.size <= targetBytes) {
        bestBlob = blob;
        bestQuality = midQuality;
        low = midQuality; // try higher quality if still under limit
      } else {
        high = midQuality; // too big, decrease quality
      }
    }

    if (bestBlob && bestBlob.size <= targetBytes) {
      return { blob: bestBlob, quality: bestQuality, scaleFactor: currentScale };
    }

    // Even at min quality, it was too large. Reduce scale by 25% and retry.
    currentScale *= 0.75;
  }

  // If still too big, encode at lowest quality and return
  const finalBlob = await encodeFn(0.05, currentScale);
  return { blob: finalBlob, quality: 0.05, scaleFactor: currentScale };
}
