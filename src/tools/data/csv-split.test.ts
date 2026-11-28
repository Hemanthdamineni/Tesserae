import { describe, it, expect } from 'vitest';
import { unzipSync } from 'fflate';
import type { FileRunResult } from '@/lib/types';
import tool from './csv-split.tool';

function csvFile(text: string, name = 'data.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

async function entries(r: FileRunResult): Promise<Record<string, string>> {
  const bytes = new Uint8Array(await r.outputs[0]!.blob.arrayBuffer());
  const unzipped = unzipSync(bytes);
  const out: Record<string, string> = {};
  for (const [name, data] of Object.entries(unzipped)) out[name] = new TextDecoder().decode(data);
  return out;
}

const lines = (text: string) => text.trimEnd().split('\r\n');

describe('csv-split', () => {
  it('declares on-device privacy and no network', () => {
    expect(tool.meta.privacy.processing).toBe('on-device');
    expect(tool.meta.privacy.network).toBe('none');
    expect(tool.meta.privacy.offline).toBe(true);
  });

  it('splits 2,500 rows into three parts of 1,000/1,000/500 with headers', async () => {
    const rows = Array.from({ length: 2500 }, (_, i) => `${i + 1},name-${i + 1}`);
    const r = await tool.run({
      files: [csvFile(`id,name\n${rows.join('\n')}`)],
      options: {},
    });
    const files = await entries(r);
    expect(Object.keys(files).sort()).toEqual([
      'data-part-1.csv',
      'data-part-2.csv',
      'data-part-3.csv',
    ]);
    const p1 = lines(files['data-part-1.csv']!);
    const p2 = lines(files['data-part-2.csv']!);
    const p3 = lines(files['data-part-3.csv']!);
    expect(p1[0]).toBe('id,name');
    expect(p1).toHaveLength(1001);
    expect(p1[1]).toBe('1,name-1');
    expect(p2).toHaveLength(1001);
    expect(p2[1]).toBe('1001,name-1001');
    expect(p3).toHaveLength(501);
    expect(p3[500]).toBe('2500,name-2500');
    expect(r.stats?.parts).toBe(3);
    expect(r.stats?.rows).toBe(2500);
  });

  it('reports part names and row counts', async () => {
    const r = await tool.run({
      files: [csvFile('id,city\n1,a\n2,b\n3,a')],
      options: { chunkSize: 2 },
    });
    const report = JSON.parse(r.report!.output) as { headers: string[]; rows: string[][] };
    expect(report.headers).toEqual(['Part', 'Rows']);
    expect(report.rows).toEqual([
      ['data-part-1.csv', '2'],
      ['data-part-2.csv', '1'],
    ]);
  });

  it('writes one file per distinct column value, with safe names', async () => {
    const r = await tool.run({
      files: [csvFile('id,city\n1,New York / NY\n2,Paris\n3,New York / NY\n4,')],
      options: { mode: 'column', column: 'city' },
    });
    const files = await entries(r);
    expect(Object.keys(files).sort()).toEqual([
      'data-New-York-NY.csv',
      'data-Paris.csv',
      'data-blank.csv',
    ]);
    expect(lines(files['data-New-York-NY.csv']!)).toEqual([
      'id,city',
      '1,New York / NY',
      '3,New York / NY',
    ]);
    expect(lines(files['data-blank.csv']!)).toEqual(['id,city', '4,']);
  });

  it('rejects more than 200 parts', async () => {
    const rows = Array.from({ length: 201 }, (_, i) => `${i + 1},x`);
    await expect(
      tool.run({ files: [csvFile(`id,name\n${rows.join('\n')}`)], options: { chunkSize: 1 } }),
    ).rejects.toThrow(/limit is 200/);
    const values = Array.from({ length: 201 }, (_, i) => `${i + 1},v${i + 1}`);
    await expect(
      tool.run({
        files: [csvFile(`id,grp\n${values.join('\n')}`)],
        options: { mode: 'column', column: 'grp' },
      }),
    ).rejects.toThrow(/limit is 200/);
  });

  it('rejects empty input', async () => {
    await expect(tool.run({ files: [csvFile('')], options: {} })).rejects.toThrow(/empty/i);
    await expect(tool.run({ files: [csvFile('  \n ')], options: {} })).rejects.toThrow(/empty/i);
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/choose/i);
  });

  it('rejects a header-only file', async () => {
    await expect(tool.run({ files: [csvFile('id,name')], options: {} })).rejects.toThrow(
      /no data rows/i,
    );
  });

  it('rejects an unknown column', async () => {
    await expect(
      tool.run({
        files: [csvFile('id,name\n1,a')],
        options: { mode: 'column', column: 'nope' },
      }),
    ).rejects.toThrow(/not found/i);
  });

  it('detects semicolons and keeps quoting for embedded separators', async () => {
    const r = await tool.run({
      files: [csvFile('id;note\n1;"a;b"\n2;"line\nbreak"')],
      options: { chunkSize: 1 },
    });
    const files = await entries(r);
    const p1 = lines(files['data-part-1.csv']!);
    expect(p1).toEqual(['id;note', '1;"a;b"']);
    expect(files['data-part-2.csv']).toContain('"line\nbreak"');
  });

  it('splits tab-delimited input into .tsv parts when asked', async () => {
    const r = await tool.run({
      files: [csvFile('id\tname\n1\ta\n2\tb', 'data.tsv')],
      options: { delimiter: 'tab', chunkSize: 1 },
    });
    const files = await entries(r);
    expect(Object.keys(files).sort()).toEqual(['data-part-1.tsv', 'data-part-2.tsv']);
    expect(lines(files['data-part-1.tsv']!)).toEqual(['id\tname', '1\ta']);
  });

  it('honours an abort signal', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      tool.run({ files: [csvFile('id\n1')], options: {}, signal: controller.signal }),
    ).rejects.toThrow(/abort/i);
  });
});
