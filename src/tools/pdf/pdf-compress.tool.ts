import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { formatBytes, formatPercent } from '@/lib/format';
import { unzlibSync } from 'fflate';
import { PDFDict, PDFName, PDFNumber, PDFRawStream, type PDFRef } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { abort, firstFile, loadPdfBytes, output, PDFDocument, resolve } from './shared';
import { configurePdfWorker } from './pdf-worker';
import { meta } from './pdf-compress.meta';
import {
  assertSizeWithinLimit,
  clampNumber,
  compressionOutcome,
  parseTargetSizeBytes,
  planImage,
  pruneUnreachableObjects,
  readEmbeddedImage,
  resolvePreset,
  stripDocumentMetadata,
  TARGET_TIERS,
  type CompressionPreset,
  type EmbeddedImage,
} from './pdf-compress.core';

configurePdfWorker(pdfjsLib);

/*
 * Lazy loading: this tool module is not part of any eager bundle. `registry.ts`
 * turns every `.tool.ts` into a lazy `import()` factory and the tool worker
 * awaits it only when this tool runs, so pdf-lib/fflate are only fetched when
 * the user clicks Run. No fetch/XHR/WebSocket/EventSource is used here.
 *
 * Caveat (repo-wide, pre-existing): `src/tools/pdf/*.meta.ts` (including this
 * tool's) import their credit objects from `./shared`, which statically imports
 * pdf-lib, and `*.meta.ts` files ARE eagerly bundled by the registry. That puts
 * pdf-lib into an eagerly-loaded chunk for every page. It is not introduced by
 * this tool — the fix is to move the credit constants to a pdf-lib-free module
 * and import them from the metas, which touches every PDF tool and is left to a
 * dedicated cleanup.
 */

function canReencodeImages(): boolean {
  return typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function';
}

function decodeToBitmap(
  stream: PDFRawStream,
  image: EmbeddedImage,
  target: { width: number; height: number },
): Promise<ImageBitmap> {
  if (image.filter === '/DCTDecode') {
    const blob = new Blob([stream.contents.slice()], { type: 'image/jpeg' });
    // Decode straight to the target size: full-resolution scans can be huge.
    const resized = target.width !== image.width || target.height !== image.height;
    if (resized) {
      try {
        return createImageBitmap(blob, {
          resizeWidth: target.width,
          resizeHeight: target.height,
          resizeQuality: 'high',
        });
      } catch {
        /* fall through to a plain decode below */
      }
    }
    return createImageBitmap(blob);
  }
  // FlateDecode raw samples → RGBA. Only 8-bit grey/RGB reach here (see planImage).
  const raw = unzlibSync(stream.contents);
  const pixels = image.width * image.height;
  const components = image.colorComponents;
  if ((components !== 1 && components !== 3) || raw.length < pixels * components) {
    throw new Error('unexpected raw image size');
  }
  const rgba = new Uint8ClampedArray(pixels * 4);
  for (let p = 0, src = 0, dst = 0; p < pixels; p++, src += components, dst += 4) {
    if (components === 3) {
      rgba[dst] = raw[src]!;
      rgba[dst + 1] = raw[src + 1]!;
      rgba[dst + 2] = raw[src + 2]!;
    } else {
      const grey = raw[src]!;
      rgba[dst] = grey;
      rgba[dst + 1] = grey;
      rgba[dst + 2] = grey;
    }
    rgba[dst + 3] = 255;
  }
  return createImageBitmap(new ImageData(rgba, image.width, image.height));
}

interface RecodeResult {
  stream: PDFRawStream;
  bytes: number;
}

