/**
 * Document Scanner — turn photos of pages into one flattened, toned PDF.
 *
 * The maths (corner ordering, the projective transform, tone mapping) is pure
 * and exported so it can be tested without a canvas. Rasterisation uses
 * `OffscreenCanvas`, which is available on the main thread and in workers, so
 * this module never touches `document` or `window`.
 */
import { PDFDocument } from 'pdf-lib';
import type { FileRunInput, FileRunResult, FileToolModule, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './document-scanner.meta';

export interface Point {
  x: number;
  y: number;
}

/** Four corners in reading order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

/** Unit-square → quad coefficients, as returned by `perspectiveCoefficients`. */
export type Coefficients = [number, number, number, number, number, number, number, number];

/** A4 in PostScript points, the page size every scan is written onto. */
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

const FULL_PAGE: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/* -------------------------------------------------------------------------- */
/*  Pure geometry                                                              */
/* -------------------------------------------------------------------------- */

function shoelace(quad: Quad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!;
    const b = quad[(i + 1) % 4]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * Put four arbitrary points into reading order (TL, TR, BR, BL) and reject
 * degenerate quads. The sum/difference trick also works when the photo is
 * rotated, which a plain "top two by y" sort does not.
 */
export function orderCorners(points: Point[]): Quad {
  if (points.length !== 4) {
    throw new ToolError(
      'A page needs exactly four corners.',
      'Drag each of the four handles onto a corner of the paper.',
    );
  }
  const bySum = points.slice().sort((a, b) => a.x + a.y - (b.x + b.y));
  const topLeft = bySum[0]!;
  const bottomRight = bySum[3]!;
  const [a, b] = bySum.slice(1, 3) as [Point, Point];
  const topRight = a.x - a.y >= b.x - b.y ? a : b;
  const bottomLeft = topRight === a ? b : a;
  const quad: Quad = [topLeft, topRight, bottomRight, bottomLeft];
  if (Math.abs(shoelace(quad)) < 0.001) {
    throw new ToolError(
      'The four corners do not form a usable page.',
      'Make sure every corner sits in a different place and the four form a quadrilateral.',
    );
  }
  return quad;
}

/**
 * Coefficients of the projective map from the unit square `(u, v)` to `quad`
 * (Heckbert's closed form). `x = (a·u + b·v + c) / (g·u + h·v + 1)`, and the
 * same for `y`.
 */
export function perspectiveCoefficients(quad: Quad): Coefficients {
  const [p0, p1, p2, p3] = quad;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;

  if (sx === 0 && sy === 0) {
    // Affine (parallelogram): the projective terms vanish.
    return [p1.x - p0.x, p2.x - p1.x, p0.x, p1.y - p0.y, p2.y - p1.y, p0.y, 0, 0];
  }

  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-12) {
    throw new ToolError(
      'The four corners do not form a usable page.',
      'Make sure every corner sits in a different place and the four form a quadrilateral.',
    );
  }
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  return [
    p1.x - p0.x + g * p1.x,
    p3.x - p0.x + h * p3.x,
    p0.x,
    p1.y - p0.y + g * p1.y,
    p3.y - p0.y + h * p3.y,
    p0.y,
    g,
    h,
  ];
}

/** Map a unit-square point through the coefficients. */
export function projectPoint(coeffs: Coefficients, u: number, v: number): Point {
  const [a, b, c, d, e, f, g, h] = coeffs;
  const w = g * u + h * v + 1;
  return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
}

/** Output size in pixels: the quad's real width and height, so aspect is kept. */
export function outputSize(quad: Quad): { width: number; height: number } {
  const [p0, p1, p2, p3] = quad;
  const span = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
  return {
    width: Math.max(1, Math.round(Math.max(span(p0, p1), span(p3, p2)))),
    height: Math.max(1, Math.round(Math.max(span(p0, p3), span(p1, p2)))),
  };
}

/**
 * Resample the source pixels through the quad into a `width × height` RGBA
 * buffer. Nearest-neighbour sampling: the quad is normally close to the source
 * resolution, and text stays crisp without inventing edge colours.
 * shortcut: nearest-neighbour only, upgrade to bilinear if scans look jagged.
 */
export function warpPixels(
  source: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  quad: Quad,
  width: number,
  height: number,
): Uint8ClampedArray<ArrayBuffer> {
  const coeffs = perspectiveCoefficients(quad);
  const [a, b, c, d, e, f, g, h] = coeffs;
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const w = g * u + h * v + 1;
      if (w === 0) continue;
      // `point` is a continuous pixel coordinate; the pixel holding it starts at floor().
      const sx = Math.min(sourceWidth - 1, Math.max(0, Math.floor((a * u + b * v + c) / w)));
      const sy = Math.min(sourceHeight - 1, Math.max(0, Math.floor((d * u + e * v + f) / w)));
      const from = (sy * sourceWidth + sx) * 4;
      const to = (y * width + x) * 4;
      out[to] = source[from]!;
      out[to + 1] = source[from + 1]!;
      out[to + 2] = source[from + 2]!;
      out[to + 3] = source[from + 3]!;
    }
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*  Tone mapping                                                               */
/* -------------------------------------------------------------------------- */

export interface ToneOptions {
  grayscale: boolean;
  /** −100 … 100. */
  contrast: number;
  /** Stretch near-white paper tones to pure white. */
  shadow: boolean;
}

const clamp255 = (value: number) => (value < 0 ? 0 : value > 255 ? 255 : value);

/** Apply greyscale, contrast and shadow removal in place on RGBA pixels. */
export function applyTone(data: Uint8ClampedArray, options: ToneOptions): void {
  const contrast = Number.isFinite(options.contrast)
    ? Math.max(-100, Math.min(100, options.contrast))
    : 0;
  // Standard contrast factor; 0 is neutral, ±100 stays finite.
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const gain = options.shadow ? 255 / 235 : 1;
  const needsWork = options.grayscale || factor !== 1 || gain !== 1;
  if (!needsWork) return;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i]!;
    let g = data[i + 1]!;
    let b = data[i + 2]!;
    if (options.grayscale) {
      const luma = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      r = g = b = luma;
    }
    if (factor !== 1) {
      r = clamp255(factor * (r - 128) + 128);
      g = clamp255(factor * (g - 128) + 128);
      b = clamp255(factor * (b - 128) + 128);
    }
    if (gain !== 1) {
      r = clamp255(r * gain);
      g = clamp255(g * gain);
      b = clamp255(b * gain);
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

/* -------------------------------------------------------------------------- */
/*  Option parsing                                                             */
/* -------------------------------------------------------------------------- */

function isPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function readQuad(value: unknown): Quad {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(isPair)) {
    throw new ToolError(
      'Corners must be four [x, y] points in 0–1 image coordinates.',
      'Drag the four handles in the page preview, or clear the Corners option to scan the whole image.',
    );
  }
  const points = (value as [number, number][]).map(([x, y]) => {
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      throw new ToolError(
        'Corners must lie inside the image (0–1 coordinates).',
        'Drag the four handles in the page preview instead of typing coordinates.',
      );
    }
    return { x, y };
  });
  return orderCorners(points);
}

