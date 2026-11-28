/**
 * Face Blur — detects faces with MediaPipe BlazeFace (Tasks Vision) and blurs
 * or pixelates every box, then re-encodes the image.
 *
 * The box maths and the pixel effects are pure and unit-tested; only `run()`
 * touches a canvas and the detector. The WASM runtime and the model are served
 * from `public/vendor/mediapipe/` (see `scripts/vendor-mediapipe.mjs`), so the
 * photo never leaves the tab.
 */
import type { FileRunInput, FileRunResult, FileToolModule } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { checkFiles, extension, stem } from './common';
import {
  assertCanvasBudget,
  context2d,
  createCanvas,
  decodeOriented,
  encodeCanvas,
  flattenForJpeg,
  throwIfAborted,
} from '@/lib/image';
import { boxBlur, pixelate, type Rect } from './image-blur-redact.core';
import { meta } from './face-blur.meta';

const SITE_BASE = import.meta.env.BASE_URL || '/';
const ASSET_BASE = `${SITE_BASE}vendor/mediapipe`;
const WASM_PATH = `${ASSET_BASE}/wasm`;
const MODEL_PATH = `${ASSET_BASE}/blaze_face_short_range.tflite`;

/** Fraction of a detected box added on each side before blurring. */
export const BOX_MARGIN = 0.15;
/** Effect strength when the option is missing or unusable. */
const DEFAULT_STRENGTH = 16;
/** JPEG/WebP quality for the re-encoded copy. */
const QUALITY = 0.92;

export type BlurMethod = 'blur' | 'pixelate';

/** Read the `method` option, rejecting anything the form cannot produce. */
export function parseMethod(value: unknown): BlurMethod {
  const method = String(value ?? 'blur')
    .trim()
    .toLowerCase();
  if (method === 'blur' || method === 'pixelate') return method;
  throw new ToolError(`“${String(value)}” is not a valid effect.`, 'Choose “Blur” or “Pixelate”.');
}

/** Clamp `strength` to an integer radius/cell size in 1..200 px. */
export function parseStrength(value: unknown): number {
  const strength = Number(value);
  if (!Number.isFinite(strength)) return DEFAULT_STRENGTH;
  return Math.round(Math.min(200, Math.max(1, strength)));
}

/**
 * Grow a detected box by `margin` of its size on every side, then clamp it to
 * the image. Returns null when the box lies entirely outside the image.
 */
export function expandBox(
  box: Rect,
  width: number,
  height: number,
  margin = BOX_MARGIN,
): Rect | null {
  const padX = Math.round(Math.abs(box.w) * margin);
  const padY = Math.round(Math.abs(box.h) * margin);
  const left = Math.max(0, Math.floor(Math.min(box.x, box.x + box.w)) - padX);
  const top = Math.max(0, Math.floor(Math.min(box.y, box.y + box.h)) - padY);
  const right = Math.min(width, Math.ceil(Math.max(box.x, box.x + box.w)) + padX);
  const bottom = Math.min(height, Math.ceil(Math.max(box.y, box.y + box.h)) + padY);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * Apply `method` to every box in place and return how many pixels were covered.
 * Boxes must already be inside the image (see `expandBox`).
 */
export function redactFaces(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  boxes: Rect[],
  method: BlurMethod,
  strength: number,
): number {
  let covered = 0;
  for (const box of boxes) {
    if (method === 'pixelate') pixelate(pixels, width, height, box, Math.max(2, strength));
    else boxBlur(pixels, width, height, box, strength);
    covered += box.w * box.h;
  }
  return covered;
}

/** Detected face boxes in image pixels. */
async function detectFaces(bitmap: ImageBitmap): Promise<Rect[]> {
  // Dynamic import on purpose: the Tasks Vision bundle injects its WASM loader
  // as a <script> tag at call time, and a static import would run that bundle's
  // top-level code in Node whenever this module is imported by a test.
  const vision = await import('@mediapipe/tasks-vision');
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
  const detector = await vision.FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH },
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.5,
  });
  try {
    return detector.detect(bitmap).detections.flatMap((detection) => {
      const box = detection.boundingBox;
      return box ? [{ x: box.originX, y: box.originY, w: box.width, h: box.height }] : [];
    });
  } finally {
    detector.close();
  }
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  checkFiles(input.files, false);
  const method = parseMethod(o.method);
  const strength = parseStrength(o.strength);
  const file = input.files[0]!;

  throwIfAborted(input.signal);
  input.onProgress?.(0.05, 'Decoding the image');
  const bitmap = await decodeOriented(file);
  try {
    assertCanvasBudget(bitmap.width, bitmap.height, 'image');
    const mime = file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png';
    const canvas = createCanvas(bitmap.width, bitmap.height, 'image');
    const ctx = context2d(canvas);
    flattenForJpeg(ctx, mime, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);

    input.onProgress?.(0.2, 'Detecting faces');
    let faces: Rect[];
    try {
      faces = await detectFaces(bitmap);
    } catch (err) {
      if (err instanceof ToolError) throw err;
      throw new ToolError(
        'The face detector could not start.',
        'Reload the page and try again — the detector files are served by this site.',
      );
    }

    throwIfAborted(input.signal);
    const boxes = faces
      .map((face) => expandBox(face, canvas.width, canvas.height))
      .filter((box): box is Rect => box !== null);

    input.onProgress?.(0.7, boxes.length ? `Redacting ${boxes.length} face(s)` : 'Encoding');
    const covered = redactFaces(image.data, canvas.width, canvas.height, boxes, method, strength);
    ctx.putImageData(image, 0, 0);

    const blob = await encodeCanvas(canvas, mime, QUALITY);
    const rows = boxes.map((box, index) => [
      `${index + 1}`,
      `x ${box.x}, y ${box.y}`,
      `${box.w}×${box.h}`,
    ]);

    return {
      outputs: [{ filename: `${stem(file.name)}-faces.${extension(mime)}`, blob }],
      report: {
        output: JSON.stringify({
          headers: ['Face', 'Position', 'Size'],
          rows: rows.length ? rows : [['—', 'No face detected', '—']],
        }),
        render: 'table',
      },
      notes: [
        'Faces are found and redacted on this device; the image never leaves the browser.',
        'The effect is baked into the exported pixels — nothing is stored as a layer that could be removed.',
      ],
      warnings: boxes.length
        ? [
            'Detection can miss faces (profiles, poor light, faces partly covered). Review the exported image before sharing it.',
          ]
        : ['No face was detected, so the exported copy is unchanged. Review it before sharing.'],
      stats: {
        faces: boxes.length,
        redactedPixels: covered,
        outputBytes: blob.size,
      },
    };
  } finally {
    bitmap.close();
  }
}

const tool: FileToolModule = { meta, run };
export default tool;
