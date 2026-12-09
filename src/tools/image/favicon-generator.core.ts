/**
 * Pure helpers for the favicon generator: the ICO container, the SVG source,
 * the web manifest and the source-image measurement.
 *
 * No canvas or DOM here, so the tests can check the binary layout directly.
 */
import { ToolError } from '@/lib/types';

/** Sizes written as PNG members into the ICO (16 and 32 are what tabs and taskbars read). */
export const ICO_SIZES = [16, 32, 48] as const;
/** PNG sizes written as separate files. */
export const PNG_SIZES = [16, 32, 48, 180, 192, 512] as const;

/**
 * Build a multi-image ICO: a 6-byte directory header, a 16-byte directory
 * entry per image, then the image payloads. A dimension of 256 is stored as 0
 * (the format has one byte per side); every size here stays below that.
 */
export function buildIco(images: { width: number; height: number; png: Uint8Array }[]): Uint8Array {
  if (!images.length) throw new ToolError('An ICO needs at least one image.');
  const header = 6 + images.length * 16;
  const total = header + images.reduce((sum, image) => sum + image.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type: icon
  view.setUint16(4, images.length, true);
  let offset = header;
  images.forEach((image, index) => {
    if (image.width > 256 || image.height > 256) {
      throw new ToolError(`ICO images cannot exceed 256 px (got ${image.width}×${image.height}).`);
    }
    const entry = 6 + index * 16;
    out[entry] = image.width === 256 ? 0 : image.width;
    out[entry + 1] = image.height === 256 ? 0 : image.height;
    out[entry + 2] = 0; // palette colours
    out[entry + 3] = 0; // reserved
    view.setUint16(entry + 4, 1, true); // colour planes
    view.setUint16(entry + 6, 32, true); // bits per pixel
    view.setUint32(entry + 8, image.png.length, true);
    view.setUint32(entry + 12, offset, true);
    out.set(image.png, offset);
    offset += image.png.length;
  });
  return out;
}

/** Read back the directory of an ICO produced by {@link buildIco} (used by the tests). */
export function readIcoDirectory(ico: Uint8Array) {
  const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);
  const count = view.getUint16(4, true);
  return Array.from({ length: count }, (_, index) => {
    const entry = 6 + index * 16;
    return {
      width: ico[entry] || 256,
      height: ico[entry + 1] || 256,
      bytes: view.getUint32(entry + 8, true),
      offset: view.getUint32(entry + 12, true),
    };
  });
}

/** Escape text for XML/SVG content and attribute values. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface MonogramOptions {
  text: string;
  background: string;
  foreground: string;
  rounded: boolean;
  /** Font stack for the glyph. */
  font?: string;
}

/** First glyph of the text, uppercased; at most two characters are used. */
export function monogram(text: string, upperCase = true): string {
  const cleaned = [...text.trim()].filter((c) => !/\s/u.test(c));
  // One emoji is two UTF-16 units but one code point, so slice by code point.
  const glyph = cleaned
    .slice(0, /^\p{Extended_Pictographic}/u.test(cleaned[0] ?? '') ? 1 : 2)
    .join('');
  return upperCase ? glyph.toUpperCase() : glyph;
}

/** An SVG favicon that scales to any size: a rounded square with centered text. */
export function monogramSvg({
  text,
  background,
  foreground,
  rounded,
  font,
}: MonogramOptions): string {
  // An emoji has no case; a letter or monogram is shown upper-cased.
  const glyph = monogram(text, false);
  if (!glyph) throw new ToolError('Enter a letter, an emoji or a short monogram.');
  const label = escapeXml(glyph);
  const family = escapeXml(font ?? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif');
  const shape = rounded
    ? '<rect width="512" height="512" rx="112" fill="' + escapeXml(background) + '"/>'
    : '<rect width="512" height="512" fill="' + escapeXml(background) + '"/>';
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="' +
      escapeXml(text.trim()) +
      '">',
    `  ${shape}`,
    `  <text x="256" y="256" fill="${escapeXml(foreground)}" font-family="${family}" font-size="${
      glyph.length > 1 ? 240 : 320
    }" font-weight="700" text-anchor="middle" dominant-baseline="central">${label}</text>`,
    '</svg>',
    '',
  ].join('\n');
}

/** The `site.webmanifest` that points at the generated files. */
export function webManifest(name: string): string {
  const app = name.trim() || 'App';
  return (
    JSON.stringify(
      {
        name: app,
        short_name: app.slice(0, 12),
        icons: [
          { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
      },
      null,
      2,
    ) + '\n'
  );
}

/**
 * Side of the square canvas the source image is cropped to. Rules:
 * cover the square, never upscale past the source's own edge, clamp to 16–512.
 */
export function squareSide(width: number, height: number, largest = 512): number {
  if (width <= 0 || height <= 0) throw new ToolError('That image has no pixels.');
  return Math.max(16, Math.min(largest, Math.round(Math.min(width, height))));
}

/**
 * Center-crop box that turns `width × height` into a square of `side`. The box
 * never leaves the source, so a side of 512 on a 300×800 image crops 300 square
 * pixels instead of scaling past the available height.
 */
export function centerCrop(width: number, height: number, side: number) {
  const box = Math.min(side, width, height);
  return {
    x: Math.round((width - box) / 2),
    y: Math.round((height - box) / 2),
    side: box,
  };
}
