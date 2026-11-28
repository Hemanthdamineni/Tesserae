/**
 * Object Removal — fills user-selected rectangles with pixels borrowed from
 * their surroundings, using either an iterative diffusion fill or a simple
 * exemplar-patch fill. No AI model is involved; the result is approximate.
 *
 * The pixel maths is pure and exported from this module so the unit tests can
 * exercise it directly; `run()` only decodes, calls it and re-encodes.
 */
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
  runBatch,
} from '@/lib/image';
import { meta } from './object-removal.meta';

export type FillMethod = 'diffusion' | 'patch';

/** A user rectangle in percent of the image (0–100). */
export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A rectangle in whole source pixels. */
export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FillOptions {
  method: FillMethod;
  /** Blend width inside the mask edge, in pixels. 0 replaces every pixel outright. */
  feather: number;
}

export const NO_REGIONS = 'No regions to fill.';
const REGION_HINT =
  'Enter one or more rectangles as x,y,w,h in percent of the image, separated by semicolons — for example 30,30,40,40.';

/** Refuse images whose extra buffers would risk exhausting the tab's memory. */
const MAX_IMAGE_PIXELS = 24_000_000;
/** Diffusion touches every masked pixel on each pass, so keep the mask modest. */
export const MAX_DIFFUSION_PIXELS = 1_000_000;
/** Patch fill searches candidates per patch block; keep the area small. */
export const MAX_PATCH_PIXELS = 200_000;
const PATCH_RADIUS = 3;
const MAX_CANDIDATES = 512;
const MAX_DIFFUSION_PASSES = 48;

function clamp(n: number, min: number, max: number): number {
  return n < min ? min : n > max ? max : n;
}

/* -------------------------------------------------------------------------- */
/*  Option parsing                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Read the `regions` option: `x,y,w,h` rectangles in percent, separated by
 * semicolons. An empty value means "no regions" — the caller turns that into a
 * user-facing error. Malformed or zero-area rectangles throw immediately.
 */
export function parseRegions(value: unknown): Region[] {
  const raw = String(value ?? '').trim();
  if (!raw) return [];
  const out: Region[] = [];
  for (const part of raw.split(';')) {
    const text = part.trim();
    if (!text) continue;
    const fields = text.split(',').map((field) => {
      const trimmed = field.trim();
      return trimmed === '' ? Number.NaN : Number(trimmed);
    });
    if (fields.length !== 4 || fields.some((n) => !Number.isFinite(n))) {
      throw new ToolError(`“${text}” is not a valid region.`, REGION_HINT);
    }
    const [x, y, w, h] = fields as [number, number, number, number];
    if (w <= 0 || h <= 0) {
      throw new ToolError(
        `Region “${text}” has no area.`,
        'Width and height must be greater than 0.',
      );
    }
    out.push({ x, y, w, h });
  }
  return out;
}

/** Parse the fill method, rejecting anything the pixel maths cannot run. */
export function parseMethod(value: unknown): FillMethod {
  const method = String(value ?? 'diffusion');
  if (method === 'diffusion' || method === 'patch') return method;
  throw new ToolError(`Unknown fill method “${method}”.`, 'Choose diffusion or patch.');
}

/** Parse the feather width in pixels (0–64). */
export function parseFeather(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n < 0) {
    throw new ToolError('Feather must be 0 or more pixels.', 'Use 0 for a hard edge.');
  }
  return clamp(Math.round(n), 0, 64);
}

/* -------------------------------------------------------------------------- */
/*  Mask generation                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Resolve a percentage rectangle to whole pixels, clamped to the image.
 * Returns `null` when it cannot cover a single pixel (zero size, NaN, or
 * entirely outside the image).
 */
export function regionToPixels(region: Region, width: number, height: number): PixelRect | null {
  const left = Math.round((region.x / 100) * width);
  const top = Math.round((region.y / 100) * height);
  const right = Math.round(((region.x + region.w) / 100) * width);
  const bottom = Math.round(((region.y + region.h) / 100) * height);
  if (![left, top, right, bottom].every(Number.isFinite)) return null;
  // A region that starts past the far edge, or is thinner than half a pixel,
  // has no overlap. One that merely rounds to zero pixels on a tiny image is
  // clamped to a single pixel so the defaults still work on a 2×2 source.
  if (left >= width || top >= height || right <= 0 || bottom <= 0) return null;
  if ((region.w / 100) * width < 0.5 || (region.h / 100) * height < 0.5) return null;
  const x = clamp(left, 0, width - 1);
  const y = clamp(top, 0, height - 1);
  return { x, y, w: clamp(right, x + 1, width) - x, h: clamp(bottom, y + 1, height) - y };
}

/**
 * Build a 1-byte-per-pixel mask from the percentage regions. A region that
 * falls outside the image is an error rather than a silent no-op, so the user
 * learns why nothing was filled.
 */
