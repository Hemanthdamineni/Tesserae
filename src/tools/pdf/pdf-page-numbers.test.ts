import { describe, it, expect } from 'vitest';
import tool, { pageLabel } from './pdf-page-numbers.tool';
import { makePdf, loadPdfBlob } from './pdf-test-helpers';
describe('pdf-page-numbers', () => {
  it('adds formatted labels to every page', async () => {
    const result = await tool.run({
      files: [await makePdf(3)],
      options: { format: 'n-of-total', startAt: 5 },
    });
    const doc = await loadPdfBlob(result.outputs[0]!.blob);
    expect(doc.getPageCount()).toBe(3);
    expect(result.stats).toMatchObject({ pages: 3, numbered: 3 });
  });
  it('can skip the first page', async () => {
    const result = await tool.run({ files: [await makePdf(2)], options: { skipFirst: true } });
    expect(result.stats).toMatchObject({ numbered: 1 });
  });
  it('stamps Bates numbers with a prefix and suffix', async () => {
    const result = await tool.run({
      files: [await makePdf(2)],
      options: { format: 'bates', prefix: 'CASE-', suffix: '-X', startAt: 7 },
    });
    expect(result.stats).toMatchObject({ numbered: 2 });
    expect(await loadPdfBlob(result.outputs[0]!.blob)).toBeTruthy();
  });
  it('formats every label', () => {
    expect(pageLabel('n', 3, 12)).toBe('3');
    expect(pageLabel('n-of-total', 3, 12)).toBe('3 of 12');
    expect(pageLabel('page-n', 3, 12)).toBe('Page 3');
    expect(pageLabel('page-n-of-total', 3, 12)).toBe('Page 3 of 12');
    expect(pageLabel('bates', 42, 12)).toBe('000042');
    expect(pageLabel('bates', 42, 12, 'CASE-', '-A')).toBe('CASE-000042-A');
    expect(pageLabel('bates', 1_000_000, 1)).toBe('1000000');
  });
});
