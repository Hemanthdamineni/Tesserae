import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { zipSync } from 'fflate';
import * as pdfjsLib from 'pdfjs-dist';
import { abort, output, parsePageRange, resolve } from './shared';
import { configurePdfWorker } from './pdf-worker';
import {
  convertImagesToPdf,
  getDpiScale,
  type ImageInputItem,
  type ImagesToPdfOptions,
} from './pdf-image-convert.core';
import { meta } from './pdf-image-convert.meta';
import { decodeHeic, detectContainer } from '@/tools/image/heic-codec';
import { context2d, createCanvas, encodeCanvas } from '@/lib/image';

configurePdfWorker(pdfjsLib);

const HEIC_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);
const TIFF_TYPES = new Set(['image/tiff', 'image/tif']);

/** True when the file claims to be HEIC/HEIF by type or extension. */
function looksHeic(file: File): boolean {
  return HEIC_TYPES.has(file.type) || /\.(heic|heif)$/i.test(file.name);
}

/** True when the file claims to be TIFF by type or extension. */
function looksTiff(file: File): boolean {
  return TIFF_TYPES.has(file.type) || /\.tiff?$/i.test(file.name);
}

/**
 * Decode a HEIC/HEIF file into a PNG buffer (via the shared libheif decoder),
 * so `pdf-lib` can embed it. The browser's own `createImageBitmap` cannot open
 * HEIC outside Safari, so this path must come first.
 */
async function heicToPng(file: File, signal?: AbortSignal): Promise<ImageInputItem> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = await decodeHeic(bytes, signal);
  const canvas = createCanvas(image.width, image.height, 'image');
  const ctx = context2d(canvas);
  const imageData = ctx.createImageData(image.width, image.height);
  imageData.data.set(image.data);
  ctx.putImageData(imageData, 0, 0);
  const blob = await encodeCanvas(canvas, 'image/png');
  return {
    name: file.name,
    bytes: new Uint8Array(await blob.arrayBuffer()),
    type: 'image/png',
  };
}

async function convertImageFileToBuffer(file: File, signal?: AbortSignal): Promise<ImageInputItem> {
  if (looksTiff(file)) {
    throw new ToolError(
      `“${file.name}” is a TIFF image, which this converter cannot decode yet.`,
      'Export it as PNG or JPEG and try again.',
    );
  }

  if (looksHeic(file)) {
    // A .heic name is not proof: only send real HEIF containers to libheif.
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    if (detectContainer(head) !== 'unknown') {
      return heicToPng(file, signal);
    }
  }

  const isJpg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
  const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);

  if (isJpg || isPng) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return {
      name: file.name,
      bytes,
      type: isJpg ? 'image/jpeg' : 'image/png',
    };
  }

  // Other web image formats (WebP, GIF, BMP, SVG): rasterize to PNG via OffscreenCanvas if available
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const blob = await canvas.convertToBlob({ type: 'image/png' });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return {
          name: file.name,
          bytes,
          type: 'image/png',
        };
      }
    } catch {
      // Fallback to raw buffer
    }
  }

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  return {
    name: file.name,
    bytes: rawBytes,
    type: file.type || 'image/png',
  };
}

/**
 * The page list arrives either as a range ("all", "1-3, 5") or, when the page
 * organiser panel is mounted, as its plan JSON — take the source pages in the
 * planned order so reordering the panel reorders the exported images.
 */
