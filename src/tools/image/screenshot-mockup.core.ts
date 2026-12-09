/**
 * Layout geometry and drawing helpers for the Screenshot Mockup tool.
 *
 * Everything here is arithmetic plus canvas drawing subroutines: no decode,
 * no encode, no DOM. The tests exercise the geometry directly.
 */
import { ToolError } from '@/lib/types';

export const ASPECTS = ['auto', '16:9', '1200x630', '1:1'] as const;
export const FRAMES = ['macos', 'browser', 'minimal', 'none'] as const;
export const BACKGROUNDS = ['aurora', 'sunset', 'ocean', 'mono', 'dark', 'solid'] as const;

export type Frame = (typeof FRAMES)[number];
export type Background = (typeof BACKGROUNDS)[number];

/** Two-stop gradient per preset; `solid` is painted as one colour. */
export const GRADIENTS: Record<Background, [string, string]> = {
  aurora: ['#6366f1', '#22d3ee'],
  sunset: ['#f97316', '#db2777'],
  ocean: ['#0ea5e9', '#1e3a8a'],
  mono: ['#f4f4f5', '#a1a1aa'],
  dark: ['#18181b', '#3f3f46'],
  solid: ['#e5e7eb', '#e5e7eb'],
};

export interface MockupOptions {
  aspect: string;
  frame: Frame;
  background: Background;
  padding: number;
  radius: number;
  shadow: boolean;
  title: string;
}

export interface Layout {
  width: number;
  height: number;
  /** Frame rectangle inside the padded canvas. */
  frame: { x: number; y: number; width: number; height: number };
  /** Inner content rectangle, below the title bar. */
  content: { x: number; y: number; width: number; height: number };
  titleBarHeight: number;
}

/** Parsed target canvas size for `auto` (the screenshot's own ratio) or a fixed ratio. */
export function targetSize(
  aspect: string,
  source: { width: number; height: number },
  maxEdge = 2400,
): { width: number; height: number } {
  const sourceRatio = source.width / Math.max(1, source.height);
  let ratio: number;
  switch (aspect) {
    case 'auto':
      ratio = sourceRatio;
      break;
    case '16:9':
      ratio = 16 / 9;
      break;
    case '1200x630':
      ratio = 1200 / 630;
      break;
    case '1:1':
      ratio = 1;
      break;
    default:
      throw new ToolError(`Unknown aspect "${aspect}".`, `Use one of: ${ASPECTS.join(', ')}.`);
  }
  // Fit inside maxEdge on the longer side, then round.
  const width = ratio >= 1 ? maxEdge : Math.round(maxEdge * ratio);
  const height = ratio >= 1 ? Math.round(maxEdge / ratio) : maxEdge;
  return { width, height };
}

/**
 * Place the frame inside the canvas: uniform padding on all sides, the frame
 * filling the rest at the canvas ratio, a title bar on framed variants.
 */
export function layout(
  options: Pick<MockupOptions, 'aspect' | 'frame' | 'padding'>,
  canvas: { width: number; height: number },
): Layout {
  // Padding is a percentage of the shorter side so it stays uniform on tall canvases.
  const pad = Math.round(
    (Math.min(canvas.width, canvas.height) * clamp(options.padding, 0, 20)) / 100,
  );
  const x = pad;
  const y = pad;
  const width = canvas.width - pad * 2;
  const height = canvas.height - pad * 2;
  if (width < 40 || height < 40) {
    throw new ToolError('Padding is too large for this canvas.', 'Lower the padding percentage.');
  }
  const titleBarHeight = options.frame === 'none' ? 0 : Math.round(Math.min(width, height) * 0.055);
  return {
    width: canvas.width,
    height: canvas.height,
    frame: { x, y, width, height },
    content: { x, y: y + titleBarHeight, width, height: height - titleBarHeight },
    titleBarHeight,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

/** Rounded-rectangle path helper shared by the frame chrome and the content clip. */
export function roundedPath(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/** Paint the background preset (linear gradient across the canvas, or one colour). */
export function paintBackground(
  ctx: OffscreenCanvasRenderingContext2D,
  background: Background,
  width: number,
  height: number,
): void {
  const [from, to] = GRADIENTS[background] ?? GRADIENTS.aurora;
  if (from === to) {
    ctx.fillStyle = from;
  } else {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);
}

/** Draw the window chrome (shadow, body, title bar, traffic lights). */
export function paintFrame(
  ctx: OffscreenCanvasRenderingContext2D,
  frame: Layout,
  options: Pick<MockupOptions, 'frame' | 'radius' | 'shadow' | 'title' | 'background'>,
): void {
  const { x, y, width, height } = frame.frame;
  const radius = clamp(options.radius, 0, 80);
  if (options.shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = Math.round(Math.min(width, height) * 0.06);
    ctx.shadowOffsetY = Math.round(Math.min(width, height) * 0.02);
    roundedPath(ctx, x, y, width, height, radius);
    ctx.fillStyle = options.background === 'dark' ? '#27272a' : '#ffffff';
    ctx.fill();
    ctx.restore();
  }
  roundedPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = options.frame === 'macos' ? '#d4d4d8' : '#f4f4f5';
  ctx.fill();

  const bar = frame.titleBarHeight;
  if (bar === 0) return;
  if (options.frame === 'macos') {
    const lightRadius = bar * 0.14;
    const lightY = y + bar / 2;
    ['#ff5f57', '#febc2e', '#28c840'].forEach((colour, index) => {
      ctx.beginPath();
      ctx.fillStyle = colour;
      ctx.arc(x + bar * (0.75 + index * 0.8), lightY, lightRadius, 0, Math.PI * 2);
      ctx.fill();
    });
    return;
  }
  if (options.frame === 'browser') {
    ctx.fillStyle = '#e4e4e7';
    ctx.fillRect(x, y, width, bar);
    const pill = { x: x + width * 0.05, y: y + bar * 0.22, w: width * 0.4, h: bar * 0.56 };
    roundedPath(ctx, pill.x, pill.y, pill.w, pill.h, pill.h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#52525b';
    ctx.font = `${Math.round(bar * 0.32)}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.beginPath();
    ctx.rect(pill.x, pill.y, pill.w, pill.h);
    ctx.clip();
    ctx.fillText(options.title.trim() || 'example.com', pill.x + pill.h * 0.5, pill.y + pill.h / 2);
    ctx.restore();
  }
}

/** Fit a source of `width × height` inside `box`, centred (contain, never crop). */
export function fitInside(
  width: number,
  height: number,
  box: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  // Never upscale: a small subject keeps its pixels instead of being blurred.
  const scale = Math.min(1, box.width / Math.max(1, width), box.height / Math.max(1, height));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  return {
    x: Math.round((box.width - w) / 2),
    y: Math.round((box.height - h) / 2),
    width: w,
    height: h,
  };
}
