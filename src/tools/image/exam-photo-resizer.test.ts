import { afterEach, describe, expect, it } from 'vitest';
import tool from './exam-photo-resizer.tool';
import {
  calculateCropBox,
  calculatePrintSheetGrid,
  getAllExamPresets,
  getExamPreset,
  searchQualityForRange,
} from './exam-photo-resizer.core';
import { installImageMock, makeFile, type MockHandle } from './image-mock';

let mock: MockHandle | undefined;
afterEach(() => {
  mock?.restore();
  mock = undefined;
});

describe('exam presets', () => {
  it('loads official presets with valid specifications', () => {
    const presets = getAllExamPresets();
    expect(presets.length).toBeGreaterThanOrEqual(10);

    const ssc = getExamPreset('ssc-photo');
    expect(ssc).toBeDefined();
    expect(ssc?.width).toBe(200);
    expect(ssc?.height).toBe(230);
    expect(ssc?.minKb).toBe(20);
    expect(ssc?.maxKb).toBe(50);

    const upsc = getExamPreset('upsc-photo');
    expect(upsc).toBeDefined();
    expect(upsc?.minKb).toBe(20);
    expect(upsc?.maxKb).toBe(300);

    const passport = getExamPreset('passport-india');
    expect(passport).toBeDefined();
    expect(passport?.width).toBe(600);
    expect(passport?.height).toBe(600);
  });
});

describe('calculateCropBox', () => {
  it('crops sides when source is wider than target ratio', () => {
    // Source: 1000x500 (2:1), Target: 200x200 (1:1)
    const crop = calculateCropBox(1000, 500, 200, 200);
    expect(crop.width).toBe(500);
    expect(crop.height).toBe(500);
    expect(crop.x).toBe(250);
  });

  it('crops vertical height with face headroom when source is taller', () => {
    // Source: 400x1000, Target: 400x500 (1:1.25)
    const crop = calculateCropBox(400, 1000, 400, 500, 'face');
    expect(crop.width).toBe(400);
    expect(crop.height).toBe(500);
    // Headroom leaves about 20% of leftover height (500 * 0.2 = 100)
    expect(crop.y).toBe(100);
  });

  it('throws on invalid dimensions', () => {
    expect(() => calculateCropBox(0, 100, 50, 50)).toThrow(/Invalid image/);
  });
});

describe('searchQualityForRange', () => {
  it('converges on quality within [minBytes, maxBytes]', async () => {
    const minBytes = 20 * 1024;
    const maxBytes = 50 * 1024;

    const encodeSim = async (q: number) => {
      const size = Math.round(10000 + 45000 * q);
      return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
    };

    const res = await searchQualityForRange(encodeSim, minBytes, maxBytes);
    expect(res.inRange).toBe(true);
    expect(res.blob.size).toBeGreaterThanOrEqual(minBytes);
    expect(res.blob.size).toBeLessThanOrEqual(maxBytes);
  });

  it('reports reason when size cannot land in range', async () => {
    const minBytes = 100 * 1024;
    const maxBytes = 200 * 1024;

    // Simulated encoder that produces small files only (max 50KB)
    const encodeSmall = async (q: number) => {
      const size = Math.round(5000 + 40000 * q);
      return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
    };

    const res = await searchQualityForRange(encodeSmall, minBytes, maxBytes, 4);
    expect(res.inRange).toBe(false);
    expect(res.reason).toContain('below');
  });
});

describe('calculatePrintSheetGrid', () => {
  it('generates multiple placements within sheet boundaries', () => {
    const grid = calculatePrintSheetGrid(1200, 1800, 300, 300, 50, 30);
    expect(grid.length).toBeGreaterThanOrEqual(4);
    for (const p of grid) {
      expect(p.x + p.width).toBeLessThanOrEqual(1200);
      expect(p.y + p.height).toBeLessThanOrEqual(1800);
    }
  });
});

describe('exam-photo-resizer tool run', () => {
  it('resizes photo to SSC preset specs', async () => {
    mock = installImageMock({ width: 800, height: 1000 });
    const file = makeFile('candidate.jpg');

    const result = await tool.run({
      files: [file],
      options: { preset: 'ssc-photo' },
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]!.filename).toBe('candidate-ssc-photo.jpg');
    expect(result.outputs[0]!.blob.type).toBe('image/jpeg');
  });

  it('generates photo and print sheet when printSheet option is selected', async () => {
    mock = installImageMock({ width: 600, height: 600 });
    const file = makeFile('photo.png');

    const result = await tool.run({
      files: [file],
      options: {
        preset: 'passport-india',
        printSheet: '4x6',
      },
    });

    expect(result.outputs).toHaveLength(2);
    expect(result.outputs[0]!.filename).toBe('photo-passport-india.jpg');
    expect(result.outputs[1]!.filename).toBe('photo-print-sheet-4x6.jpg');
  });
});
