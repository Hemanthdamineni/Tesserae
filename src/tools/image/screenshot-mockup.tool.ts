import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { canvasFor, context2d, decodeImage } from '@/lib/image';
import { meta } from './screenshot-mockup.meta';
import {
  ASPECTS,
  BACKGROUNDS,
  FRAMES,
  type Background,
  type Frame,
  fitInside,
  layout,
  paintBackground,
  paintFrame,
  roundedPath,
  targetSize,
} from './screenshot-mockup.core';

const MAX_EDGE = 2400;
type Box = { x: number; y: number; width: number; height: number };
const CODE_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  const v = String(value);
  if (!(allowed as readonly string[]).includes(v)) {
    throw new ToolError(`Unknown ${label} "${v}".`, `Use one of: ${allowed.join(', ')}.`);
  }
  return v as T;
}

/** Render pasted text or code as an image sized to its longest line. */
function textCard(text: string): OffscreenCanvas {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').slice(0, 200);
  const longest = lines.reduce((max, line) => Math.max(max, line.length), 1);
  const fontSize = Math.max(18, Math.min(44, Math.round(1400 / Math.max(24, longest))));
  const lineHeight = Math.round(fontSize * 1.55);
  const charWidth = fontSize * 0.6;
  const width = Math.min(
    MAX_EDGE,
    Math.round(Math.max(480, Math.min(longest, 160) * charWidth + fontSize * 4)),
  );
  const height = Math.min(MAX_EDGE, Math.round(lineHeight * lines.length + fontSize * 4));
  const canvas = canvasFor(width, height);
  const ctx = context2d(canvas);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `${fontSize}px ${CODE_FONT}`;
  ctx.textBaseline = 'top';
  lines.forEach((line, index) => {
    ctx.fillText(line, fontSize * 1.5, fontSize * 1.5 + index * lineHeight);
  });
  return canvas;
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  const frame = oneOf<Frame>(o.frame, FRAMES, 'frame');
  const background = oneOf<Background>(o.background, BACKGROUNDS, 'background');
  const aspect = oneOf(o.aspect, ASPECTS, 'aspect');
  const format = oneOf(o.format, ['png', 'webp'] as const, 'format');
  const text = (input.text ?? '').trim();
  if (!input.files.length && !text) {
    throw new ToolError('Drop a screenshot, or paste text to frame.', 'Either one works.');
  }
  input.signal?.throwIfAborted?.();
  input.onProgress?.(0.1, 'Reading source');

  let source: ImageBitmap | null = null;
  const card = !input.files.length ? textCard(text) : null;
  try {
    if (!card) {
      const file = input.files[0]!;
      if (file.type && !/^image\/(png|jpeg|webp)$/.test(file.type)) {
        throw new ToolError(`${file.name} is not a PNG, JPEG or WebP image.`, 'Convert it first.');
      }
      source = await decodeImage(file);
    }
    const subject = card
      ? {
          width: card.width,
          height: card.height,
          draw: (ctx: OffscreenCanvasRenderingContext2D, at: Box) =>
            ctx.drawImage(card, at.x, at.y, at.width, at.height),
        }
      : {
          width: source!.width,
          height: source!.height,
          draw: (ctx: OffscreenCanvasRenderingContext2D, at: Box) =>
            ctx.drawImage(source!, at.x, at.y, at.width, at.height),
        };

    const canvas = targetSize(aspect, subject, MAX_EDGE);
    const layoutInfo = layout({ aspect, frame, padding: Number(o.padding) }, canvas);
    const radius = Number(o.radius);

    input.onProgress?.(0.4, 'Drawing frame');
    const out = canvasFor(canvas.width, canvas.height);
    const ctx = context2d(out);
    paintBackground(ctx, background, canvas.width, canvas.height);
    paintFrame(ctx, layoutInfo, {
      frame,
      radius,
      shadow: Boolean(o.shadow),
      title: String(o.title),
      background,
    });

    input.onProgress?.(0.7, 'Placing screenshot');
    const inner = fitInside(subject.width, subject.height, layoutInfo.content);
    ctx.save();
    roundedPath(
      ctx,
      inner.x,
      inner.y,
      inner.width,
      inner.height,
      Math.max(0, radius - layoutInfo.titleBarHeight * 0.2),
    );
    ctx.clip();
    subject.draw(ctx, inner);
    ctx.restore();

    input.onProgress?.(0.9, 'Encoding');
    const type = format === 'webp' ? 'image/webp' : 'image/png';
    const blob = await out.convertToBlob({ type, quality: format === 'webp' ? 0.92 : undefined });
    return {
      outputs: [{ filename: `mockup-${canvas.width}x${canvas.height}.${format}`, blob }],
      notes: [
        'The frame and background are painted into the export; nothing links back to this page.',
      ],
      stats: { width: canvas.width, height: canvas.height, frame, background },
    };
  } finally {
    source?.close();
    input.onProgress?.(1, 'Done');
  }
}

const tool: FileToolModule = { meta, run };
export default tool;
