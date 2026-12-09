import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './word-counter.tool';

const TEXT = 'The cat sat. The dog ran! The cat slept?';

const run = async (text: string, options: Record<string, number> = {}) =>
  (await tool.run({ text, options })) as {
    output: string;
    stats: Record<string, string | number>;
  };

describe('word-counter', () => {
  it('counts a known sentence exactly', async () => {
    const { stats } = await run(TEXT);
    expect(stats).toEqual({
      words: 9,
      characters: 40,
      charactersNoSpaces: 32,
      sentences: 3,
      paragraphs: 1,
      lines: 1,
      bytes: 40,
      averageWordLength: 3.22,
      readingTime: '2 sec',
      speakingTime: '4 sec',
      fleschReadingEase: 119.2,
    });
  });

  it('renders an aligned report and a frequent-words table', async () => {
    const { output } = await run(TEXT);
    expect(output.split('\n').slice(0, 3)).toEqual([
      'Words:                  9',
      'Characters:             40',
      'Characters (no spaces): 32',
    ]);
    expect(output.split('\n').slice(-8)).toEqual([
      '',
      'Top words (6 of 6)',
      '1. the    3',
      '2. cat    2',
      '3. dog    1',
      '4. ran    1',
      '5. sat    1',
      '6. slept  1',
    ]);
  });

  it('returns empty output for empty and whitespace-only input', async () => {
    expect(await tool.run({ text: '', options: {} })).toEqual({ output: '' });
    expect(await tool.run({ text: '  \n\t ', options: {} })).toEqual({ output: '' });
  });

  it('rejects a non-positive topN', async () => {
    await expect(run(TEXT, { topN: 0 })).rejects.toBeInstanceOf(ToolError);
    await expect(run(TEXT, { topN: 2.5 })).rejects.toBeInstanceOf(ToolError);
  });

  it('topN changes the number of listed words', async () => {
    const all = await run(TEXT);
    const two = await run(TEXT, { topN: 2 });
    expect(all.output).toContain('Top words (6 of 6)');
    expect(two.output).toContain('Top words (2 of 6)');
    expect(two.output.split('\n').slice(-3)).toEqual([
      'Top words (2 of 6)',
      '1. the  3',
      '2. cat  2',
    ]);
  });

  it('counts paragraphs, lines and multi-byte bytes', async () => {
    const { stats } = await run('café\n\nsecond line\nthird');
    expect(stats).toMatchObject({
      words: 4,
      characters: 23,
      charactersNoSpaces: 19,
      paragraphs: 2,
      lines: 4,
      bytes: 24,
    });
  });
});
