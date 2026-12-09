import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './color-palette.tool';
import {
  dominantColors,
  harmonies,
  hslToRgb,
  paletteCss,
  paletteJson,
  parseColor,
  rgbToHsl,
  toHex,
} from './color-palette.core';

const run = async (options: Record<string, string | number> = {}, text = '', files: File[] = []) =>
  (await tool.run({ text, files, options })) as {
    outputs: { filename: string; blob: Blob }[];
    report?: { output: string; render?: string };
    stats: Record<string, string | number>;
  };
const hexes = async (text: string, options: Record<string, string | number> = {}) =>
  JSON.parse((await run(options, text)).report!.output) as string[];

describe('color-palette core', () => {
  it('parses hex, short hex and names', () => {
    expect(parseColor('#3b82f6')).toEqual({ r: 59, g: 130, b: 246 });
    expect(parseColor('#f00')).toEqual({ r: 255, g: 0, b: 0 });
    expect(parseColor('teal')).toEqual({ r: 0, g: 128, b: 128 });
    expect(parseColor('not-a-colour')).toBeUndefined();
    expect(parseColor('#12345')).toBeUndefined();
  });

  it('round-trips RGB through HSL', () => {
    for (const hex of ['#3b82f6', '#000000', '#ffffff', '#ef4444', '#7fff00']) {
      const rgb = parseColor(hex)!;
      expect(toHex(hslToRgb(rgbToHsl(rgb)))).toBe(hex);
    }
    expect(rgbToHsl({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, l: 0 });
  });

  it('builds each harmony', () => {
    const base = rgbToHsl(parseColor('#3b82f6')!);
    expect(harmonies(base, 'complementary').map((c) => c.hex)).toHaveLength(2);
    expect(harmonies(base, 'complementary')[0]!.hex).toBe('#3b82f6');
    expect(harmonies(base, 'analogous')).toHaveLength(5);
    expect(harmonies(base, 'triadic')).toHaveLength(3);
    expect(harmonies(base, 'tetradic')).toHaveLength(4);
    const shades = harmonies(base, 'shades').map((c) => c.hex);
    expect(shades).toHaveLength(7);
    // Lightest first, darkest last.
    const lightness = shades.map((hex) => rgbToHsl(parseColor(hex)!).l);
    expect(lightness).toEqual([...lightness].sort((a, b) => b - a));
  });

  it('keeps the base hue across the Tailwind scale', () => {
    const tailwind = harmonies(rgbToHsl(parseColor('#10b981')!), 'tailwind');
    expect(tailwind.map((c) => c.name.split(' ')[0])).toEqual([
      '50',
      '100',
      '200',
      '300',
      '400',
      '500',
      '600',
      '700',
      '800',
      '900',
      '950',
    ]);
    expect(tailwind[5]!.hex).toBe('#10b981');
    expect(tailwind[0]!.hex).not.toBe(tailwind[10]!.hex);
  });

  it('throws on an unknown scheme', () => {
    expect(() => harmonies({ h: 0, s: 50, l: 50 }, 'split' as never)).toThrow(ToolError);
  });

  it('counts dominant colours and skips transparent pixels', () => {
    const pixels = new Uint8ClampedArray([
      255, 0, 0, 255, 254, 0, 0, 255, 0, 0, 255, 255, 0, 255, 0, 10,
    ]);
    const colors = dominantColors(pixels, 2);
    expect(colors).toHaveLength(2);
    expect(colors[0]!.hex).toBe('#ff0000');
    expect(colors[0]!.name).toBe('dominant 1 #ff0000');
    expect(colors[1]!.hex).toBe('#0000ff');
    expect(dominantColors(new Uint8ClampedArray([1, 2, 3, 0]))).toEqual([]);
  });

  it('serialises CSS and JSON', () => {
    expect(paletteCss(['#111111', '#222222'])).toBe(
      ':root {\n  --palette-1: #111111;\n  --palette-2: #222222;\n}\n',
    );
    expect(paletteCss(['#111111'], 'brand')).toContain('--brand-1: #111111;');
    expect(JSON.parse(paletteJson([{ hex: '#111111', name: 'x' }]))).toEqual([
      { hex: '#111111', name: 'x' },
    ]);
  });
});

describe('color-palette run', () => {
  it('returns a palette, a colours report and two files for a typed colour', async () => {
    const result = await run({ scheme: 'complementary' }, '#ef4444');
    expect(result.report).toMatchObject({ render: 'colors' });
    expect(JSON.parse(result.report!.output)).toHaveLength(2);
    expect(result.outputs.map((o) => o.filename)).toEqual(['palette.css', 'palette.json']);
    expect(result.stats).toEqual({ colours: 2, source: 'colour' });
    expect(await result.outputs[0]!.blob.text()).toContain('--palette-1: #ef4444;');
  });

  it('honours the CSS prefix and the scheme option', async () => {
    const result = await run({ scheme: 'triadic', cssPrefix: 'brand' }, '#10b981');
    expect(await result.outputs[0]!.blob.text()).toContain('--brand-1: #10b981;');
    expect(await hexes('teal', { scheme: 'triadic' })).toHaveLength(3);
  });

  it('rejects an unreadable colour and an unknown scheme', async () => {
    await expect(run({}, 'zzz')).rejects.toBeInstanceOf(ToolError);
    await expect(run({ scheme: 'split' }, '#fff')).rejects.toBeInstanceOf(ToolError);
  });

  it('rejects empty input and a bad image count', async () => {
    await expect(run()).rejects.toBeInstanceOf(ToolError);
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await expect(run({ count: 1 }, '', [file])).rejects.toBeInstanceOf(ToolError);
    const gif = new File(['x'], 'a.gif', { type: 'image/gif' });
    await expect(run({ count: 4 }, '', [gif])).rejects.toThrow(/not a PNG/);
  });
});
