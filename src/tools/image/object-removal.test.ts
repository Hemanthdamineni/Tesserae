import { afterEach, describe, expect, it } from 'vitest';
import { ToolError } from '@/lib/types';
import tool, {
  NO_REGIONS,
  buildMask,
  fillMask,
  parseFeather,
  parseMethod,
  parseRegions,
  regionToPixels,
  type PixelRect,
  type Region,
} from './object-removal.tool';
import { blobPixels, installImageMock, makeFile, type MockHandle } from './image-mock';

/* -------------------------------------------------------------------------- */
/*  Fixtures                                                                  */
/* -------------------------------------------------------------------------- */

function region(x: number, y: number, w: number, h: number): Region {
  return { x, y, w, h };
}

/**
 * A solid `background` scene with a brighter `object` block — the object is
 * what a region covers, so a successful fill turns every masked pixel back into
 * the background value.
 */
function scene(
  width: number,
  height: number,
  block: PixelRect,
  background = 100,
  object = 200,
): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = background;
    pixels[i + 1] = background;
    pixels[i + 2] = background;
    pixels[i + 3] = 255;
  }
  for (let y = block.y; y < block.y + block.h; y++) {
    for (let x = block.x; x < block.x + block.w; x++) {
      const i = (y * width + x) * 4;
      pixels[i] = object;
      pixels[i + 1] = object;
      pixels[i + 2] = object;
    }
  }
  return pixels;
}

/** Red channel at (x, y). */
function red(pixels: Uint8ClampedArray, width: number, x: number, y: number): number {
  return pixels[(y * width + x) * 4]!;
}

/** Every masked pixel changed and every unmasked pixel is byte-identical. */
function expectFill(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  mask: Uint8Array,
  expectedMasked = 100,
): void {
  for (let index = 0; index < mask.length; index++) {
    const i = index * 4;
    if (mask[index]) {
      expect(after[i]).toBe(expectedMasked);
    } else {
      expect(after[i]).toBe(before[i]);
      expect(after[i + 1]).toBe(before[i + 1]);
      expect(after[i + 2]).toBe(before[i + 2]);
      expect(after[i + 3]).toBe(before[i + 3]);
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Option parsing                                                            */
/* -------------------------------------------------------------------------- */

describe('parseRegions', () => {
  it('reads one rectangle', () => {
    expect(parseRegions('10,20,30,40')).toEqual([region(10, 20, 30, 40)]);
  });

  it('reads several rectangles and tolerates whitespace and trailing separators', () => {
    expect(parseRegions(' 10 , 20 , 30 , 40 ; 60,60,25,25; ')).toEqual([
      region(10, 20, 30, 40),
      region(60, 60, 25, 25),
    ]);
  });

  it('treats an absent or empty value as no regions', () => {
    expect(parseRegions(undefined)).toEqual([]);
    expect(parseRegions('')).toEqual([]);
    expect(parseRegions('   ')).toEqual([]);
  });

  it('rejects a rectangle without four numbers', () => {
    expect(() => parseRegions('10,20,30')).toThrow(ToolError);
    expect(() => parseRegions('10,20,30,40,50')).toThrow(/not a valid region/i);
  });

  it('rejects non-numeric and empty fields', () => {
    expect(() => parseRegions('a,b,c,d')).toThrow(ToolError);
    expect(() => parseRegions('1,,2,3')).toThrow(ToolError);
    expect(() => parseRegions('10,20,30,')).toThrow(ToolError);
  });

  it('rejects zero and negative sizes', () => {
    expect(() => parseRegions('10,20,0,40')).toThrow(/no area/i);
    expect(() => parseRegions('10,20,30,-4')).toThrow(/no area/i);
  });
});

describe('parseMethod', () => {
  it('accepts the two known methods and defaults to diffusion', () => {
    expect(parseMethod('diffusion')).toBe('diffusion');
    expect(parseMethod('patch')).toBe('patch');
    expect(parseMethod(undefined)).toBe('diffusion');
  });

  it('rejects anything else', () => {
    expect(() => parseMethod('telea')).toThrow(ToolError);
  });
});

describe('parseFeather', () => {
  it('rounds and clamps the feather width', () => {
    expect(parseFeather(0)).toBe(0);
    expect(parseFeather(3.6)).toBe(4);
    expect(parseFeather(500)).toBe(64);
    expect(parseFeather(undefined)).toBe(0);
  });

  it('rejects negative or non-finite values', () => {
    expect(() => parseFeather(-1)).toThrow(ToolError);
    expect(() => parseFeather('wide')).toThrow(ToolError);
  });
});

/* -------------------------------------------------------------------------- */
/*  Mask generation                                                           */
/* -------------------------------------------------------------------------- */

describe('regionToPixels', () => {
  it('turns percentages into rounded pixel bounds', () => {
    expect(regionToPixels(region(10, 20, 30, 40), 100, 100)).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 40,
    });
    expect(regionToPixels(region(0, 0, 50, 50), 4, 4)).toEqual({ x: 0, y: 0, w: 2, h: 2 });
  });

  it('clamps a rectangle that hangs off the image', () => {
    expect(regionToPixels(region(50, 50, 100, 100), 100, 100)).toEqual({
      x: 50,
      y: 50,
      w: 50,
      h: 50,
    });
    expect(regionToPixels(region(-20, -20, 50, 50), 100, 100)).toEqual({
      x: 0,
      y: 0,
      w: 30,
      h: 30,
    });
  });

  it('returns null for a rectangle with no overlap', () => {
    expect(regionToPixels(region(200, 0, 10, 10), 100, 100)).toBeNull();
    expect(regionToPixels(region(0, 0, 0.1, 10), 10, 10)).toBeNull();
    expect(regionToPixels(region(-50, 0, 10, 10), 100, 100)).toBeNull();
    expect(regionToPixels(region(0, -50, 10, 10), 100, 100)).toBeNull();
    expect(regionToPixels(region(Number.NaN, 0, 10, 10), 10, 10)).toBeNull();
  });
});

describe('buildMask', () => {
  it('marks exactly the pixels a percentage rectangle covers', () => {
    const mask = buildMask([region(50, 50, 50, 50)], 4, 4);
    expect([...mask]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1]);
  });

  it('unions overlapping rectangles', () => {
    const mask = buildMask([region(0, 0, 50, 100), region(0, 0, 100, 50)], 4, 4);
    expect(mask.reduce((sum, v) => sum + v, 0)).toBe(12);
  });

  it('clamps a region to one pixel on a tiny image', () => {
    const mask = buildMask([region(30, 30, 40, 40)], 2, 2);
    expect(mask.reduce((sum, v) => sum + v, 0)).toBe(1);
  });

  it('throws when there are no regions', () => {
    expect(() => buildMask([], 4, 4)).toThrow(ToolError);
    expect(() => buildMask([], 4, 4)).toThrow(NO_REGIONS);
  });

  it('throws when a region lies outside the image', () => {
    expect(() => buildMask([region(200, 200, 10, 10)], 100, 100)).toThrow(/outside the image/i);
  });
});

