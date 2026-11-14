import examSpecsData from '@/data/exam-specs.json';
import { ToolError } from '@/lib/types';

export interface ExamPreset {
  id: string;
  name: string;
  width: number;
  height: number;
  minKb: number;
  maxKb: number;
  dpi: number;
  format: string;
  background: string;
  category: string;
}

export interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getAllExamPresets(): ExamPreset[] {
  return examSpecsData.presets;
}

export function getExamPreset(id: string): ExamPreset | undefined {
  return examSpecsData.presets.find((p) => p.id === id);
}

/**
 * Calculate the optimal crop box for an image given target dimensions.
 * For portraits, 'face' alignment keeps the upper-middle region (20% headroom, 80% torso/chin).
 */
export function calculateCropBox(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  alignment: 'center' | 'face' = 'face',
): CropBox {
  if (srcW <= 0 || srcH <= 0 || targetW <= 0 || targetH <= 0) {
    throw new ToolError('Invalid image or target dimensions for crop calculation.');
  }

  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let cropW: number;
  let cropH: number;

  if (srcRatio > targetRatio) {
    // Source is wider than target: fit height, crop sides
    cropH = srcH;
    cropW = Math.round(srcH * targetRatio);
  } else {
    // Source is taller than target: fit width, crop top/bottom
    cropW = srcW;
    cropH = Math.round(srcW / targetRatio);
  }

  const cropX = Math.max(0, Math.round((srcW - cropW) / 2));
  let cropY = 0;

  if (alignment === 'face') {
    // In portraits, leave a slight headroom (about 15-20% of leftover height)
    const leftoverH = srcH - cropH;
    cropY = Math.max(0, Math.round(leftoverH * 0.2));
  } else {
    cropY = Math.max(0, Math.round((srcH - cropH) / 2));
  }

  return {
    x: cropX,
    y: cropY,
    width: Math.min(cropW, srcW - cropX),
    height: Math.min(cropH, srcH - cropY),
  };
}

export interface RangeQualityResult {
  blob: Blob;
  quality: number;
  inRange: boolean;
  reason?: string;
}

/**
 * Binary search quality to land within [minBytes, maxBytes].
 */
export async function searchQualityForRange(
  encodeFn: (quality: number) => Promise<Blob>,
  minBytes: number,
  maxBytes: number,
  maxSteps: number = 8,
): Promise<RangeQualityResult> {
  let low = 0.05;
  let high = 0.98;
  let bestBlob: Blob | null = null;
  let bestQuality = 0.8;

  for (let i = 0; i < maxSteps; i++) {
    const mid = (low + high) / 2;
    const blob = await encodeFn(mid);

    if (blob.size >= minBytes && blob.size <= maxBytes) {
      return { blob, quality: mid, inRange: true };
    }

    if (blob.size > maxBytes) {
      high = mid; // too big, reduce quality
      bestBlob = blob;
      bestQuality = mid;
    } else {
      low = mid; // too small, increase quality
      bestBlob = blob;
      bestQuality = mid;
    }
  }

  if (bestBlob) {
    const inRange = bestBlob.size >= minBytes && bestBlob.size <= maxBytes;
    let reason: string | undefined;
    if (bestBlob.size > maxBytes) {
      reason = `Output is ${Math.round(bestBlob.size / 1024)} KB, exceeding the ${Math.round(maxBytes / 1024)} KB maximum cap even at minimum quality.`;
    } else if (bestBlob.size < minBytes) {
      reason = `Output is ${Math.round(bestBlob.size / 1024)} KB, below the ${Math.round(minBytes / 1024)} KB minimum requirement even at high quality.`;
    }
    return { blob: bestBlob, quality: bestQuality, inRange, reason };
  }

  const fallback = await encodeFn(0.8);
  return { blob: fallback, quality: 0.8, inRange: false, reason: 'Unable to evaluate file size.' };
}

export interface GridPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Calculate grid layout for printing multiple passport photos on 4x6" or A4 sheet.
 */
export function calculatePrintSheetGrid(
  sheetW: number,
  sheetH: number,
  photoW: number,
  photoH: number,
  margin: number = 50,
  spacing: number = 30,
): GridPlacement[] {
  const availableW = sheetW - 2 * margin;
  const availableH = sheetH - 2 * margin;

  const cols = Math.floor((availableW + spacing) / (photoW + spacing));
  const rows = Math.floor((availableH + spacing) / (photoH + spacing));

  const placements: GridPlacement[] = [];

  const startX = margin + Math.floor((availableW - (cols * photoW + (cols - 1) * spacing)) / 2);
  const startY = margin + Math.floor((availableH - (rows * photoH + (rows - 1) * spacing)) / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      placements.push({
        x: startX + c * (photoW + spacing),
        y: startY + r * (photoH + spacing),
        width: photoW,
        height: photoH,
      });
    }
  }

  return placements;
}
