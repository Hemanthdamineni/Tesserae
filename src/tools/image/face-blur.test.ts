import { describe, expect, it } from 'vitest';
import { ToolError, type FileRunInput } from '@/lib/types';
import tool, {
  BOX_MARGIN,
  expandBox,
  parseMethod,
  parseStrength,
  redactFaces,
} from './face-blur.tool';

/** RGBA buffer from a flat list of red-channel values (alpha 255). */
function gray(values: number[]): Uint8ClampedArray {
  return Uint8ClampedArray.from(values.flatMap((v) => [v, v, v, 255]));
}

describe('expandBox', () => {
  it('pads every side by the margin and clamps to the image', () => {
    expect(expandBox({ x: 10, y: 20, w: 40, h: 40 }, 100, 100, 0.25)).toEqual({
      x: 0,
      y: 10,
      w: 60,
      h: 60,
    });
  });

  it('clips a box that runs past the right and bottom edges', () => {
    expect(expandBox({ x: 90, y: 90, w: 20, h: 20 }, 100, 100, 0.5)).toEqual({
      x: 80,
      y: 80,
      w: 20,
      h: 20,
    });
  });

  it('clips a negative origin to the top-left corner', () => {
    expect(expandBox({ x: -10, y: -10, w: 30, h: 30 }, 100, 100, 0)).toEqual({
      x: 0,
      y: 0,
      w: 20,
      h: 20,
    });
  });

  it('returns null for a box entirely outside the image', () => {
    expect(expandBox({ x: 200, y: 0, w: 10, h: 10 }, 100, 100)).toBeNull();
  });

  it('uses a 15% default margin', () => {
    expect(BOX_MARGIN).toBe(0.15);
    expect(expandBox({ x: 0, y: 0, w: 100, h: 100 }, 200, 200)).toEqual({
      x: 0,
      y: 0,
      w: 115,
      h: 115,
    });
  });
});

describe('parseMethod / parseStrength', () => {
  it('accepts the two documented methods', () => {
    expect(parseMethod('blur')).toBe('blur');
    expect(parseMethod('PIXELATE')).toBe('pixelate');
  });

  it('rejects an unknown method', () => {
    expect(() => parseMethod('black')).toThrow(ToolError);
  });

  it('clamps strength to 1..200 px and rounds it', () => {
    expect(parseStrength(undefined)).toBe(16);
    expect(parseStrength('0')).toBe(1);
    expect(parseStrength(500)).toBe(200);
    expect(parseStrength(7.6)).toBe(8);
    expect(parseStrength('nope')).toBe(16);
  });
});

describe('redactFaces', () => {
  it('pixelates a 2×2 RGBA buffer to one average colour', () => {
    const pixels = gray([0, 10, 20, 30]);
    const covered = redactFaces(pixels, 2, 2, [{ x: 0, y: 0, w: 2, h: 2 }], 'pixelate', 2);
    expect(covered).toBe(4);
    expect([...pixels]).toEqual([
      15, 15, 15, 255, 15, 15, 15, 255, 15, 15, 15, 255, 15, 15, 15, 255,
    ]);
  });

  it('blurs inside the box without touching pixels outside it', () => {
    const pixels = gray([0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255]);
    const before = [...pixels];
    const covered = redactFaces(pixels, 3, 4, [{ x: 0, y: 0, w: 3, h: 3 }], 'blur', 1);
    expect(covered).toBe(9);
    // The bottom row (y = 3) is outside the box and must be untouched.
    expect([...pixels.slice(3 * 3 * 4)]).toEqual(before.slice(3 * 3 * 4));
    // Row 2 starts as white but picks up the black rows above it.
    expect(pixels[2 * 3 * 4]).toBeLessThan(255);
  });
});

describe('run', () => {
  it('rejects an empty file list with a ToolError', async () => {
    await expect(tool.run({ files: [], options: {} } as FileRunInput)).rejects.toBeInstanceOf(
      ToolError,
    );
  });

  it('rejects a file that is not an image', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(tool.run({ files: [file], options: {} } as FileRunInput)).rejects.toBeInstanceOf(
      ToolError,
    );
  });
});