/* -------------------------------------------------------------------------- */
/*  Pixel maths                                                               */
/* -------------------------------------------------------------------------- */

describe('fillMask', () => {
  it('leaves the image alone when nothing is masked', () => {
    const pixels = scene(6, 6, { x: 2, y: 2, w: 2, h: 2 });
    const before = new Uint8ClampedArray(pixels);
    const mask = new Uint8Array(36);
    expect(fillMask(pixels, 6, 6, mask, { method: 'diffusion', feather: 0 })).toBe(0);
    expect([...pixels]).toEqual([...before]);
  });

  it('diffuses the surroundings into a 4×4 hole', () => {
    const pixels = scene(10, 10, { x: 3, y: 3, w: 4, h: 4 });
    const before = new Uint8ClampedArray(pixels);
    const mask = buildMask([region(30, 30, 40, 40)], 10, 10);
    expect(fillMask(pixels, 10, 10, mask, { method: 'diffusion', feather: 0 })).toBe(16);
    expectFill(before, pixels, mask);
  });

  it('patch-fills a 5×5 hole from an unmasked patch elsewhere', () => {
    const pixels = scene(20, 20, { x: 8, y: 8, w: 5, h: 5 });
    const before = new Uint8ClampedArray(pixels);
    const mask = buildMask([region(40, 40, 25, 25)], 20, 20);
    expect(fillMask(pixels, 20, 20, mask, { method: 'patch', feather: 0 })).toBe(25);
    expectFill(before, pixels, mask);
  });

  it('feathers the inside edge but fully replaces the interior', () => {
    const pixels = scene(10, 10, { x: 3, y: 3, w: 5, h: 5 });
    const mask = buildMask([region(30, 30, 50, 50)], 10, 10);
    fillMask(pixels, 10, 10, mask, { method: 'diffusion', feather: 1 });
    // Edge pixels keep half the object colour; the interior is all background.
    expect(red(pixels, 10, 3, 3)).toBe(150);
    expect(red(pixels, 10, 5, 5)).toBe(100);
  });

  it('keeps the alpha channel untouched', () => {
    const pixels = scene(10, 10, { x: 3, y: 3, w: 4, h: 4 });
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 128;
    const mask = buildMask([region(30, 30, 40, 40)], 10, 10);
    fillMask(pixels, 10, 10, mask, { method: 'diffusion', feather: 4 });
    for (let i = 3; i < pixels.length; i += 4) expect(pixels[i]).toBe(128);
  });

  it('rejects a mask that covers the whole image', () => {
    const pixels = scene(4, 4, { x: 0, y: 0, w: 4, h: 4 });
    const mask = new Uint8Array(16).fill(1);
    expect(() => fillMask(pixels, 4, 4, mask, { method: 'diffusion', feather: 0 })).toThrow(
      /whole image/i,
    );
  });

  it('rejects a mask whose size does not match the image', () => {
    expect(() =>
      fillMask(new Uint8ClampedArray(16), 2, 2, new Uint8Array(8), {
        method: 'diffusion',
        feather: 0,
      }),
    ).toThrow(/does not match/i);
  });

  it('caps the area each method can fill', () => {
    const width = 500;
    const height = 500;
    const pixels = new Uint8ClampedArray(width * height * 4);
    const mask = new Uint8Array(width * height);
    // 449×449 = 201,601 masked pixels: above the patch limit, with a border left.
    for (let y = 0; y < 449; y++) mask.fill(1, y * width, y * width + 449);
    expect(() => fillMask(pixels, width, height, mask, { method: 'patch', feather: 0 })).toThrow(
      /patch fill is limited/i,
    );

    const wide = 1001;
    const tall = 1000;
    const big = new Uint8Array(wide * tall).fill(1);
    big.fill(0, wide * tall - 999); // 1,000,001 masked pixels, above the diffusion limit
    expect(() =>
      fillMask(new Uint8ClampedArray(wide * tall * 4), wide, tall, big, {
        method: 'diffusion',
        feather: 0,
      }),
    ).toThrow(/diffusion fill is limited/i);
  });
});