/**
 * Read the `corners` option into one quad per page. Accepts a single quad
 * (applied to every page) or a list of quads (one per page, in order). An
 * empty value scans each page edge to edge.
 */
export function parseCorners(raw: string, pageCount: number): Quad[] {
  const text = raw.trim();
  if (!text)
    return Array.from({ length: pageCount }, () => FULL_PAGE.map((p) => ({ ...p })) as Quad);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ToolError(
      'The corner data is not valid JSON.',
      'Clear the Corners option to scan the whole image, or drag the corners again.',
    );
  }
  if (!Array.isArray(parsed)) {
    throw new ToolError('The corner data must be a list of points.');
  }

  const isQuad = parsed.length === 4 && parsed.every(isPair);
  if (isQuad) {
    const quad = readQuad(parsed);
    return Array.from({ length: pageCount }, () => quad.map((p) => ({ ...p })) as Quad);
  }

  if (parsed.length !== pageCount) {
    throw new ToolError(
      'The corner data does not match the number of pages.',
      'Every page needs its own four corners; re-drag them in the preview.',
    );
  }
  return parsed.map(readQuad);
}

/* -------------------------------------------------------------------------- */
/*  Rasterisation                                                              */
/* -------------------------------------------------------------------------- */

function makeCanvas(width: number, height: number): OffscreenCanvas {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new ToolError(
      'This browser cannot rasterise images.',
      'Open the tool in a current version of Chrome, Edge, Firefox or Safari.',
    );
  }
  return new OffscreenCanvas(width, height);
}

async function decode(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') {
    throw new ToolError(
      'This browser cannot decode images.',
      'Open the tool in a current version of Chrome, Edge, Firefox or Safari.',
    );
  }
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(file);
  }
}

export interface ScanPage {
  /** Encoded page pixels. */
  jpeg: Uint8Array;
  width: number;
  height: number;
}

