import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './yaml-json.tool';

const run = async (text: string, options: Record<string, string | number | boolean> = {}) =>
  (await tool.run({ text, options })) as {
    output: string;
    render?: string;
    language?: string;
    filename?: string;
  };

describe('yaml-json', async () => {
  it('converts YAML to JSON', async () => {
    const r = await run('name: demo\nitems:\n  - 1\n  - 2\n', { mode: 'yaml-to-json' });
    expect(r.output).toBe('{\n  "name": "demo",\n  "items": [\n    1,\n    2\n  ]\n}');
    expect(r.language).toBe('json');
    expect(r.filename).toBe('converted.json');
  });

  it('converts JSON to YAML', async () => {
    const r = await run('{"name":"demo","items":[1,2]}', { mode: 'json-to-yaml' });
    expect(r.output).toBe('name: demo\nitems:\n  - 1\n  - 2\n');
    expect(r.render).toBe('code');
    expect(r.language).toBe('yaml');
    expect(r.filename).toBe('converted.yaml');
  });

  it('auto-detects JSON and converts to YAML', async () => {
    expect((await run('{"a":1}')).output).toBe('a: 1\n');
  });

  it('auto-detects YAML and converts to JSON', async () => {
    expect((await run('a: 1\n')).output).toBe('{\n  "a": 1\n}');
  });

  it('indents YAML output with 4 spaces', async () => {
    expect((await run('{"name":"demo","items":[1,2]}', { indent: '4' })).output).toBe(
      'name: demo\nitems:\n    - 1\n    - 2\n',
    );
  });

  it('indents JSON output with 4 spaces', async () => {
    expect((await run('a:\n  b: 1\n', { indent: '4' })).output).toBe(
      '{\n    "a": {\n        "b": 1\n    }\n}',
    );
  });

  it('sorts keys recursively for YAML output', async () => {
    expect((await run('{"b":1,"a":{"d":4,"c":3}}', { sortKeys: true })).output).toBe(
      'a:\n  c: 3\n  d: 4\nb: 1\n',
    );
  });

  it('sorts keys recursively for JSON output', async () => {
    expect(
      (await run('b: 1\na:\n  d: 4\n  c: 3\n', { mode: 'yaml-to-json', sortKeys: true })).output,
    ).toBe('{\n  "a": {\n    "c": 3,\n    "d": 4\n  },\n  "b": 1\n}');
  });

  it('throws ToolError with a line hint on invalid YAML', async () => {
    await expect(run('a: [1, 2', { mode: 'yaml-to-json' })).rejects.toBeInstanceOf(ToolError);
    await expect(run('a: [1, 2', { mode: 'yaml-to-json' })).rejects.toMatchObject({
      message: expect.stringMatching(/line 1, column \d+/),
    });
  });

  it('throws ToolError with a line/column hint on invalid JSON', async () => {
    await expect(run('{\n  "a": 1,\n}', { mode: 'json-to-yaml' })).rejects.toBeInstanceOf(
      ToolError,
    );
    await expect(run('{\n  "a": 1,\n}', { mode: 'json-to-yaml' })).rejects.toMatchObject({
      hint: expect.stringMatching(/line \d+, column \d+/),
    });
  });

  it('auto mode rejects input that is neither valid JSON nor YAML', async () => {
    await expect(run('a: [1, 2')).rejects.toBeInstanceOf(ToolError);
  });

  it('empty input returns empty output', async () => {
    expect((await run('  \n ')).output).toBe('');
  });
});
