import { afterEach, describe, expect, it } from 'vitest';
import tool, { gridTiles, parseGridDimension } from './image-splitter.tool';
import { installImageMock, makeFile, type MockHandle } from './image-mock';

let mock: MockHandle | undefined;
afterEach(() => {
  mock?.restore();
  mock = undefined;
});

describe('gridTiles', () => {
  it('divides an evenly divisible image into rows × columns tiles', () => {
    const tiles = gridTiles(300, 300, 3, 3);
    expect(tiles).toHaveLength(9);
    expect(tiles[0]).toEqual({ row: 0, col: 0, x: 0, y: 0, w: 100, h: 100 });
    expect(tiles[8]).toEqual({ row: 2, col: 2, x: 200, y: 200, w: 100, h: 100 });
  });

  it('distributes remainder pixels and covers every pixel exactly once', () => {
    const tiles = gridTiles(10, 7, 2, 3);
    const widths = [0, 1, 2].map((col) => tiles[col]!.w);
    expect(widths.reduce((a, b) => a + b, 0)).toBe(10);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    const heights = [0, 3].map((row) => tiles[row]!.h);
    expect(heights.reduce((a, b) => a + b, 0)).toBe(7);
    // Tiles are contiguous: each column starts where the previous one ended.
    expect(tiles[1]!.x).toBe(tiles[0]!.x + tiles[0]!.w);
    expect(tiles[2]!.x).toBe(tiles[1]!.x + tiles[1]!.w);
  });

  it('rejects invalid grid dimensions and images too small for the grid', () => {
    expect(() => parseGridDimension(0, 'Rows')).toThrow(/whole number/i);
    expect(() => parseGridDimension(11, 'Rows')).toThrow(/whole number/i);
    expect(() => parseGridDimension('nope', 'Columns')).toThrow(/whole number/i);
    expect(() => gridTiles(2, 2, 3, 3)).toThrow(/too small/i);
    expect(() => gridTiles(0, 100, 1, 1)).toThrow(/no usable dimensions/i);
  });
});

describe('image-splitter', () => {
  it('splits a 100 × 100 image into a named 2 × 2 grid', async () => {
    mock = installImageMock({ width: 100, height: 100, supports: ['image/png'] });
    const r = await tool.run({
      files: [makeFile('post.png')],
      options: { rows: 2, cols: 2 },
    });
    expect(r.outputs.map((o) => o.filename)).toEqual([
      'post-r1c1.png',
      'post-r1c2.png',
      'post-r2c1.png',
      'post-r2c2.png',
    ]);
    expect(mock.canvases.map((c) => [c.width, c.height])).toEqual([
      [50, 50],
      [50, 50],
      [50, 50],
      [50, 50],
    ]);
    expect(r.stats).toMatchObject({ sources: 1, tiles: 4 });
  });

  it('flattens JPEG tiles onto white before drawing', async () => {
    mock = installImageMock({ width: 60, height: 40, supports: ['image/jpeg'] });
    await tool.run({
      files: [makeFile('photo.png')],
      options: { rows: 2, cols: 1, format: 'jpeg' },
    });
    expect(mock.canvases).toHaveLength(2);
    for (const canvas of mock.canvases) {
      expect(canvas.encodes[0]?.type).toBe('image/jpeg');
      expect(canvas.fills[0]).toMatchObject({ x: 0, y: 0, w: 60, h: 20 });
    }
  });

  it('splits every file in a batch with the same grid', async () => {
    mock = installImageMock({
      dimensions: [
        { width: 30, height: 30 },
        { width: 30, height: 30 },
      ],
      supports: ['image/png'],
    });
    const r = await tool.run({
      files: [makeFile('a.png'), makeFile('b.png')],
      options: { rows: 3, cols: 1 },
    });
    expect(r.outputs).toHaveLength(6);
    expect(r.outputs.filter((o) => o.filename.startsWith('a-'))).toHaveLength(3);
    expect(r.outputs.filter((o) => o.filename.startsWith('b-'))).toHaveLength(3);
    expect(r.stats).toMatchObject({ sources: 2, tiles: 6 });
  });

  it('rejects non-image input', async () => {
    mock = installImageMock();
    await expect(
      tool.run({ files: [new File(['x'], 'notes.txt', { type: 'text/plain' })], options: {} }),
    ).rejects.toThrow(/not an image/i);
  });
});