export function buildMask(regions: Region[], width: number, height: number): Uint8Array {
  if (!regions.length) throw new ToolError(NO_REGIONS, REGION_HINT);
  const mask = new Uint8Array(width * height);
  regions.forEach((region, index) => {
    const rect = regionToPixels(region, width, height);
    if (!rect) {
      throw new ToolError(
        `Region ${index + 1} lies outside the image.`,
        'Check the percentages — x and y must be inside 0–100 and the rectangle must overlap the image.',
      );
    }
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      mask.fill(1, y * width + rect.x, y * width + rect.x + rect.w);
    }
  });
  return mask;
}

/**
 * Distance of every masked pixel from the mask edge (0 at the edge), plus the
 * masked pixels in ascending-distance order — the order both fills use so
 * boundary information travels inward. Unmasked pixels get depth 0 and are not
 * in `order`; a mask covering the whole image has no seeds and yields an empty
 * order.
 */
function maskOrder(
  mask: Uint8Array,
  width: number,
  height: number,
): { depth: Uint16Array; order: Int32Array } {
  const depth = new Uint16Array(mask.length);
  const order = new Int32Array(mask.length);
  let tail = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!mask[index]) continue;
      const edge =
        (x > 0 && !mask[index - 1]) ||
        (x + 1 < width && !mask[index + 1]) ||
        (y > 0 && !mask[index - width]) ||
        (y + 1 < height && !mask[index + width]);
      if (edge) {
        depth[index] = 1;
        order[tail++] = index;
      }
    }
  }
  for (let head = 0; head < tail; head++) {
    const index = order[head]!;
    const x = index % width;
    const y = (index / width) | 0;
    const next = depth[index]! + 1;
    if (x > 0 && mask[index - 1] && !depth[index - 1]) {
      depth[index - 1] = next;
      order[tail++] = index - 1;
    }
    if (x + 1 < width && mask[index + 1] && !depth[index + 1]) {
      depth[index + 1] = next;
      order[tail++] = index + 1;
    }
    if (y > 0 && mask[index - width] && !depth[index - width]) {
      depth[index - width] = next;
      order[tail++] = index - width;
    }
    if (y + 1 < height && mask[index + width] && !depth[index + width]) {
      depth[index + width] = next;
      order[tail++] = index + width;
    }
  }
  return { depth, order: order.subarray(0, tail) };
}

/* -------------------------------------------------------------------------- */
/*  Pixel maths                                                               */
/* -------------------------------------------------------------------------- */

/** Average the RGB of every already-known 8-neighbour into `work` at `index`. */
function averageKnown(
  work: Uint8ClampedArray,
  width: number,
  height: number,
  index: number,
  known: Uint8Array,
): boolean {
  const x = index % width;
  const y = (index / width) | 0;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= height) continue;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      if (nx < 0 || nx >= width || (!dx && !dy)) continue;
      const neighbour = ny * width + nx;
      if (!known[neighbour]) continue;
      const i = neighbour * 4;
      r += work[i]!;
      g += work[i + 1]!;
      b += work[i + 2]!;
      n++;
    }
  }
  if (!n) return false;
  const i = index * 4;
  work[i] = r / n;
  work[i + 1] = g / n;
  work[i + 2] = b / n;
  return true;
}

/** Copy every masked pixel's RGB from `work` back into `pixels`. */
function writeMasked(pixels: Uint8ClampedArray, work: Uint8ClampedArray, mask: Uint8Array): void {
  for (let index = 0; index < mask.length; index++) {
    if (!mask[index]) continue;
    const i = index * 4;
    pixels[i] = work[i]!;
    pixels[i + 1] = work[i + 1]!;
    pixels[i + 2] = work[i + 2]!;
  }
}

/** Onion-peel fill followed by a few Laplace passes — smooth, smudgy, fast. */
function diffuseFill(
  work: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
  depth: Uint16Array,
  order: Int32Array,
): void {
  const known = new Uint8Array(mask.length);
  for (let index = 0; index < mask.length; index++) known[index] = mask[index] ? 0 : 1;

  let maxDepth = 0;
  for (let k = 0; k < order.length; k++) {
    const index = order[k]!;
    const d = depth[index]!;
    if (d > maxDepth) maxDepth = d;
    if (averageKnown(work, width, height, index, known)) known[index] = 1;
  }

  // Smooth the peel's banding. Only masked pixels move, so the surrounding
  // image (and the fill's boundary conditions) stay exactly as they were.
  const passes = Math.min(MAX_DIFFUSION_PASSES, maxDepth);
  for (let pass = 0; pass < passes; pass++) {
    for (let k = 0; k < order.length; k++) {
      const index = order[k]!;
      const x = index % width;
      const y = (index / width) | 0;
      const i = index * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      if (x > 0) {
        const j = (index - 1) * 4;
        r += work[j]!;
        g += work[j + 1]!;
        b += work[j + 2]!;
        n++;
      }
      if (x + 1 < width) {
        const j = (index + 1) * 4;
        r += work[j]!;
        g += work[j + 1]!;
        b += work[j + 2]!;
        n++;
      }
      if (y > 0) {
        const j = (index - width) * 4;
        r += work[j]!;
        g += work[j + 1]!;
        b += work[j + 2]!;
        n++;
      }
      if (y + 1 < height) {
        const j = (index + width) * 4;
        r += work[j]!;
        g += work[j + 1]!;
        b += work[j + 2]!;
        n++;
      }
      if (!n) continue;
      work[i] = r / n;
      work[i + 1] = g / n;
      work[i + 2] = b / n;
    }
  }
}

