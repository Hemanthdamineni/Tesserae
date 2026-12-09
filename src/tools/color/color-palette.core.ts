/**
 * Colour harmony and image colour extraction for the Color Palette tool.
 *
 * Pure arithmetic over HSL and RGB triples plus a bucketed histogram of image
 * pixels: no canvas, no encode. The tool decodes and samples, then hands the
 * pixel array here.
 */
import { ToolError } from '@/lib/types';

export const SCHEMES = [
  'complementary',
  'analogous',
  'triadic',
  'tetradic',
  'shades',
  'tailwind',
] as const;
export type Scheme = (typeof SCHEMES)[number];
export const MAX_EXTRACTED = 8;

export interface Rgb {
  r: number;
  g: number;
  b: number;
}
export interface Hsl {
  h: number;
  s: number;
  l: number;
}
export interface PaletteColor {
  hex: string;
  name: string;
}

const NAMED: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  lime: '#00ff00',
  navy: '#000080',
  teal: '#008080',
  aqua: '#00ffff',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  maroon: '#800000',
  olive: '#808000',
  pink: '#ffc0cb',
  gold: '#ffd700',
  indigo: '#4b0082',
  violet: '#ee82ee',
  crimson: '#dc143c',
  coral: '#ff7f50',
  salmon: '#fa8072',
  khaki: '#f0e68c',
  turquoise: '#40e0d0',
  tan: '#d2b48c',
  tomato: '#ff6347',
  steelblue: '#4682b4',
  rebeccapurple: '#663399',
};

const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

/** Dotted hex `#rrggbb` for a triple. */
export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => clampByte(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Parse `#rgb`, `#rrggbb` or a known CSS colour name; `undefined` when unreadable. */
export function parseColor(input: string): Rgb | undefined {
  let value = input.trim().toLowerCase();
  if (value in NAMED) value = NAMED[value]!;
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value);
  if (!match) return undefined;
  const hex = match[1]!.length === 3 ? [...match[1]!].map((c) => c + c).join('') : match[1]!;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  const [r, g, b] =
    hn < 60
      ? [c, x, 0]
      : hn < 120
        ? [x, c, 0]
        : hn < 180
          ? [0, c, x]
          : hn < 240
            ? [0, x, c]
            : hn < 300
              ? [x, 0, c]
              : [c, 0, x];
  return {
    r: clampByte((r! + m) * 255),
    g: clampByte((g! + m) * 255),
    b: clampByte((b! + m) * 255),
  };
}

const shiftHue = (base: Hsl, degrees: number, label: string): PaletteColor => {
  const hex = toHex(hslToRgb({ ...base, h: base.h + degrees }));
  return { hex, name: `${label} ${hex}` };
};

const withLightness = (base: Hsl, lightness: number, label: string): PaletteColor => {
  const hex = toHex(hslToRgb({ ...base, l: lightness }));
  return { hex, name: `${label} ${hex}` };
};

/** Hue rotation, a lightness ramp, or the Tailwind 50–950 scale. */
export function harmonies(base: Hsl, scheme: Scheme): PaletteColor[] {
  switch (scheme) {
    case 'complementary':
      return [withLightness(base, base.l, 'base'), shiftHue(base, 180, 'complement')];
    case 'analogous':
      return [
        shiftHue(base, -60, 'analogous -60'),
        shiftHue(base, -30, 'analogous -30'),
        withLightness(base, base.l, 'base'),
        shiftHue(base, 30, 'analogous +30'),
        shiftHue(base, 60, 'analogous +60'),
      ];
    case 'triadic':
      return [
        withLightness(base, base.l, 'base'),
        shiftHue(base, 120, 'triad +120'),
        shiftHue(base, 240, 'triad +240'),
      ];
    case 'tetradic':
      return [
        withLightness(base, base.l, 'base'),
        shiftHue(base, 90, 'tetrad +90'),
        shiftHue(base, 180, 'tetrad +180'),
        shiftHue(base, 270, 'tetrad +270'),
      ];
    case 'shades':
      return [95, 80, 65, 50, 35, 20, 10].map((l) => withLightness(base, l, `shade ${l}`));
    case 'tailwind': {
      const steps: [string, number, number][] = [
        ['50', 97, 0.9],
        ['100', 94, 0.85],
        ['200', 86, 0.7],
        ['300', 76, 0.5],
        ['400', 66, 0.2],
        ['500', base.l, 0],
        ['600', 42, -0.2],
        ['700', 34, -0.3],
        ['800', 26, -0.4],
        ['900', 19, -0.5],
        ['950', 12, -0.6],
      ];
      const saturation = Math.max(12, Math.min(100, base.s));
      return steps.map(([name, lightness, satFactor]) => {
        const s = Math.max(0, Math.min(100, saturation + satFactor * 100));
        const hex = toHex(hslToRgb({ h: base.h, s, l: lightness }));
        return { hex, name: `${name} ${hex}` };
      });
    }
    default:
      throw new ToolError(`Unknown scheme "${scheme}".`, `Use one of: ${SCHEMES.join(', ')}.`);
  }
}

/**
 * Dominant colours from RGBA pixels: count 5-bit-per-channel buckets, ignore
 * near-transparent pixels, then report the fullest buckets in visit order.
 */
export function dominantColors(pixels: Uint8ClampedArray, max = MAX_EXTRACTED): PaletteColor[] {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    if ((pixels[i + 3] ?? 255) < 128) continue;
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }
  return [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, max)
    .map((bucket, index) => {
      const hex = toHex({
        r: bucket.r / bucket.count,
        g: bucket.g / bucket.count,
        b: bucket.b / bucket.count,
      });
      return { hex, name: `dominant ${index + 1} ${hex}` };
    });
}

/** CSS custom properties, one per colour. */
export function paletteCss(colors: string[], prefix = 'palette'): string {
  const body = colors.map((hex, index) => `  --${prefix}-${index + 1}: ${hex};`).join('\n');
  return `:root {\n${body}\n}\n`;
}

/** JSON array of `{ hex, name }`. */
export function paletteJson(colors: PaletteColor[]): string {
  return `${JSON.stringify(colors, null, 2)}\n`;
}
