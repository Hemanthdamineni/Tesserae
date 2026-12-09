import { zipSync } from 'fflate';
import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { canvasFor, context2d, decodeImage } from '@/lib/image';
import { meta } from './favicon-generator.meta';
import {
  ICO_SIZES,
  PNG_SIZES,
  buildIco,
  centerCrop,
  monogramSvg,
  squareSide,
  webManifest,
} from './favicon-generator.core';

/** Draw the SVG source through an <img> so the browser rasterizes it. */
async function rasterize(svg: string): Promise<ImageBitmap> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new ToolError('The icon could not be drawn.', 'Try a simpler character.'));
      image.src = url;
    });
    return await createImageBitmap(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pngAt(source: ImageBitmap, size: number): Promise<Uint8Array> {
  const canvas = canvasFor(size, size);
  const ctx = context2d(canvas);
  const crop = centerCrop(source.width, source.height, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, crop.x, crop.y, crop.side, crop.side, 0, 0, size, size);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const text = (input.text ?? '').trim();
  if (!input.files.length && !text) {
    throw new ToolError(
      'Upload an image, or type a letter or emoji.',
      'A single character is enough.',
    );
  }
  input.signal?.throwIfAborted?.();
  input.onProgress?.(0.05, 'Preparing icon');

  const svg = text
    ? monogramSvg({
        text,
        background: String(o.background),
        foreground: String(o.foreground),
        rounded: String(o.shape) !== 'square',
      })
    : null;

  let source: ImageBitmap | null = null;
  try {
    if (!svg) {
      const file = input.files[0]!;
      if (file.type && !/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) {
        throw new ToolError(`${file.name} is not a PNG, JPEG, WebP or SVG image.`);
      }
      source = await decodeImage(file);
    } else {
      source = await rasterize(svg);
    }
    const side = squareSide(source.width, source.height);
    input.onProgress?.(0.15, 'Rendering sizes');

    const files: Record<string, [Uint8Array, { level: 6 }]> = {};
    const icoImages: { width: number; height: number; png: Uint8Array }[] = [];
    for (const size of PNG_SIZES) {
      input.signal?.throwIfAborted?.();
      const name = size === 180 ? 'apple-touch-icon.png' : `favicon-${size}x${size}.png`;
      const png = await pngAt(source, Math.min(size, Math.max(16, side)));
      files[name] = [png, { level: 6 }];
      if ((ICO_SIZES as readonly number[]).includes(size)) {
        icoImages.push({ width: size, height: size, png });
      }
      input.onProgress?.(0.15 + (0.7 * PNG_SIZES.indexOf(size)) / PNG_SIZES.length, `${size} px`);
    }

    const ico = buildIco(icoImages);
    files['favicon.ico'] = [ico, { level: 6 }];
    files['favicon.svg'] = [
      new TextEncoder().encode(
        svg ??
          `<!-- Replace with your own vector source; the PNGs and ICO in this set were rasterized from "${input.files[0]!.name}". -->\n`,
      ),
      { level: 6 },
    ];
    files['site.webmanifest'] = [
      new TextEncoder().encode(webManifest(String(o.siteName))),
      { level: 6 },
    ];

    input.onProgress?.(0.95, 'Zipping');
    const blob = new Blob([zipSync(files)], { type: 'application/zip' });
    const outputs: OutputFile[] = [{ filename: 'favicons.zip', blob }];
    const notes = [
      'favicon.ico must sit in the site root. The manifest names the PNGs at /android-chrome-192x192.png and /android-chrome-512x512.png: rename the files to match, or edit the manifest paths.',
      'Link them with <link rel="icon" href="/favicon.ico" sizes="any">, <link rel="icon" type="image/svg+xml" href="/favicon.svg"> and <link rel="apple-touch-icon" href="/apple-touch-icon.png">.',
    ];
    if (!svg)
      notes.push(
        'The favicon.svg in this ZIP is a placeholder comment; supply a vector version if you want one.',
      );
    return {
      outputs,
      notes,
      stats: {
        source: svg ? 'text' : 'image',
        sizes: `${ICO_SIZES.join(', ')} in ICO`,
        zipBytes: blob.size,
      },
    };
  } finally {
    source?.close();
    input.onProgress?.(1, 'Done');
  }
}

const tool: FileToolModule = { meta, run };
export default tool;