/** Integral image of the mask, so "is this patch fully unmasked?" is O(1). */
function maskSums(mask: Uint8Array, width: number, height: number): Int32Array {
  const stride = width + 1;
  const sums = new Int32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += mask[y * width + x]!;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1]! + row;
    }
  }
  return sums;
}

/** Sum of the mask over a rect, using the integral image. */
function maskSum(
  sums: Int32Array,
  stride: number,
  x: number,
  y: number,
  w: number,
  h: number,
): number {
  return (
    sums[(y + h) * stride + x + w]! -
    sums[y * stride + x + w]! -
    sums[(y + h) * stride + x]! +
    sums[y * stride + x]!
  );
}

/**
 * Sum of squared RGB differences between the target patch at `(cx, cy)` and
 * the source patch at `(sx, sy)`, over the target pixels that already have a
 * value. `Infinity` when the target patch has nothing to compare against.
 */
function patchScore(
  work: Uint8ClampedArray,
  width: number,
  height: number,
  filled: Uint8Array,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  radius: number,
): number {
  let score = 0;
  let compared = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const ty = cy + dy;
    if (ty < 0 || ty >= height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const tx = cx + dx;
      if (tx < 0 || tx >= width) continue;
      const target = ty * width + tx;
      if (!filled[target]) continue;
      const source = (sy + dy) * width + (sx + dx);
      const t = target * 4;
      const s = source * 4;
      const dr = work[t]! - work[s]!;
      const dg = work[t + 1]! - work[s + 1]!;
      const db = work[t + 2]! - work[s + 2]!;
      score += dr * dr + dg * dg + db * db;
      compared++;
    }
  }
  return compared ? score : Number.POSITIVE_INFINITY;
}

/**
 * Exemplar fill: for each still-empty pixel, find the unmasked patch elsewhere
 * in the image that best matches what is already known around it, then copy the
 * whole patch in. Texture survives; a plain background turns into a smudge.
 */
function patchFill(
  work: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
  order: Int32Array,
): void {
  const filled = new Uint8Array(mask.length);
  for (let index = 0; index < mask.length; index++) filled[index] = mask[index] ? 0 : 1;

  const sums = maskSums(mask, width, height);
  const stride = width + 1;
  const radius = PATCH_RADIUS;
  const span = radius * 2 + 1;
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / MAX_CANDIDATES)));

  for (let k = 0; k < order.length; k++) {
    const index = order[k]!;
    if (filled[index]) continue;
    const cx = index % width;
    const cy = (index / width) | 0;

    let bestScore = Number.POSITIVE_INFINITY;
    let bestX = -1;
    let bestY = -1;
    for (let sy = radius; sy < height - radius; sy += step) {
      for (let sx = radius; sx < width - radius; sx += step) {
        if (maskSum(sums, stride, sx - radius, sy - radius, span, span) !== 0) continue;
        const score = patchScore(work, width, height, filled, cx, cy, sx, sy, radius);
        if (score < bestScore) {
          bestScore = score;
          bestX = sx;
          bestY = sy;
        }
      }
    }

    if (bestX < 0) {
      // No fully unmasked candidate patch (tiny image, or a mask covering most
      // of it): fall back to averaging whatever known pixels touch this one.
      averageKnown(work, width, height, index, filled);
      filled[index] = 1;
      continue;
    }

    for (let dy = -radius; dy <= radius; dy++) {
      const ty = cy + dy;
      if (ty < 0 || ty >= height) continue;
      for (let dx = -radius; dx <= radius; dx++) {
        const tx = cx + dx;
        if (tx < 0 || tx >= width) continue;
        const target = ty * width + tx;
        if (!mask[target] || filled[target]) continue;
        const source = (bestY + dy) * width + (bestX + dx);
        const t = target * 4;
        const s = source * 4;
        work[t] = work[s]!;
        work[t + 1] = work[s + 1]!;
        work[t + 2] = work[s + 2]!;
        filled[target] = 1;
      }
    }
  }
}

