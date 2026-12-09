import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './lorem-ipsum.meta';

/** The canonical Latin filler vocabulary, in the order it first appears in Cicero. */
const WORDS = (
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut ' +
  'labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris ' +
  'nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse ' +
  'cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui ' +
  'officia deserunt mollit anim id est laborum'
).split(' ');

const CLASSIC =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';

const UNITS = ['paragraphs', 'sentences', 'words', 'bullets'];
const FORMATS = ['plain', 'html', 'markdown', 'json'];

/** Deterministic PRNG: the same seed always produces the same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rand: () => number, list: string[]): string =>
  list[Math.floor(rand() * list.length)]!;

function sentence(rand: () => number, min = 5, max = 12): string {
  const n = min + Math.floor(rand() * (max - min + 1));
  const words = Array.from({ length: n }, () => pick(rand, WORDS));
  words[0] = words[0]!.charAt(0).toUpperCase() + words[0]!.slice(1);
  return `${words.join(' ')}.`;
}

function generate(unit: string, count: number, classic: boolean, rand: () => number): string[] {
  if (unit === 'words') {
    const words: string[] = [];
    if (classic) words.push(...CLASSIC.replace(/[,.]/g, '').split(' '));
    while (words.length < count) words.push(pick(rand, WORDS));
    return words.slice(0, count);
  }

  const units: string[] = [];
  for (let i = 0; i < count; i++) {
    if (unit === 'sentences') {
      units.push(i === 0 && classic ? CLASSIC : sentence(rand));
    } else if (unit === 'bullets') {
      units.push(i === 0 && classic ? CLASSIC : sentence(rand, 4, 8));
    } else {
      const sentences = 3 + Math.floor(rand() * 4);
      const body = Array.from({ length: sentences }, (_, j) =>
        i === 0 && j === 0 && classic ? CLASSIC : sentence(rand),
      );
      units.push(body.join(' '));
    }
  }
  return units;
}

function render(units: string[], unit: string, format: string): string {
  if (format === 'json') return JSON.stringify(units, null, 2);

  if (format === 'html') {
    if (unit === 'bullets') {
      return `<ul>\n${units.map((u) => `  <li>${u}</li>`).join('\n')}\n</ul>`;
    }
    if (unit === 'paragraphs') return units.map((u) => `<p>${u}</p>`).join('\n');
    return `<p>${units.join(' ')}</p>`;
  }

  if (unit === 'bullets') return units.map((u) => `- ${u}`).join('\n');
  if (unit === 'paragraphs') return units.join('\n\n');
  return units.join(' ');
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);

  const unit = String(o.unit);
  if (!UNITS.includes(unit)) {
    throw new ToolError(`Unknown unit “${unit}”.`, `Use one of: ${UNITS.join(', ')}.`);
  }
  const format = String(o.format);
  if (!FORMATS.includes(format)) {
    throw new ToolError(`Unknown format “${format}”.`, `Use one of: ${FORMATS.join(', ')}.`);
  }

  const count = Number(o.count);
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw new ToolError('Count must be a whole number from 1 to 100.');
  }

  const seed = Number(o.seed);
  if (!Number.isFinite(seed)) throw new ToolError('Seed must be a number.');

  const units = generate(unit, count, Boolean(o.classic), mulberry32(seed));
  const output = render(units, unit, format);

  return {
    output,
    render: format === 'json' || format === 'html' ? 'code' : 'text',
    language: format === 'json' ? 'json' : format === 'html' ? 'html' : undefined,
    filename:
      format === 'json'
        ? 'lorem-ipsum.json'
        : format === 'html'
          ? 'lorem-ipsum.html'
          : 'lorem-ipsum.txt',
    stats: { [unit]: count },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
