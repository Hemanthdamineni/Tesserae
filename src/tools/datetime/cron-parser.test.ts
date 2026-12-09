import { describe, it, expect } from 'vitest';
import tool from './cron-parser.tool';
import { parseCron, nextRuns } from './cron-parser.tool';
import { ToolError } from '@/lib/types';

interface Table {
  headers: string[];
  rows: string[][];
}

const run = (text: string, options: Record<string, string | number | boolean> = {}) =>
  tool.run({ text, options }) as { output: string; render?: string; notes?: string[] };

const tableOf = (r: { output: string }): Table => JSON.parse(r.output) as Table;
const rowOf = (r: { output: string }, key: string): string | undefined =>
  tableOf(r).rows.find(([k]) => k === key)?.[1];

/** Local wall-clock fields, so assertions do not depend on the test machine's zone. */
const localParts = (d: Date) => [
  d.getFullYear(),
  d.getMonth() + 1,
  d.getDate(),
  d.getHours(),
  d.getMinutes(),
];

describe('cron-parser', () => {
  it('parses */15 and lists the next runs after the reference minute', () => {
    const parsed = parseCron('*/15 * * * *');
    expect(parsed.minute.values).toEqual([0, 15, 30, 45]);
    expect(parsed.hour.values).toHaveLength(24);
    expect(nextRuns(parsed, new Date(2026, 0, 1, 0, 0), 5).map(localParts)).toEqual([
      [2026, 1, 1, 0, 15],
      [2026, 1, 1, 0, 30],
      [2026, 1, 1, 0, 45],
      [2026, 1, 1, 1, 0],
      [2026, 1, 1, 1, 15],
    ]);
  });

  it('reports an exact explanation and field breakdown for */15 * * * *', () => {
    const r = run('*/15 * * * *', { from: '2026-01-01T00:00:00', count: 2 });
    expect(r.render).toBe('table');
    expect(tableOf(r).headers).toEqual(['Field', 'Value']);
    expect(rowOf(r, 'Expression')).toBe('*/15 * * * *');
    expect(rowOf(r, 'Meaning')).toBe('Every 15 minutes, every day.');
    expect(rowOf(r, 'Minute')).toBe('0, 15, 30, 45');
    expect(rowOf(r, 'Hour')).toBe('every hour (0–23)');
    expect(rowOf(r, 'Day of month')).toBe('every day (1–31)');
    expect(rowOf(r, 'Month')).toBe('every month (Jan–Dec)');
    expect(rowOf(r, 'Day of week')).toBe('every day (Sun–Sat)');
    expect(rowOf(r, 'Next run 1')).toMatch(/^2026-01-01T00:15:00[+-]\d{2}:\d{2}$/);
  });

  it('runs weekdays at 09:00 and skips the weekend', () => {
    const parsed = parseCron('0 9 * * 1-5');
    expect(parsed.dayOfWeek.values).toEqual([1, 2, 3, 4, 5]);
    // 2026-01-02 is a Friday; 09:00 already passed, so the next run is Monday.
    expect(localParts(nextRuns(parsed, new Date(2026, 0, 2, 10, 0), 1)[0]!)).toEqual([
      2026, 1, 5, 9, 0,
    ]);
    // From Thursday 10:00 the next run is Friday 09:00, not Saturday.
    expect(localParts(nextRuns(parsed, new Date(2026, 0, 1, 10, 0), 2)[1]!)).toEqual([
      2026, 1, 5, 9, 0,
    ]);
    expect(rowOf(run('0 9 * * 1-5'), 'Meaning')).toBe('At 09:00, on Monday through Friday.');
  });

  it('runs on the first day of each month', () => {
    const parsed = parseCron('0 0 1 * *');
    expect(localParts(nextRuns(parsed, new Date(2026, 0, 15, 12, 0), 2)[0]!)).toEqual([
      2026, 2, 1, 0, 0,
    ]);
    expect(rowOf(run('0 0 1 * *'), 'Meaning')).toBe('At 00:00, on day 1 of every month.');
  });

  it('expands comma lists and name ranges', () => {
    const parsed = parseCron('0 9,17 * * mon-fri');
    expect(parsed.hour.values).toEqual([9, 17]);
    expect(parsed.dayOfWeek.values).toEqual([1, 2, 3, 4, 5]);
    const runs = nextRuns(parsed, new Date(2026, 0, 1, 10, 0), 2);
    expect(localParts(runs[0]!)).toEqual([2026, 1, 1, 17, 0]);
    expect(localParts(runs[1]!)).toEqual([2026, 1, 2, 9, 0]);

    const named = parseCron('0 0 1 jan-mar mon');
    expect(named.month.values).toEqual([1, 2, 3]);
    expect(named.dayOfWeek.values).toEqual([1]);
    expect(rowOf(run('0 0 1 jan-mar mon'), 'Meaning')).toBe(
      'At 00:00, on day 1 of the month or on Monday from January through March.',
    );
  });

  it('treats day-of-week 0 and 7 as Sunday', () => {
    expect(parseCron('0 0 * * 7').dayOfWeek.values).toEqual([0]);
    expect(parseCron('0 0 * * 0').dayOfWeek.values).toEqual([0]);
    expect(parseCron('0 0 * * 5-7').dayOfWeek.values).toEqual([0, 5, 6]);
    // 2026-01-03 is a Saturday.
    expect(
      localParts(nextRuns(parseCron('0 0 * * 7'), new Date(2026, 0, 3, 12, 0), 1)[0]!),
    ).toEqual([2026, 1, 4, 0, 0]);
  });

  it('supports a-b/n steps and deduplicates repeated values', () => {
    expect(parseCron('0-30/10 * * * *').minute.values).toEqual([0, 10, 20, 30]);
    expect(parseCron('*/20 0 * * *').minute.values).toEqual([0, 20, 40]);
    expect(parseCron('0,0,5 * * * *').minute.values).toEqual([0, 5]);
  });

  it('honours the count option', () => {
    const r = run('*/15 * * * *', { from: '2026-01-01T00:00:00', count: 3 });
    const keys = tableOf(r).rows.map(([k]) => k);
    expect(keys).toContain('Next run 3');
    expect(keys).not.toContain('Next run 4');
    expect(
      tableOf(run('*/15 * * * *', { count: 20 })).rows.filter(([k]) =>
        (k ?? '').startsWith('Next run'),
      ),
    ).toHaveLength(20);
  });

  it('pins the reference date with the from option', () => {
    const r = run('0 0 * * *', { from: '2026-03-01T12:00:00', count: 2 });
    expect(rowOf(r, 'Next run 1')).toMatch(/^2026-03-02T00:00:00[+-]\d{2}:\d{2}$/);
    expect(rowOf(r, 'Starting from')).toMatch(/^2026-03-01T12:00:00[+-]\d{2}:\d{2}$/);
    expect(rowOf(run('0 0 * * *', { from: '2026-03-01' }), 'Starting from')).toMatch(
      /^2026-03-01T00:00:00[+-]\d{2}:\d{2}$/,
    );
  });

  it('returns empty output for empty input', () => {
    expect(run('').output).toBe('');
    expect(run('   ').output).toBe('');
  });

  it('rejects the wrong number of fields', () => {
    expect(() => parseCron('* * *')).toThrow(ToolError);
    expect(() => parseCron('* * *')).toThrow(/5 fields/);
    expect(() => parseCron('0 0 1 * * extra')).toThrow(/got 6/);
  });

  it('rejects invalid field values', () => {
    expect(() => parseCron('Mins/5 * * * *')).toThrow(/not a valid value in the minute field/);
    expect(() => parseCron('60 * * * *')).toThrow(/out of range/);
    expect(() => parseCron('0 24 * * *')).toThrow(/out of range/);
    expect(() => parseCron('0 0 32 * *')).toThrow(/out of range/);
    expect(() => parseCron('0 0 1 * 8')).toThrow(/out of range/);
    expect(() => parseCron('*/0 * * * *')).toThrow(/not a valid step/);
    expect(() => parseCron('1-5-9 * * * *')).toThrow(/not a valid range/);
    expect(() => parseCron('5-1 * * * *')).toThrow(/runs backwards/);
    expect(() => parseCron('0,,5 * * * *')).toThrow(/Empty entry/);
  });

  it('rejects an out-of-range count or an invalid start date', () => {
    expect(() => run('* * * * *', { count: 0 })).toThrow(ToolError);
    expect(() => run('* * * * *', { count: 21 })).toThrow(/between 1 and 20/);
    expect(() => run('* * * * *', { from: 'not-a-date' })).toThrow(/not a valid start date/);
  });

  it('reports when no run exists inside the scan window', () => {
    const r = run('0 0 30 2 *');
    expect(r.notes?.[0]).toMatch(/No further runs/);
    expect(tableOf(r).rows.some(([k]) => (k ?? '').startsWith('Next run'))).toBe(false);
  });
});
