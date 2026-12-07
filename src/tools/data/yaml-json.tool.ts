import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './yaml-json.meta';

function posToLineCol(text: string, pos: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const stop = Math.min(pos, text.length);
  for (let i = 0; i < stop; i++) {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value !== null && typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) out[key] = sortDeep(src[key]);
    return out;
  }
  return value;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const byLineCol = /line (\d+) column (\d+)/i.exec(msg);
    const byPos = /position (\d+)/i.exec(msg);
    let hint: string | undefined;
    if (byLineCol) {
      hint = `at line ${byLineCol[1]!}, column ${byLineCol[2]!}`;
    } else if (byPos) {
      const { line, column } = posToLineCol(text, Number(byPos[1]!));
      hint = `at line ${line}, column ${column}`;
    }
    throw new ToolError(msg.replace(/\s*\(line \d+ column \d+\)$/, ''), hint);
  }
}

function parseYamlText(text: string): unknown {
  try {
    return parseYaml(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const [first, ...rest] = msg.split('\n');
    // The first line already carries "at line L, column C"; the rest is a caret frame.
    throw new ToolError(first!.replace(/:\s*$/, ''), rest.join('\n').trim() || undefined);
  }
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  const text = input.text;
  if (!text.trim()) return { output: '' };

  const indent = o.indent === '4' ? 4 : 2;
  const sortKeys = o.sortKeys === true;
  let toYaml = o.mode === 'json-to-yaml';

  if (o.mode === 'auto') {
    try {
      JSON.parse(text);
      toYaml = true;
    } catch {
      toYaml = false;
    }
  }

  if (toYaml) {
    const value = parseJson(text);
    const output = stringifyYaml(sortKeys ? sortDeep(value) : value, { indent });
    return { output, render: 'code', language: 'yaml', filename: 'converted.yaml' };
  }

  const value = parseYamlText(text);
  const output = JSON.stringify(sortKeys ? sortDeep(value) : value, null, indent);
  return { output, render: 'code', language: 'json', filename: 'converted.json' };
}

const tool: TextToolModule = { meta, run };
export default tool;