export function selectedPages(value: string, total: number): number[] {
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    try {
      const plan = JSON.parse(trimmed) as Array<{ source?: number; blank?: boolean }>;
      const sources = plan
        .filter((entry) => entry && !entry.blank && Number.isInteger(entry.source))
        .map((entry) => entry.source!)
        .filter((source) => source >= 1 && source <= total);
      if (sources.length) return sources;
    } catch {
      // Not a plan; fall back to the range syntax below.
    }
  }
  return parsePageRange(value, total);
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolve(input, meta);
  const files = input.files ?? [];
  if (!files.length) {
    throw new ToolError('Choose at least one file to convert.');
  }

  const directionOpt = String(o.direction || 'auto');
  const first = files[0]!;
  const isPdf = first.type === 'application/pdf' || /\.pdf$/i.test(first.name);

  const isPdfToImages = directionOpt === 'pdf-to-images' || (directionOpt === 'auto' && isPdf);

  if (isPdfToImages) {
    // PDF -> Images conversion
    input.onProgress?.(0.05, 'Reading PDF document');
    let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
    try {
      pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(await first.arrayBuffer()),
        isEvalSupported: false,
      }).promise;
    } catch (error) {
      if (/password/i.test(error instanceof Error ? error.message : '')) {
        throw new ToolError('This PDF is password-protected — unlock it first.');
      }
      throw new ToolError(`"${first.name}" is not a valid, readable PDF.`);
    }

    abort(input);
    const pages = selectedPages(String(o.pages ?? 'all'), pdf.numPages);
    if (!pages.length) {
      throw new ToolError('No matching pages selected for image conversion.');
    }

    if (typeof OffscreenCanvas === 'undefined') {
      throw new ToolError(
        'This browser environment does not support worker-based OffscreenCanvas rendering.',
      );
    }

    const format = String(o.format || 'png');
    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    const dpi = Number(o.dpi || 150);
    const scale = getDpiScale(dpi);
    const quality = Math.max(1, Math.min(100, Number(o.quality) || 90)) / 100;

    const entries: Record<string, Uint8Array> = {};
    const ext = format === 'jpeg' ? 'jpg' : format;

    for (let i = 0; i < pages.length; i++) {
      abort(input);
      const pageNum = pages[i]!;
      input.onProgress?.(0.1 + (0.8 * i) / pages.length, `Rendering page ${pageNum}`);

      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new ToolError('Could not acquire 2D canvas context.');

      await page.render({
        canvasContext: ctx as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;

      const blob = await canvas.convertToBlob({ type: mime, quality });
      const fileName = `page-${String(pageNum).padStart(3, '0')}.${ext}`;
      entries[fileName] = new Uint8Array(await blob.arrayBuffer());
    }

    abort(input);
    input.onProgress?.(1, 'Packing images');

    const entryKeys = Object.keys(entries);
    if (entryKeys.length === 1) {
      const singleKey = entryKeys[0]!;
      const singleBytes = entries[singleKey]!;
      const singleName = String(o.outputName || '').trim();
      // The page organiser panel hands us a PDF name; only honour a name that
      // already carries this image extension, otherwise keep the page name.
      const res = output(
        new RegExp(`\\.${ext}$`, 'i').test(singleName) ? singleName : singleKey,
        singleBytes,
        mime,
      );
      res.stats = { pages: 1, dpi, format };
      return res;
    }

    const zipBytes = zipSync(entries);
    const zipName = String(o.outputName || '').trim();
    const res = output(
      /\.zip$/i.test(zipName) ? zipName : 'pdf-pages.zip',
      zipBytes,
      'application/zip',
    );
    res.stats = { pages: entryKeys.length, dpi, format, totalBytes: zipBytes.length };
    return res;
  } else {
    // Images -> PDF conversion
    input.onProgress?.(0.05, 'Reading image files');
    const imageItems: ImageInputItem[] = [];

    for (let i = 0; i < files.length; i++) {
      abort(input);
      const file = files[i]!;
      input.onProgress?.(0.05 + (0.4 * i) / files.length, `Loading ${file.name}`);
      const item = await convertImageFileToBuffer(file, input.signal);
      imageItems.push(item);
    }

    abort(input);
    input.onProgress?.(0.5, 'Building PDF document');

    const pdfOptions: ImagesToPdfOptions = {
      pageSize: o.pageSize as ImagesToPdfOptions['pageSize'],
      margin: o.margin as ImagesToPdfOptions['margin'],
      orientation: o.orientation as ImagesToPdfOptions['orientation'],
      layout: o.layout as ImagesToPdfOptions['layout'],
    };

    const doc = await convertImagesToPdf(imageItems, pdfOptions);
    abort(input);

    input.onProgress?.(0.9, 'Saving PDF');
    const pdfBytes = await doc.save();

    const outputName = String(o.outputName || 'images-converted.pdf');
    const finalName = outputName.endsWith('.pdf') ? outputName : `${outputName}.pdf`;
    const res = output(finalName, pdfBytes, 'application/pdf');
    res.stats = {
      images: imageItems.length,
      pages: doc.getPageCount(),
      bytes: pdfBytes.length,
    };
    return res;
  }
}

const tool: FileToolModule = { meta, run };
export default tool;
