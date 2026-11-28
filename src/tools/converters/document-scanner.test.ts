import { describe, expect, it } from 'vitest';
import { ToolError } from '@/lib/types';
import tool, {
  applyTone,
  orderCorners,
  outputSize,
  parseCorners,
  perspectiveCoefficients,
  projectPoint,
  warpPixels,
  type Quad,
} from './document-scanner.tool';

const identity: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/** 2×2 image: red, green / blue, white. */
function twoByTwo(): Uint8ClampedArray {
  return new Uint8ClampedArray([
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
  ]);
}

describe('orderCorners', () => {
  it('sorts arbitrary points into reading order', () => {
    const quad = orderCorners([
      { x: 1, y: 1 },
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 0 },
    ]);
    expect(quad).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]);
  });

  it('rejects a collapsed quadrilateral', () => {
    expect(() =>
      orderCorners([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 0 },
      ]),
    ).toThrow(ToolError);
  });

  it('rejects the wrong number of points', () => {
    expect(() => orderCorners([{ x: 0, y: 0 }])).toThrow(ToolError);
  });
});

describe('perspective coefficients', () => {
  it('maps the unit square onto itself for the identity quad', () => {
    expect(perspectiveCoefficients(identity)).toEqual([1, 0, 0, 0, 1, 0, 0, 0]);
  });

  it('maps every unit-square corner onto its quad corner', () => {
    const quad: Quad = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 2 },
    ];
    const coeffs = perspectiveCoefficients(quad);
    const corners: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    corners.forEach(([u, v], i) => {
      const point = projectPoint(coeffs, u, v);
      expect(point.x).toBeCloseTo(quad[i]!.x, 6);
      expect(point.y).toBeCloseTo(quad[i]!.y, 6);
    });
  });

  it('keeps an affine parallelogram linear', () => {
    const quad: Quad = [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 70 },
      { x: 10, y: 70 },
    ];
    const coeffs = perspectiveCoefficients(quad);
    expect(coeffs[6]).toBe(0);
    expect(coeffs[7]).toBe(0);
    expect(projectPoint(coeffs, 0.5, 0.5)).toEqual({ x: 60, y: 45 });
  });
});

describe('outputSize', () => {
  it('follows the quad edges so the page aspect is kept', () => {
    expect(
      outputSize([
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 100 },
        { x: 0, y: 100 },
      ]),
    ).toEqual({ width: 200, height: 100 });
  });
});

describe('warpPixels', () => {
  it('copies an image through the full-image quad', () => {
    const source = twoByTwo();
    const fullImage: Quad = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ];
    expect(Array.from(warpPixels(source, 2, 2, fullImage, 2, 2))).toEqual(Array.from(source));
  });

  it('samples only the area inside the quad', () => {
    const source = twoByTwo();
    const topLeftQuadrant: Quad = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    const out = warpPixels(source, 2, 2, topLeftQuadrant, 1, 1);
    expect(Array.from(out)).toEqual([255, 0, 0, 255]);
  });
});

describe('applyTone', () => {
  it('converts to greyscale with luminance weights', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 255]);
    applyTone(data, { grayscale: true, contrast: 0, shadow: false });
    expect(Array.from(data)).toEqual([76, 76, 76, 255]);
  });

  it('leaves pixels untouched at neutral settings', () => {
    const data = new Uint8ClampedArray([12, 130, 240, 255]);
    applyTone(data, { grayscale: false, contrast: 0, shadow: false });
    expect(Array.from(data)).toEqual([12, 130, 240, 255]);
  });

  it('keeps mid-grey fixed and pushes light values brighter', () => {
    const mid = new Uint8ClampedArray([128, 128, 128, 255]);
    applyTone(mid, { grayscale: false, contrast: 50, shadow: false });
    expect(Array.from(mid)).toEqual([128, 128, 128, 255]);

    const light = new Uint8ClampedArray([200, 200, 200, 255]);
    applyTone(light, { grayscale: false, contrast: 50, shadow: false });
    expect(light[0]).toBeGreaterThan(200);
  });

  it('stretches near-white paper tones to pure white', () => {
    const data = new Uint8ClampedArray([235, 235, 235, 255]);
    applyTone(data, { grayscale: false, contrast: 0, shadow: true });
    expect(Array.from(data)).toEqual([255, 255, 255, 255]);
  });
});

describe('parseCorners', () => {
  it('defaults to the full image for every page', () => {
    expect(parseCorners('', 2)).toEqual([identity, identity]);
  });

  it('applies a single quad to every page and orders it', () => {
    const quads = parseCorners('[[1,1],[0,0],[0,1],[1,0]]', 3);
    expect(quads).toHaveLength(3);
    expect(quads[0]).toEqual(identity);
    expect(quads[2]).toEqual(identity);
  });

  it('accepts one quad per page', () => {
    const half = '[[0,0],[0.5,0],[0.5,0.5],[0,0.5]]';
    expect(parseCorners(`[${half},${half}]`, 2)).toHaveLength(2);
  });

  it('rejects malformed JSON', () => {
    expect(() => parseCorners('[[0,0]', 1)).toThrow(ToolError);
  });

  it('rejects points outside the image', () => {
    expect(() => parseCorners('[[0,0],[2,0],[1,1],[0,1]]', 1)).toThrow(/inside the image/i);
  });

  it('rejects a page count mismatch', () => {
    expect(() => parseCorners('[[[0,0],[1,0],[1,1],[0,1]]]', 2)).toThrow(/number of pages/i);
  });
});

describe('run', () => {
  it('rejects an empty file list', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/at least one page/i);
  });

  it('rejects invalid corners before decoding the image', async () => {
    const file = new File(['not-an-image'], 'page.jpg', { type: 'image/jpeg' });
    await expect(
      tool.run({ files: [file], options: { corners: '{"x":1}' } }),
    ).rejects.toBeInstanceOf(ToolError);
  });
});
