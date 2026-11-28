/**
 * Pure, worker-safe computation engine for video editing operations.
 *
 * Computes canvas aspect ratio bounds, rotation matrices, speed-adjusted
 * timestamps, and encoding configurations for video reframing, rotating,
 * speeding, and audio muting.
 */

import { ToolError } from '@/lib/types';

export interface EditorPlanOptions {
  operation?: 'reframe' | 'rotate' | 'speed' | 'mute';
  aspectRatio?: 'original' | '9:16' | '1:1' | '4:5' | '16:9';
  rotation?: '0' | '90' | '180' | '270';
  flipHorizontal?: boolean;
  speed?: number;
  mute?: boolean;
}

export interface VideoDimensions {
  width: number;
  height: number;
}

export interface EditorPlan {
  targetWidth: number;
  targetHeight: number;
  rotationDegrees: number;
  flipHorizontal: boolean;
  speedMultiplier: number;
  muteAudio: boolean;
  drawOffset: { x: number; y: number; width: number; height: number };
  canvasRatio: string;
}

/**
 * Compute output dimensions and placement coordinates for reframing.
 */
export function computeReframeBounds(
  sourceW: number,
  sourceH: number,
  ratio: string,
): { width: number; height: number; drawX: number; drawY: number; drawW: number; drawH: number } {
  if (sourceW <= 0 || sourceH <= 0) {
    throw new ToolError('Invalid source video dimensions.');
  }

  // Ensure dimensions are even (required by H.264 video encoders)
  const makeEven = (n: number) => Math.round(n / 2) * 2;

  let targetRatio: number;
  switch (ratio) {
    case '9:16':
      targetRatio = 9 / 16;
      break;
    case '1:1':
      targetRatio = 1.0;
      break;
    case '4:5':
      targetRatio = 4 / 5;
      break;
    case '16:9':
      targetRatio = 16 / 9;
      break;
    case 'original':
    default:
      targetRatio = sourceW / sourceH;
      break;
  }

  let targetW: number;
  let targetH: number;

  const currentRatio = sourceW / sourceH;

  if (Math.abs(currentRatio - targetRatio) < 0.01) {
    targetW = makeEven(sourceW);
    targetH = makeEven(sourceH);
    return { width: targetW, height: targetH, drawX: 0, drawY: 0, drawW: targetW, drawH: targetH };
  }

  if (targetRatio < currentRatio) {
    // Taller output (e.g. 16:9 to 9:16): keep source width or scale to fit
    targetH = makeEven(sourceH);
    targetW = makeEven(targetH * targetRatio);
  } else {
    // Wider output: keep source height
    targetW = makeEven(sourceW);
    targetH = makeEven(targetW / targetRatio);
  }

  // Calculate centered letterboxed fit
  const scale = Math.min(targetW / sourceW, targetH / sourceH);
  const drawW = makeEven(sourceW * scale);
  const drawH = makeEven(sourceH * scale);
  const drawX = makeEven((targetW - drawW) / 2);
  const drawY = makeEven((targetH - drawH) / 2);

  return { width: targetW, height: targetH, drawX, drawY, drawW, drawH };
}

/**
 * Compute dimensions after 90, 180, or 270 degree rotation.
 */
export function computeRotationDimensions(
  sourceW: number,
  sourceH: number,
  rotation: string | number,
): VideoDimensions {
  const angle = typeof rotation === 'string' ? parseInt(rotation, 10) || 0 : rotation;
  if (angle === 90 || angle === 270) {
    return { width: sourceH, height: sourceW };
  }
  return { width: sourceW, height: sourceH };
}

/**
 * Compute output duration for speed multiplier.
 */
export function computeSpeedDuration(durationSeconds: number, speed: number): number {
  if (speed <= 0 || !Number.isFinite(speed)) {
    throw new ToolError('Invalid speed multiplier. Must be greater than 0.');
  }
  return durationSeconds / speed;
}

/**
 * Build a complete execution plan for the video editor.
 */
export function buildEditorPlan(source: VideoDimensions, options?: EditorPlanOptions): EditorPlan {
  const operation = options?.operation || 'reframe';
  const rotation = options?.rotation ? parseInt(options.rotation, 10) : 0;
  const flipHorizontal = options?.flipHorizontal === true;
  const speed = options?.speed && options.speed > 0 ? options.speed : 1.0;
  const muteAudio = options?.mute === true;
  const ratio = options?.aspectRatio || 'original';

  let dims = { ...source };
  if (operation === 'rotate' && (rotation === 90 || rotation === 270)) {
    dims = computeRotationDimensions(source.width, source.height, rotation);
  }

  const bounds = computeReframeBounds(
    dims.width,
    dims.height,
    operation === 'reframe' ? ratio : 'original',
  );

  return {
    targetWidth: bounds.width,
    targetHeight: bounds.height,
    rotationDegrees: rotation,
    flipHorizontal,
    speedMultiplier: speed,
    muteAudio,
    drawOffset: {
      x: bounds.drawX,
      y: bounds.drawY,
      width: bounds.drawW,
      height: bounds.drawH,
    },
    canvasRatio: ratio,
  };
}
