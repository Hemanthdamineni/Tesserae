import { describe, expect, it } from 'vitest';
import { parseHeaderBlock } from './common';

describe('parseHeaderBlock', () => {
  it('splits name/value pairs, lowercases names and trims both sides', () => {
    expect(parseHeaderBlock('Cache-Control :  no-store  \r\nX-Test:1')).toEqual([
      { name: 'cache-control', value: 'no-store' },
      { name: 'x-test', value: '1' },
    ]);
  });

  it('ignores blank lines, folded continuations and lines without a colon', () => {
    expect(parseHeaderBlock('\n  folded: value\nnot a header\n: empty\nA: b\n')).toEqual([
      { name: 'a', value: 'b' },
    ]);
  });

  it('keeps colons inside values', () => {
    expect(parseHeaderBlock('Location: https://example.com/a')).toEqual([
      { name: 'location', value: 'https://example.com/a' },
    ]);
  });
});
