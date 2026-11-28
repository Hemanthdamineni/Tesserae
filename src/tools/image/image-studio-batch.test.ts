import { afterEach, describe, expect, it } from 'vitest';
import tool from './image-studio-batch.tool';
import {
  applyRenamePattern,
  calculateDimensions,
  resolveOutputFormat,
  searchTargetQuality,
} from './image-studio-batch.core';
import { installImageMock, makeFile, type MockHandle } from './image-mock';

let mock: MockHandle | undefined;
afterEach(() => {
  mock?.restore();
  mock = undefined;
});

describe('calculateDimensions', () => {
  it('keeps dimensions with mode none', () => {
    expect(calculateDimensions(800, 600, { mode: 'none' })).toEqual({ width: 800, height: 600 });
  });

  it('scales dimensions with percentage mode', () => {
    expect(calculateDimensions(1000, 500, { mode: 'percentage', percentage: 50 })).toEqual({
      width: 500,
      height: 250,
    });
    expect(calculateDimensions(200, 100, { mode: 'percentage', percentage: 200 })).toEqual({
      width: 400,
      height: 200,
    });
  });

  it('sets exact dimensions in exact mode', () => {
    expect(
      calculateDimensions(1200, 800, { mode: 'exact', exactWidth: 300, exactHeight: 300 }),
    ).toEqual({ width: 300, height: 300 });
  });

  it('scales preserving aspect ratio in fit mode', () => {
    // Only maxWidth
    expect(calculateDimensions(1000, 500, { mode: 'fit', maxWidth: 400 })).toEqual({
      width: 400,
      height: 200,
    });
    // Only maxHeight
    expect(calculateDimensions(1000, 500, { mode: 'fit', maxHeight: 250 })).toEqual({
      width: 500,
      height: 250,
    });
    // Both maxWidth and maxHeight
    expect(calculateDimensions(1000, 500, { mode: 'fit', maxWidth: 400, maxHeight: 100 })).toEqual({
      width: 200,
      height: 100,
    });
  });

  it('throws on invalid source dimensions', () => {
    expect(() => calculateDimensions(0, 500)).toThrow(/Invalid source/);
    expect(() => calculateDimensions(100, -5)).toThrow(/Invalid source/);
  });
});

describe('resolveOutputFormat', () => {
  it('maps explicit formats correctly', () => {
    expect(resolveOutputFormat('jpeg')).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(resolveOutputFormat('jpg')).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(resolveOutputFormat('png')).toEqual({ mime: 'image/png', ext: 'png' });
    expect(resolveOutputFormat('webp')).toEqual({ mime: 'image/webp', ext: 'webp' });
    expect(resolveOutputFormat('avif')).toEqual({ mime: 'image/avif', ext: 'avif' });
  });

  it('maps auto according to source type', () => {
    expect(resolveOutputFormat('auto', 'image/png')).toEqual({ mime: 'image/png', ext: 'png' });
    expect(resolveOutputFormat('auto', 'image/webp')).toEqual({ mime: 'image/webp', ext: 'webp' });
    expect(resolveOutputFormat('auto', 'image/jpeg')).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
  });
});

describe('applyRenamePattern', () => {
  it('applies default pattern', () => {
    expect(
      applyRenamePattern('', {
        name: 'photo',
        ext: 'jpg',
        width: 800,
        height: 600,
      }),
    ).toBe('photo-optimized.jpg');
  });

  it('substitutes all tokens in custom pattern', () => {
    const pattern = '{name}_{width}x{height}_{size}_idx{index}.{ext}';
    expect(
      applyRenamePattern(pattern, {
        name: 'passport',
        ext: 'png',
        width: 350,
        height: 450,
        sizeKb: 45,
        index: 0,
      }),
    ).toBe('passport_350x450_45kb_idx1.png');
  });
});

describe('searchTargetQuality', () => {
  it('finds quality that fits under target byte size', async () => {
    // Simulated encoder where byte size scales linearly with quality
    const simulatedEncode = async (quality: number, scale: number) => {
      const bytes = Math.round(50000 * quality * scale);
      return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });
    };

    const targetBytes = 25000;
    const result = await searchTargetQuality(simulatedEncode, targetBytes, 1.0, 6);
    expect(result.blob.size).toBeLessThanOrEqual(targetBytes);
  });
});

describe('image-studio-batch run', () => {
  it('rejects empty file inputs', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/Choose an image file/i);
  });

  it('processes batch of files with custom resize and format conversion', async () => {
    mock = installImageMock({ width: 800, height: 600 });
    const f1 = makeFile('pic1.png');
    const f2 = makeFile('pic2.png');

    const result = await tool.run({
      files: [f1, f2],
      options: {
        mode: 'resize',
        resizeMode: 'fit',
        maxWidth: 400,
        format: 'webp',
      },
    });

    expect(result.outputs).toHaveLength(2);
    expect(result.outputs[0]!.filename).toContain('pic1-optimized.webp');
    expect(result.outputs[0]!.blob.type).toBe('image/webp');
    expect(result.stats?.files).toBe(2);
  });

  it('compresses with target file size cap', async () => {
    mock = installImageMock({ width: 600, height: 400 });
    const file = makeFile('avatar.jpg');

    const result = await tool.run({
      files: [file],
      options: {
        mode: 'compress',
        compressionMode: 'targetSize',
        targetSizeKb: 50,
        format: 'jpeg',
      },
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]!.blob.type).toBe('image/jpeg');
  });
});