async function recodeImage(
  stream: PDFRawStream,
  image: EmbeddedImage,
  width: number,
  height: number,
  preset: CompressionPreset,
  options?: { grayscale?: boolean; invertColors?: boolean },
): Promise<RecodeResult | null> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await decodeToBitmap(stream, image, { width, height });
    let canvas: OffscreenCanvas;
    try {
      canvas = new OffscreenCanvas(width, height);
    } catch {
      throw new ToolError(
        'Your browser could not create an offscreen canvas for image compression.',
      );
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ToolError('Your browser could not create a 2D drawing context.');
    // Flatten onto white: JPEG has no alpha channel.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    if (options?.grayscale || options?.invertColors) {
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        let r = data[i]!;
        let g = data[i + 1]!;
        let b = data[i + 2]!;
        if (options?.grayscale) {
          const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          r = gray;
          g = gray;
          b = gray;
        }
        if (options?.invertColors) {
          r = 255 - r;
          g = 255 - g;
          b = 255 - b;
        }
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: preset.quality / 100 });
    if (blob.type !== 'image/jpeg') return null;
    const jpeg = new Uint8Array(await blob.arrayBuffer());
    const forceReencode = Boolean(options?.grayscale || options?.invertColors);
    if (!forceReencode && jpeg.length >= image.encodedBytes) return null; // re-encoding this image would not help
    const dict = PDFDict.withContext(stream.dict.context);
    dict.set(PDFName.of('Type'), PDFName.of('XObject'));
    dict.set(PDFName.of('Subtype'), PDFName.of('Image'));
    dict.set(PDFName.of('Width'), PDFNumber.of(width));
    dict.set(PDFName.of('Height'), PDFNumber.of(height));
    dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
    dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
    dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
    return { stream: PDFRawStream.of(dict, jpeg), bytes: jpeg.length };
  } catch (error) {
    if (error instanceof ToolError) throw error;
    return null; // undecodable image: keep the original bytes
  } finally {
    bitmap?.close?.();
  }
}

interface ImagePassStats {
  processed: number;
  skipped: number;
  savedBytes: number;
  reasons: string[];
}

async function optimizeImages(
  doc: PDFDocument,
  preset: CompressionPreset,
  input: FileRunInput,
  options?: { grayscale?: boolean; invertColors?: boolean },
): Promise<ImagePassStats> {
  const stats: ImagePassStats = { processed: 0, skipped: 0, savedBytes: 0, reasons: [] };
  const forceReencode = Boolean(options?.grayscale || options?.invertColors);
  if (!preset.reencode && !forceReencode) return stats;

  const targets: { ref: PDFRef; stream: PDFRawStream; image: EmbeddedImage }[] = [];
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const image = readEmbeddedImage(object);
    if (image) targets.push({ ref, stream: object, image });
  }
  if (!targets.length) return stats;

  if (!canReencodeImages()) {
    stats.skipped = targets.length;
    stats.reasons.push(
      'this browser/worker has no OffscreenCanvas, so picture data was left untouched',
    );
    return stats;
  }

  for (let i = 0; i < targets.length; i++) {
    abort(input);
    const { ref, stream, image } = targets[i]!;
    const decision = planImage(image, preset, options);
    if (!decision.process) {
      stats.skipped++;
      if (!stats.reasons.includes(decision.reason)) stats.reasons.push(decision.reason);
      continue;
    }
    input.onProgress?.(
      0.1 + 0.7 * (i / targets.length),
      `Re-encoding image ${i + 1} of ${targets.length}`,
    );
    const result = await recodeImage(
      stream,
      image,
      decision.width,
      decision.height,
      preset,
      options,
    );
    if (!result) {
      stats.skipped++;
      if (!stats.reasons.includes('re-encoding would not make it smaller')) {
        stats.reasons.push('re-encoding would not make it smaller');
      }
      continue;
    }
    doc.context.assign(ref, result.stream);
    stats.processed++;
    stats.savedBytes += image.encodedBytes - result.bytes;
  }
  return stats;
}

async function rasterizePdf(
  bytes: Uint8Array,
  quality: number,
  grayscale: boolean,
  invertColors: boolean,
  input: FileRunInput,
): Promise<Uint8Array> {
  if (!canReencodeImages()) {
    throw new ToolError(
      'OffscreenCanvas is not available in this environment to rasterise PDF pages.',
    );
  }
  let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
  try {
    pdf = await pdfjsLib.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
    }).promise;
  } catch {
    throw new ToolError('Unable to load PDF for rasterization.');
  }

  const outDoc = await PDFDocument.create();
  const numPages = pdf.numPages;
  const scale = 150 / 72; // 150 DPI render

  for (let i = 1; i <= numPages; i++) {
    abort(input);
    input.onProgress?.(0.1 + (0.75 * (i - 1)) / numPages, `Rasterising page ${i} of ${numPages}`);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const width = Math.ceil(viewport.width);
    const height = Math.ceil(viewport.height);

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ToolError('Could not acquire 2D canvas context.');

    await page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    if (grayscale || invertColors) {
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;
      for (let p = 0; p < data.length; p += 4) {
        let r = data[p]!;
        let g = data[p + 1]!;
        let b = data[p + 2]!;
        if (grayscale) {
          const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          r = gray;
          g = gray;
          b = gray;
        }
        if (invertColors) {
          r = 255 - r;
          g = 255 - g;
          b = 255 - b;
        }
        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: quality / 100 });
    const jpegBytes = new Uint8Array(await blob.arrayBuffer());
    const embedded = await outDoc.embedJpg(jpegBytes);

    const originalViewport = page.getViewport({ scale: 1 });
    const outPage = outDoc.addPage([originalViewport.width, originalViewport.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: originalViewport.width,
      height: originalViewport.height,
    });
  }

  return await outDoc.save({ useObjectStreams: true });
}