/** Write flattened pages into one A4 PDF (orientation follows the page). */
export async function buildScanPdf(pages: ScanPage[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const page of pages) {
    const image = await pdf.embedJpg(page.jpeg);
    const landscape = page.width > page.height;
    const pageWidth = landscape ? A4_HEIGHT : A4_WIDTH;
    const pageHeight = landscape ? A4_WIDTH : A4_HEIGHT;
    const scale = Math.min(pageWidth / page.width, pageHeight / page.height);
    const drawWidth = page.width * scale;
    const drawHeight = page.height * scale;
    const sheet = pdf.addPage([pageWidth, pageHeight]);
    sheet.drawImage(image, {
      x: (pageWidth - drawWidth) / 2,
      y: (pageHeight - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight,
    });
  }
  return pdf.save();
}

/** Flatten one photo into encoded page pixels. */
async function scanPage(
  file: File,
  quad: Quad,
  tone: ToneOptions,
  onProgress?: (fraction: number, message?: string) => void,
): Promise<ScanPage> {
  const bitmap = await decode(file);
  try {
    const source = makeCanvas(bitmap.width, bitmap.height);
    const sourceCtx = source.getContext('2d', { willReadFrequently: true });
    if (!sourceCtx) throw new ToolError('The page could not be read.');
    sourceCtx.drawImage(bitmap, 0, 0);
    const pixels = sourceCtx.getImageData(0, 0, bitmap.width, bitmap.height);

    const quadPx: Quad = [
      { x: quad[0].x * bitmap.width, y: quad[0].y * bitmap.height },
      { x: quad[1].x * bitmap.width, y: quad[1].y * bitmap.height },
      { x: quad[2].x * bitmap.width, y: quad[2].y * bitmap.height },
      { x: quad[3].x * bitmap.width, y: quad[3].y * bitmap.height },
    ];
    const { width, height } = outputSize(quadPx);
    const warped = warpPixels(pixels.data, bitmap.width, bitmap.height, quadPx, width, height);
    applyTone(warped, tone);

    const output = makeCanvas(width, height);
    const outputCtx = output.getContext('2d');
    if (!outputCtx) throw new ToolError('The page could not be flattened.');
    outputCtx.putImageData(new ImageData(warped, width, height), 0, 0);
    onProgress?.(0.9, `Encoding ${file.name}`);
    const blob = await output.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    const jpeg = new Uint8Array(await blob.arrayBuffer());
    return { jpeg, width, height };
  } finally {
    bitmap.close();
  }
}

/* -------------------------------------------------------------------------- */
/*  Tool                                                                       */
/* -------------------------------------------------------------------------- */

function outputName(files: File[]): string {
  const base = (files[0]?.name ?? '').replace(/\.[^.]+$/, '').trim();
  return `${base || 'document'}-scan.pdf`;
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const options = resolveOptions(meta, input.options);
  const files = input.files ?? [];
  if (files.length === 0) {
    throw new ToolError(
      'Choose at least one page photo.',
      'Drop in a photo of each page, in the order you want them in the PDF.',
    );
  }

  const quads = parseCorners(String(options.corners ?? ''), files.length);
  const tone: ToneOptions = {
    grayscale: options.grayscale !== false,
    contrast: Number(options.contrast ?? 0),
    shadow: options.shadow !== false,
  };

  const pages: ScanPage[] = [];
  for (let i = 0; i < files.length; i++) {
    if (input.signal?.aborted) throw new DOMException('The operation was cancelled.', 'AbortError');
    const file = files[i]!;
    input.onProgress?.(i / files.length, `Scanning ${file.name}`);
    try {
      // Map the page's own 0–1 progress into this page's slice of the whole run.
      pages.push(
        await scanPage(file, quads[i]!, tone, (fraction, message) =>
          input.onProgress?.((i + fraction) / files.length, message),
        ),
      );
    } catch (error) {
      if (input.signal?.aborted) {
        throw new DOMException('The operation was cancelled.', 'AbortError');
      }
      if (error instanceof ToolError) throw error;
      const message = error instanceof Error ? error.message : String(error);
      throw new ToolError(`Could not scan "${file.name}": ${message}`);
    }
  }

  if (input.signal?.aborted) throw new DOMException('The operation was cancelled.', 'AbortError');
  input.onProgress?.(0.95, 'Building the PDF');
  const bytes = await buildScanPdf(pages);
  input.onProgress?.(1, 'Complete');

  // Copy into a plain ArrayBuffer, matching the other PDF tools' Blob handoff.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const outputs: OutputFile[] = [
    { filename: outputName(files), blob: new Blob([copy.buffer], { type: 'application/pdf' }) },
  ];
  return {
    outputs,
    stats: {
      pages: pages.length,
      width: pages[0]?.width ?? 0,
      height: pages[0]?.height ?? 0,
    },
  };
}

export const tool: FileToolModule = { meta, run };
export default tool;
