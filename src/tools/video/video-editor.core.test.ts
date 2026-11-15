import { describe, it, expect } from 'vitest';
import {
  computeReframeBounds,
  computeRotationDimensions,
  computeSpeedDuration,
  buildEditorPlan,
} from './video-editor.core';

describe('video-editor core logic', () => {
  it('computes 9:16 vertical reframe bounds from 16:9 landscape', () => {
    const bounds = computeReframeBounds(1920, 1080, '9:16');
    expect(bounds.height).toBe(1080);
    expect(bounds.width).toBe(608); // Even 9:16 width
    expect(bounds.drawW).toBeLessThanOrEqual(bounds.width);
  });

  it('computes 1:1 square reframe bounds', () => {
    const bounds = computeReframeBounds(1920, 1080, '1:1');
    expect(bounds.width).toBe(1080);
    expect(bounds.height).toBe(1080);
    expect(bounds.drawW).toBe(1080);
    expect(bounds.drawH).toBe(608);
  });

  it('swaps width and height on 90 and 270 degree rotation', () => {
    const r90 = computeRotationDimensions(1920, 1080, 90);
    expect(r90.width).toBe(1080);
    expect(r90.height).toBe(1920);

    const r180 = computeRotationDimensions(1920, 1080, 180);
    expect(r180.width).toBe(1920);
    expect(r180.height).toBe(1080);
  });

  it('calculates duration scaling for speed multiplier', () => {
    expect(computeSpeedDuration(60, 2.0)).toBe(30);
    expect(computeSpeedDuration(60, 0.5)).toBe(120);
    expect(() => computeSpeedDuration(60, 0)).toThrow(/Invalid speed multiplier/);
  });

  it('builds a complete execution plan for speed and rotation', () => {
    const plan = buildEditorPlan(
      { width: 1920, height: 1080 },
      { operation: 'rotate', rotation: '90', speed: 1.5, mute: true },
    );
    expect(plan.rotationDegrees).toBe(90);
    expect(plan.speedMultiplier).toBe(1.5);
    expect(plan.muteAudio).toBe(true);
  });
});