async function rebuildValid(doc: PDFDocument, expectedPages: number): Promise<Uint8Array | null> {
  try {
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const check = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
    return check.getPageCount() === expectedPages ? bytes : null;
  } catch {
    return null;
  }
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolve(input, meta);
  const file = firstFile(input);
  assertSizeWithinLimit(file.size);
  input.onProgress?.(0.02, 'Reading PDF');

  const bytes = new Uint8Array(await file.arrayBuffer());
  // updateMetadata:false keeps the document's own Info dict untouched.
  const doc = await loadPdfBytes(bytes, { ignoreEncryption: false, updateMetadata: false });
  abort(input);

  const pages = doc.getPageCount();

  if (o.rasterize) {
    const quality = clampNumber(o.quality, 1, 100, 75);
    const rasterBytes = await rasterizePdf(
      bytes,
      quality,
      Boolean(o.grayscale),
      Boolean(o.invertColors),
      input,
    );
    const outcome = compressionOutcome(bytes.length, rasterBytes.length);
    const rows: string[][] = [
      ['Original size', formatBytes(bytes.length)],
      ['Compressed size', formatBytes(rasterBytes.length)],
      [
        'Saved',
        outcome.improved
          ? `${formatBytes(outcome.savedBytes)} (${formatPercent(outcome.percent)})`
          : 'none',
      ],
      ['Pages', String(pages)],
      ['Rasterised', 'Yes (all pages converted to flat bitmaps)'],
      ['Selectable text', 'Removed'],
    ];
    if (o.grayscale) rows.push(['Colour mode', 'Greyscale']);
    if (o.invertColors) rows.push(['Colour mode', 'Inverted']);
    const filename = String(o.outputName || 'rasterized.pdf');
    input.onProgress?.(1, 'Done');
    const result = output(filename, rasterBytes);
    result.report = {
      output: JSON.stringify({ headers: ['Metric', 'Value'], rows }),
      render: 'table' as const,
    };
    result.stats = {
      originalBytes: bytes.length,
      outputBytes: rasterBytes.length,
      savedBytes: outcome.improved ? outcome.savedBytes : 0,
      ratio: Math.round(outcome.ratio * 1000) / 1000,
      pages,
      imagesProcessed: pages,
      imagesSkipped: 0,
      prunedObjects: 0,
    };
    return result;
  }

  const preset = resolvePreset(o.preset, o.maxEdge, o.quality);
  if (o.stripMetadata) stripDocumentMetadata(doc);

  if (o.flatten) {
    try {
      doc.getForm().flatten();
    } catch {
      // Safe fallback if no form or unable to flatten
    }
  }

  const optArgs = {
    grayscale: Boolean(o.grayscale),
    invertColors: Boolean(o.invertColors),
  };

  let images = await optimizeImages(doc, preset, input, optArgs);
  abort(input);

  input.onProgress?.(0.9, 'Rebuilding PDF');
  let pruned = pruneUnreachableObjects(doc.context);
  let outputBytes = await rebuildValid(doc, pages);
  let fallbackNote: string | null = null;
  if (!outputBytes) {
    // A prune we made was load-bearing after all — rebuild cleanly instead.
    fallbackNote =
      'Structural cleanup was skipped because it changed the document, so a straight rebuild was used.';
    const fresh = await loadPdfBytes(bytes, { ignoreEncryption: false, updateMetadata: false });
    if (o.stripMetadata) stripDocumentMetadata(fresh);
    if (o.flatten) {
      try {
        fresh.getForm().flatten();
      } catch {
        // Safe fallback
      }
    }
    outputBytes = await rebuildValid(fresh, pages);
  }
  abort(input);

  const targetBytes = parseTargetSizeBytes(
    o.targetSize,
    o.targetBytes ? Number(o.targetBytes) * 1024 : undefined,
  );

  if (targetBytes > 0 && outputBytes && outputBytes.length > targetBytes && canReencodeImages()) {
    for (const tier of TARGET_TIERS) {
      if (outputBytes.length <= targetBytes) break;
      abort(input);
      input.onProgress?.(
        0.5,
        `Compressing to hit target size under ${formatBytes(targetBytes)}...`,
      );
      const tierDoc = await loadPdfBytes(bytes, { ignoreEncryption: false, updateMetadata: false });
      if (o.stripMetadata) stripDocumentMetadata(tierDoc);
      if (o.flatten) {
        try {
          tierDoc.getForm().flatten();
        } catch {
          // Safe fallback
        }
      }
      const tierStats = await optimizeImages(tierDoc, tier, input, {
        grayscale:
          Boolean(o.grayscale) || tier.id === 'target-minimal' || tier.id === 'target-compact',
        invertColors: Boolean(o.invertColors),
      });
      pruneUnreachableObjects(tierDoc.context);
      const tierBytes = await rebuildValid(tierDoc, pages);
      if (tierBytes && tierBytes.length < outputBytes.length) {
        outputBytes = tierBytes;
        images = tierStats;
        pruned = 0;
      }
    }
  }

  const outcome = compressionOutcome(bytes.length, outputBytes?.length ?? bytes.length);
  const rows: string[][] = [
    ['Original size', formatBytes(bytes.length)],
    ['Compressed size', formatBytes(outputBytes ? outputBytes.length : bytes.length)],
    [
      'Saved',
      outcome.improved
        ? `${formatBytes(outcome.savedBytes)} (${formatPercent(outcome.percent)})`
        : 'none',
    ],
    ['Pages', String(pages)],
    ['Images re-encoded', String(images.processed)],
    ['Images left as-is', String(images.skipped)],
    ['Unused objects removed', String(outcome.improved && !fallbackNote ? pruned : 0)],
  ];

  if (targetBytes > 0) {
    rows.push(['Target size', formatBytes(targetBytes)]);
    rows.push([
      'Target met',
      (outputBytes?.length ?? bytes.length) <= targetBytes ? 'Yes' : 'Best effort achieved',
    ]);
  }
  if (o.grayscale) rows.push(['Colour mode', 'Greyscale']);
  if (o.invertColors) rows.push(['Colour mode', 'Inverted']);
  if (o.flatten) rows.push(['Form flattened', 'Yes']);

  const report = {
    output: JSON.stringify({ headers: ['Metric', 'Value'], rows }),
    render: 'table' as const,
  };
  const stats = {
    originalBytes: bytes.length,
    outputBytes: outputBytes ? outputBytes.length : bytes.length,
    savedBytes: outcome.improved ? outcome.savedBytes : 0,
    ratio: outcome.improved ? Math.round(outcome.ratio * 1000) / 1000 : 1,
    pages,
    imagesProcessed: images.processed,
    imagesSkipped: images.skipped,
    prunedObjects: outcome.improved && !fallbackNote ? pruned : 0,
  };

  const warnings: string[] = [];
  const notes: string[] = [
    'Existing raster pictures are re-encoded and, when large, downsampled; text and vector content is rebuilt byte-for-byte by pdf-lib.',
  ];
  if (fallbackNote) notes.push(fallbackNote);
  if (images.reasons.length) notes.push(`Images left unchanged: ${images.reasons.join('; ')}.`);

  const forceTransformation = Boolean(o.grayscale || o.invertColors || o.flatten);
  if (!outputBytes || (!outcome.improved && !forceTransformation)) {
    if (!outputBytes) {
      warnings.push(
        'A valid compressed copy could not be produced, so the original file is returned unchanged.',
      );
    } else {
      warnings.push(
        'This PDF is already optimised — compressing it would not make it smaller, so the original file is returned unchanged.',
      );
    }
    input.onProgress?.(1, 'No gain');
    const result = output(file.name, bytes);
    result.report = report;
    result.notes = notes;
    result.warnings = warnings;
    result.stats = stats;
    return result;
  }

  const filename = String(o.outputName || 'compressed.pdf');
  input.onProgress?.(1, 'Done');
  const result = output(filename, outputBytes);
  result.report = report;
  result.notes = notes;
  result.stats = stats;
  return result;
}

const tool: FileToolModule = { meta, run };
export default tool;
