import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './favicon-generator.tool';
import {
  ICO_SIZES,
  PNG_SIZES,
  buildIco,
  centerCrop,
  escapeXml,
  monogram,
  monogramSvg,
  readIcoDirectory,
  squareSide,
  webManifest,
} from './favicon-generator.core';

/** A minimal PNG payload: only the signature matters for the container tests. */
const png = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n]);

describe('favicon-generator core', () => {
  it('writes a valid multi-image ICO directory', () => {
    const images = [16, 32, 48].map((size) => ({ width: size, height: size, png: png(size) }));
    const ico = buildIco(images);
    expect(Array.from(ico.slice(0, 6))).toEqual([0, 0, 1, 0, 3, 0]);
    const directory = readIcoDirectory(ico);
    expect(directory.map((e) => e.width)).toEqual([16, 32, 48]);
    expect(directory.map((e) => e.height)).toEqual([16, 32, 48]);
    expect(directory.map((e) => e.bytes)).toEqual([9, 9, 9]);
    // Payloads follow the directory in order and end exactly at the last byte.
    expect(directory[0]!.offset).toBe(6 + 3 * 16);
    expect(directory[1]!.offset).toBe(directory[0]!.offset + 9);
    expect(directory[2]!.offset + directory[2]!.bytes).toBe(ico.length);
    expect(ico.slice(directory[1]!.offset, directory[1]!.offset + 4)).toEqual(png(32).slice(0, 4));
  });

  it('rejects an empty ICO and images too wide for the format', () => {
    expect(() => buildIco([])).toThrow(ToolError);
    expect(() => buildIco([{ width: 512, height: 512, png: png(1) }])).toThrow(/256 px/);
  });

  it('stores 256 as 0', () => {
    const ico = buildIco([{ width: 256, height: 256, png: png(1) }]);
    expect([ico[6], ico[7]]).toEqual([0, 0]);
    expect(readIcoDirectory(ico)[0]!.width).toBe(256);
  });

  it('declares the ICO and PNG size ladders the tool writes', () => {
    expect([...ICO_SIZES]).toEqual([16, 32, 48]);
    expect([...PNG_SIZES]).toEqual([16, 32, 48, 180, 192, 512]);
  });

  it('builds a rounded or square monogram SVG', () => {
    const rounded = monogramSvg({
      text: 'TC',
      background: '#2563eb',
      foreground: '#fff',
      rounded: true,
    });
    expect(rounded).toContain('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"');
    expect(rounded).toContain('rx="112"');
    expect(rounded).toContain('>TC</text>');
    expect(rounded).toContain('font-size="240"');
    const square = monogramSvg({
      text: 'A',
      background: 'red',
      foreground: 'black',
      rounded: false,
    });
    expect(square).not.toContain('rx=');
    expect(square).toContain('font-size="320"');
  });

  it('escapes text that reaches XML', () => {
    expect(escapeXml('a<b>&"c"')).toBe('a&lt;b&gt;&amp;&quot;c&quot;');
    expect(
      monogramSvg({ text: '<&', background: '#000', foreground: '#fff', rounded: true }),
    ).toContain('&lt;&amp;');
    expect(() =>
      monogramSvg({ text: '   ', background: '#000', foreground: '#fff', rounded: true }),
    ).toThrow(ToolError);
  });

  it('keeps one code point for an emoji and two for letters', () => {
    expect(monogram('⚡')).toBe('⚡');
    expect(monogram(' tc ')).toBe('TC');
    expect(
      monogramSvg({ text: 'br', background: '#000', foreground: '#fff', rounded: true }),
    ).toContain('>br</text>');
    expect(monogram('A B')).toBe('AB');
  });

  it('writes a manifest that names the generated PNGs', () => {
    const manifest = JSON.parse(webManifest('Tesserae'));
    expect(manifest.name).toBe('Tesserae');
    expect(manifest.short_name).toBe('Tesserae');
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([
      '/android-chrome-192x192.png',
      '/android-chrome-512x512.png',
    ]);
    expect(JSON.parse(webManifest('   ')).name).toBe('App');
    expect(JSON.parse(webManifest('A very long site name here')).short_name).toHaveLength(12);
  });

  it('center-crops without leaving the source', () => {
    expect(centerCrop(1024, 512, 512)).toEqual({ x: 256, y: 0, side: 512 });
    expect(centerCrop(300, 800, 512)).toEqual({ x: 0, y: 250, side: 300 });
    expect(squareSide(1024, 768)).toBe(512);
    expect(squareSide(40, 40)).toBe(40);
    expect(squareSide(4, 4)).toBe(16);
    expect(() => squareSide(0, 10)).toThrow(ToolError);
  });
});

describe('favicon-generator run', () => {
  it('rejects an empty input with a hint', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toBeInstanceOf(ToolError);
  });

  it('rejects a file that is not an accepted image type', async () => {
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' });
    await expect(tool.run({ files: [file], options: {} })).rejects.toThrow(/not a PNG/);
  });
});