/**
 * Fill every masked pixel of `pixels` in place from its surroundings and return
 * how many pixels were filled. Alpha is never touched: removal changes colour,
 * not opacity. Unmasked pixels are guaranteed byte-identical afterwards.
 */
export function fillMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
  options: FillOptions,
): number {
  if (mask.length !== width * height) {
    throw new ToolError('The mask does not match the image size.');
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new ToolError(
      `That image is too large to fill safely (${width}×${height} pixels).`,
      'Resize it to about 24 megapixels or less first.',
    );
  }

  let masked = 0;
  for (let index = 0; index < mask.length; index++) if (mask[index]) masked++;
  if (!masked) return 0;
  if (masked === mask.length) {
    throw new ToolError(
      'The selected regions cover the whole image.',
      'Leave some surrounding pixels for the fill to borrow from — shrink the rectangles first.',
    );
  }
  if (options.method === 'patch' && masked > MAX_PATCH_PIXELS) {
    throw new ToolError(
      `Patch fill is limited to ${MAX_PATCH_PIXELS.toLocaleString()} pixels per image.`,
      'Select a smaller area, or switch the method to diffusion.',
    );
  }
  if (options.method === 'diffusion' && masked > MAX_DIFFUSION_PIXELS) {
    throw new ToolError(
      `Diffusion fill is limited to ${MAX_DIFFUSION_PIXELS.toLocaleString()} pixels per image.`,
      'Select a smaller area, or switch the method to patch.',
    );
  }

  const work = new Uint8ClampedArray(pixels);
  const { depth, order } = maskOrder(mask, width, height);
  if (options.method === 'patch') {
    patchFill(work, width, height, mask, order);
  } else {
    diffuseFill(work, width, height, mask, depth, order);
  }

  if (options.feather > 0) {
    // Ramp from 1/(feather+1) of the fill at the edge to all of it deeper in.
    // Even the edge pixel moves, so a fill never leaves the object untouched.
    for (let k = 0; k < order.length; k++) {
      const index = order[k]!;
      const alpha = Math.min(1, depth[index]! / (options.feather + 1));
      if (alpha >= 1) continue;
      const i = index * 4;
      work[i] = pixels[i]! * (1 - alpha) + work[i]! * alpha;
      work[i + 1] = pixels[i + 1]! * (1 - alpha) + work[i + 1]! * alpha;
      work[i + 2] = pixels[i + 2]! * (1 - alpha) + work[i + 2]! * alpha;
    }
  }

  writeMasked(pixels, work, mask);
  return masked;
}

/* -------------------------------------------------------------------------- */
/*  Tool run                                                                  */
/* -------------------------------------------------------------------------- */

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  checkFiles(input.files, false);

  const regions = parseRegions(o.regions);
  if (!regions.length) throw new ToolError(NO_REGIONS, REGION_HINT);
  const method = parseMethod(o.method);
  const feather = parseFeather(o.feather);

  const rows: string[][] = [];
  let filledPixels = 0;

  const outputs = await runBatch(input.files, input, 'Filling', async (file) => {
    const bitmap = await decodeOriented(file);
    try {
      assertCanvasBudget(bitmap.width, bitmap.height, 'image');
      const mask = buildMask(regions, bitmap.width, bitmap.height);
      regions.forEach((region, index) => {
        const rect = regionToPixels(region, bitmap.width, bitmap.height)!;
        rows.push([
          `${index + 1}`,
          `${region.x}%, ${region.y}%`,
          `${rect.w}×${rect.h}px`,
          method === 'patch' ? 'Patch' : 'Diffusion',
        ]);
      });

      const canvas = createCanvas(bitmap.width, bitmap.height, 'output');
      const ctx = context2d(canvas);
      ctx.drawImage(bitmap, 0, 0);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      filledPixels += fillMask(image.data, canvas.width, canvas.height, mask, {
        method,
        feather,
      });
      ctx.putImageData(image, 0, 0);

      input.onProgress?.(0.7, `Encoding ${canvas.width}×${canvas.height}`);
      const blob = await encodeCanvas(canvas, 'image/png');
      return { filename: `${stem(file.name)}-filled.png`, blob };
    } finally {
      bitmap.close();
    }
  });

  return {
    outputs,
    report: {
      output: JSON.stringify({
        headers: ['Region', 'Position', 'Size', 'Method'],
        rows,
      }),
      render: 'table',
    },
    notes: [
      'Filled from surrounding pixels with a classical diffusion or exemplar-patch fill — results are approximate, not AI inpainting.',
      'The original pixels under each region are replaced in the exported copy; the image is re-encoded as PNG with no metadata.',
    ],
    stats: {
      files: outputs.length,
      regions: regions.length,
      filledPixels,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
