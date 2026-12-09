import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './lorem-ipsum.tool';
import { mulberry32 } from './lorem-ipsum.tool';

const run = async (options: Record<string, string | number | boolean> = {}) =>
  (await tool.run({ text: '', options })) as {
    output: string;
    render?: string;
    stats: Record<string, number>;
  };

describe('lorem-ipsum', () => {
  it('is deterministic for a seed', async () => {
    const a = await run({ count: 2, seed: 7 });
    const b = await run({ count: 2, seed: 7 });
    expect(a.output).toBe(b.output);
    expect(a.output.split('\n\n')).toHaveLength(2);
  });

  it('starts with the classic opening by default', async () => {
    const { output, stats } = await run({ count: 1 });
    expect(output.startsWith('Lorem ipsum dolor sit amet,')).toBe(true);
    expect(stats).toEqual({ paragraphs: 1 });
  });

  it('drops the classic opening when classic is false', async () => {
    const { output } = await run({ count: 1, classic: false });
    expect(output.startsWith('Lorem ipsum dolor sit amet,')).toBe(false);
    expect(output.length).toBeGreaterThan(0);
  });

  it('counts words exactly', async () => {
    const { output } = await run({ unit: 'words', count: 20 });
    expect(output.split(' ')).toHaveLength(20);
  });

  it('renders each format', async () => {
    const html = await run({ unit: 'bullets', count: 2, format: 'html' });
    expect(html.render).toBe('code');
    expect(html.output.startsWith('<ul>\n  <li>')).toBe(true);
    const paragraphs = await run({ count: 2, format: 'html' });
    expect(paragraphs.output.split('\n').every((line) => line.startsWith('<p>'))).toBe(true);
    const json = await run({ unit: 'sentences', count: 3, format: 'json' });
    expect(JSON.parse(json.output)).toHaveLength(3);
    const md = await run({ unit: 'bullets', count: 2 });
    expect(md.output.split('\n').every((line) => line.startsWith('- '))).toBe(true);
  });

  it('rejects an unknown unit or format and a bad count', async () => {
    await expect(run({ unit: 'lines' })).rejects.toBeInstanceOf(ToolError);
    await expect(run({ format: 'xml' })).rejects.toBeInstanceOf(ToolError);
    await expect(run({ count: 0 })).rejects.toBeInstanceOf(ToolError);
    await expect(run({ count: 101 })).rejects.toBeInstanceOf(ToolError);
    await expect(run({ count: 2.5 })).rejects.toBeInstanceOf(ToolError);
  });

  it('generates the same stream for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(mulberry32(42)()).toBeGreaterThanOrEqual(0);
    expect(mulberry32(42)()).toBeLessThan(1);
  });
});
