import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './word-counter.meta';

/** Words are letter/number runs, keeping internal apostrophes ("don't"). */
function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];
}

/** Vowel-group approximation with a silent trailing "e" removed. */
function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  const groups = w.match(/[aeiouy]+/g)?.length ?? 0;
  return Math.max(1, groups - (/[^aeiouy]e$/.test(w) ? 1 : 0));
}

function duration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} sec`;
  return `${(seconds / 60).toFixed(1)} min`;
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  const topN = Number(o.topN);
  if (!Number.isInteger(topN) || topN < 1) {
    throw new ToolError('Frequent words must be a positive whole number.', 'Try 10.');
  }
  if (!input.text.trim()) return { output: '' };

  const text = input.text;
  const tokens = words(text);
  const lower = tokens.map((w) => w.toLowerCase());

  const characters = [...text].length;
  const charactersNoSpaces = [...text.replace(/\s/g, '')].length;
  const sentences = (text.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? []).filter((s) => s.trim()).length;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const lines = text.split(/\r\n|\r|\n/).length;
  const bytes = new TextEncoder().encode(text).length;
  const wordCount = tokens.length;
  const syllableCount = lower.reduce((sum, w) => sum + syllables(w), 0);

  const avgWordLength = wordCount
    ? lower.reduce((sum, w) => sum + [...w].length, 0) / wordCount
    : 0;
  const readingSeconds = (wordCount / 225) * 60;
  const speakingSeconds = (wordCount / 135) * 60;
  const flesch =
    wordCount && sentences
      ? 206.835 - 1.015 * (wordCount / sentences) - 84.6 * (syllableCount / wordCount)
      : 0;

  const counts = new Map<string, number>();
  for (const w of lower) counts.set(w, (counts.get(w) ?? 0) + 1);
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topN);

  const rows: [string, string][] = [
    ['Words', String(wordCount)],
    ['Characters', String(characters)],
    ['Characters (no spaces)', String(charactersNoSpaces)],
    ['Sentences', String(sentences)],
    ['Paragraphs', String(paragraphs)],
    ['Lines', String(lines)],
    ['UTF-8 bytes', String(bytes)],
    ['Average word length', avgWordLength.toFixed(2)],
    ['Reading time', `${duration(readingSeconds)} (225 wpm)`],
    ['Speaking time', `${duration(speakingSeconds)} (135 wpm)`],
    ['Flesch reading ease', flesch.toFixed(1)],
  ];
  const labelWidth = Math.max(...rows.map(([label]) => label.length + 1));
  const report = rows.map(([label, value]) => `${(label + ':').padEnd(labelWidth + 1)}${value}`);

  if (top.length) {
    const indexWidth = String(top.length).length;
    const wordWidth = Math.max(...top.map(([w]) => w.length));
    report.push(
      '',
      `Top words (${top.length} of ${counts.size})`,
      ...top.map(
        ([word, count], i) =>
          `${String(i + 1).padStart(indexWidth)}. ${word.padEnd(wordWidth)}  ${count}`,
      ),
    );
  }

  return {
    output: report.join('\n'),
    stats: {
      words: wordCount,
      characters,
      charactersNoSpaces,
      sentences,
      paragraphs,
      lines,
      bytes,
      averageWordLength: Number(avgWordLength.toFixed(2)),
      readingTime: duration(readingSeconds),
      speakingTime: duration(speakingSeconds),
      fleschReadingEase: Number(flesch.toFixed(1)),
    },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