/* -------------------------------------------------------------------------- */
/*  Tool run                                                                  */
/* -------------------------------------------------------------------------- */

let mock: MockHandle | undefined;

afterEach(() => {
  mock?.restore();
  mock = undefined;
});

const PNG = (name = 'photo.png') => makeFile(name, 'image/png');

describe('object-removal run', () => {
  it('rejects an empty selection', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/choose an image file/i);
  });

  it('rejects a non-image file', async () => {
    const file = makeFile('notes.txt', 'text/plain');
    await expect(tool.run({ files: [file], options: {} })).rejects.toThrow(/not an image/i);
  });

  it('rejects an empty region list', async () => {
    mock = installImageMock({ width: 4, height: 4, pixelOutput: true });
    await expect(tool.run({ files: [PNG()], options: { regions: '' } })).rejects.toThrow(
      /no regions to fill/i,
    );
    expect(mock.canvases).toHaveLength(0);
  });

  it('rejects a malformed region string', async () => {
    mock = installImageMock({ width: 4, height: 4, pixelOutput: true });
    await expect(tool.run({ files: [PNG()], options: { regions: 'nope' } })).rejects.toThrow(
      ToolError,
    );
  });

  it('rejects a region outside the image', async () => {
    mock = installImageMock({ width: 4, height: 4, pixelOutput: true });
    await expect(
      tool.run({ files: [PNG()], options: { regions: '200,200,10,10' } }),
    ).rejects.toThrow(/outside the image/i);
  });

  it('fills the selected area and exports a PNG', async () => {
    const pixels = scene(10, 10, { x: 3, y: 3, w: 4, h: 4 });
    mock = installImageMock({ width: 10, height: 10, pixels, pixelOutput: true });
    const result = await tool.run({
      files: [PNG()],
      options: { regions: '30,30,40,40', feather: 0 },
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]!.filename).toBe('photo-filled.png');
    expect(result.outputs[0]!.blob.type).toBe('image/png');
    expect(result.stats).toMatchObject({ files: 1, regions: 1, filledPixels: 16 });

    const out = await blobPixels(result.outputs[0]!.blob);
    expect(red(out, 10, 4, 4)).toBe(100);
    expect(red(out, 10, 0, 0)).toBe(100);
    expect(result.report?.render).toBe('table');
  });

  it('runs the patch method end to end', async () => {
    const pixels = scene(20, 20, { x: 8, y: 8, w: 5, h: 5 });
    mock = installImageMock({ width: 20, height: 20, pixels, pixelOutput: true });
    const result = await tool.run({
      files: [PNG()],
      options: { regions: '40,40,25,25', method: 'patch', feather: 0 },
    });

    const out = await blobPixels(result.outputs[0]!.blob);
    expect(red(out, 20, 10, 10)).toBe(100);
    expect(result.stats).toMatchObject({ filledPixels: 25 });
  });
});
