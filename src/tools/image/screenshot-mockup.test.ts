import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './screenshot-mockup.tool';
import { GRADIENTS, fitInside, layout, targetSize } from './screenshot-mockup.core';

describe('screenshot-mockup core', () => {
  it('computes the canvas for each aspect preset', () => {
    expect(targetSize('16:9', { width: 1, height: 1 })).toEqual({ width: 2400, height: 1350 });
    expect(targetSize('1:1', { width: 1, height: 1 })).toEqual({ width: 2400, height: 2400 });
    expect(targetSize('auto', { width: 1200, height: 600 })).toEqual({ width: 2400, height: 1200 });
    // A 1200×630 card keeps its own ratio when fitted into 2400 on the long edge.
    const card = targetSize('1200x630', { width: 1, height: 1 });
    expect(card.width / card.height).toBeCloseTo(1200 / 630, 1);
    expect(Math.max(card.width, card.height)).toBe(2400);
    expect(() => targetSize('4:3', { width: 1, height: 1 })).toThrow(ToolError);
  });

  it('pads uniformly and adds a title bar only for framed variants', () => {
    const canvas = { width: 1000, height: 500 };
    const framed = layout({ aspect: '16:9', frame: 'macos', padding: 10 }, canvas);
    // 10% of the 500 px short side.
    expect(framed.frame).toEqual({ x: 50, y: 50, width: 900, height: 400 });
    expect(framed.titleBarHeight).toBe(22);
    expect(framed.content).toEqual({ x: 50, y: 72, width: 900, height: 378 });
    const bare = layout({ aspect: 'auto', frame: 'none', padding: 0 }, canvas);
    expect(bare.titleBarHeight).toBe(0);
    expect(bare.content).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    // 20% of the short side on a 200 px canvas leaves 60 px: still usable.
    expect(
      layout({ aspect: 'auto', frame: 'none', padding: 20 }, { width: 200, height: 200 }).frame
        .width,
    ).toBe(120);
    // A canvas smaller than the margin floor cannot hold any frame.
    expect(() =>
      layout({ aspect: 'auto', frame: 'none', padding: 20 }, { width: 60, height: 60 }),
    ).toThrow(ToolError);
  });

  it('fits the subject inside the content box without cropping', () => {
    const box = { width: 800, height: 400 };
    expect(fitInside(1600, 400, box)).toEqual({ x: 0, y: 100, width: 800, height: 200 });
    // Smaller than the box: centred at its own size, never stretched.
    expect(fitInside(100, 100, box)).toEqual({ x: 350, y: 150, width: 100, height: 100 });
    expect(fitInside(400, 100, { width: 800, height: 400 })).toEqual({
      x: 200,
      y: 150,
      width: 400,
      height: 100,
    });
  });

  it('has two-stop gradients for every preset but a flat solid one', () => {
    expect(GRADIENTS.aurora[0]).not.toBe(GRADIENTS.aurora[1]);
    expect(GRADIENTS.solid[0]).toBe(GRADIENTS.solid[1]);
  });
});

describe('screenshot-mockup run', () => {
  it('rejects an empty input', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toBeInstanceOf(ToolError);
  });

  it('rejects a non-image file', async () => {
    const file = new File(['x'], 'a.gif', { type: 'image/gif' });
    await expect(tool.run({ files: [file], options: {} })).rejects.toThrow(/not a PNG/);
  });

  it('rejects unknown presets', async () => {
    await expect(
      tool.run({ files: [], text: 'hi', options: { aspect: '4:3' } }),
    ).rejects.toBeInstanceOf(ToolError);
    await expect(
      tool.run({ files: [], text: 'hi', options: { background: 'neon' } }),
    ).rejects.toBeInstanceOf(ToolError);
  });
});
