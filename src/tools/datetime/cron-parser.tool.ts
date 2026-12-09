import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './cron-parser.meta';

/**
 * Five-field cron parser and next-run calculator.
 *
 * Times are evaluated on the visitor's local wall clock (`Date` setters), so a
 * daylight-saving jump can skip or repeat a run — the same thing a local cron
 * daemon does. The scan is bounded to five years, which is enough to reach the
 * next leap-day run.
 */

const MAX_SCAN_MINUTES = 5 * 366 * 24 * 60;

interface Spec {
  label: string;
  min: number;
  max: number;
  /** Upper bound used by `*` (day of week stops at 6 because 7 is Sunday). */
  starMax?: number;
  names?: Record<string, number>;
  /** Values are taken modulo this (day of week: 7 → 0). */
  mod?: number;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
const DAY_NAMES: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

const MINUTE: Spec = { label: 'minute', min: 0, max: 59 };
const HOUR: Spec = { label: 'hour', min: 0, max: 23 };
const DAY_OF_MONTH: Spec = { label: 'day-of-month', min: 1, max: 31 };
const MONTH: Spec = { label: 'month', min: 1, max: 12, names: MONTH_NAMES };
const DAY_OF_WEEK: Spec = {
  label: 'day-of-week',
  min: 0,
  max: 7,
  starMax: 6,
  names: DAY_NAMES,
  mod: 7,
};

export interface CronField {
  /** Sorted, de-duplicated values. */
  values: number[];
  /** The field was written as `*`, so it does not restrict the day rule. */
  wildcard: boolean;
}

export interface ParsedCron {
  expression: string;
  minute: CronField;
  hour: CronField;
  dayOfMonth: CronField;
  month: CronField;
  dayOfWeek: CronField;
}

const HINT =
  'Use *, a number, a range (1-5), a step (*/15 or 0-30/5) or a comma list. Month and weekday names work too (jan-dec, sun-sat).';

function fieldError(message: string, _spec: Spec): ToolError {
  return new ToolError(message, HINT);
}

function valueOf(token: string, spec: Spec): number {
  const key = token.toLowerCase();
  const named = spec.names?.[key];
  if (named !== undefined) return named;
  if (!/^\d+$/.test(key)) {
    throw new ToolError(
      `“${token}” is not a valid value in the ${spec.label} field.`,
      spec.names ? `${HINT} Valid names: ${Object.keys(spec.names).join(', ')}.` : HINT,
    );
  }
  const n = Number(key);
  if (n < spec.min || n > spec.max) {
    throw new ToolError(
      `Value ${n} is out of range for the ${spec.label} field (${spec.min}-${spec.max}).`,
      spec.label === 'day-of-week'
        ? 'Day of week accepts 0-7, where both 0 and 7 are Sunday.'
        : HINT,
    );
  }
  return n;
}

function parseField(text: string, spec: Spec): CronField {
  const values = new Set<number>();
  for (const raw of text.split(',')) {
    if (!raw) throw fieldError(`Empty entry in the ${spec.label} field.`, spec);
    let base = raw;
    let step = 1;
    const slash = raw.indexOf('/');
    if (slash !== -1) {
      base = raw.slice(0, slash);
      const stepText = raw.slice(slash + 1);
      if (!/^\d+$/.test(stepText) || Number(stepText) < 1) {
        throw fieldError(`“/${stepText}” is not a valid step in the ${spec.label} field.`, spec);
      }
      step = Number(stepText);
    }
    if (!base) throw fieldError(`Missing value before “/” in the ${spec.label} field.`, spec);

    let start: number;
    let end: number;
    if (base === '*') {
      start = spec.min;
      end = spec.starMax ?? spec.max;
    } else if (base.includes('-')) {
      const bounds = base.split('-');
      if (bounds.length !== 2 || !bounds[0] || !bounds[1]) {
        throw fieldError(`“${base}” is not a valid range in the ${spec.label} field.`, spec);
      }
      start = valueOf(bounds[0], spec);
      end = valueOf(bounds[1], spec);
      if (start > end) {
        throw fieldError(`Range “${base}” in the ${spec.label} field runs backwards.`, spec);
      }
    } else {
      start = valueOf(base, spec);
      end = slash === -1 ? start : (spec.starMax ?? spec.max);
    }

    for (let v = start; v <= end; v += step) {
      values.add(spec.mod ? v % spec.mod : v);
    }
  }
  return {
    values: [...values].sort((a, b) => a - b),
    wildcard: text === '*',
  };
}

export function parseCron(expr: string): ParsedCron {
  const fields = expr.trim().split(/\s+/).filter(Boolean);
  if (fields.length !== 5) {
    throw new ToolError(
      `A cron expression has 5 fields (minute hour day-of-month month day-of-week); got ${fields.length}.`,
      'Example: 0 9 * * 1-5',
    );
  }
  return {
    expression: fields.join(' '),
    minute: parseField(fields[0]!, MINUTE),
    hour: parseField(fields[1]!, HOUR),
    dayOfMonth: parseField(fields[2]!, DAY_OF_MONTH),
    month: parseField(fields[3]!, MONTH),
    dayOfWeek: parseField(fields[4]!, DAY_OF_WEEK),
  };
}

function matches(p: ParsedCron, d: Date): boolean {
  if (!p.minute.values.includes(d.getMinutes())) return false;
  if (!p.hour.values.includes(d.getHours())) return false;
  if (!p.month.values.includes(d.getMonth() + 1)) return false;
  const domOk = p.dayOfMonth.values.includes(d.getDate());
  const dowOk = p.dayOfWeek.values.includes(d.getDay());
  // Vixie cron: two restricted day fields are OR-ed; otherwise both must match.
  const dayOk = p.dayOfMonth.wildcard || p.dayOfWeek.wildcard ? domOk && dowOk : domOk || dowOk;
  return dayOk;
}

/** The first `count` matching instants strictly after `from`, in local time. */
export function nextRuns(parsed: ParsedCron, from: Date, count: number): Date[] {
  const runs: Date[] = [];
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  for (let i = 0; i < MAX_SCAN_MINUTES && runs.length < count; i += 1) {
    if (matches(parsed, cursor)) runs.push(new Date(cursor.getTime()));
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return runs;
}

const pad = (n: number) => String(n).padStart(2, '0');

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function isConsecutive(values: number[]): boolean {
  return values.every((v, i) => i === 0 || v === values[i - 1]! + 1);
}

/** Step of an arithmetic progression that covers `min`..`max`, else null. */
function fullStep(values: number[], min: number, max: number): number | null {
  if (values.length < 2 || values[0] !== min) return null;
  const step = values[1]! - values[0]!;
  if (step < 1) return null;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i]! - values[i - 1]! !== step) return null;
  }
  return values.at(-1)! + step > max ? step : null;
}

function hourPhrase(hours: number[]): string {
  if (hours.length === 1) return `hour ${hours[0]}`;
  if (isConsecutive(hours) && hours.length > 2) return `hours ${hours[0]} through ${hours.at(-1)}`;
  return `hours ${joinList(hours.map(String))}`;
}

function minutePhrase(minutes: number[]): string {
  if (minutes.length === 1) return `minute ${minutes[0]}`;
  return `minutes ${joinList(minutes.map(String))}`;
}

function describeTime(p: ParsedCron): string {
  const minutes = p.minute.values;
  const hours = p.hour.values;
  const hourFull = hours.length === 24;
  const step = fullStep(minutes, 0, 59);
  if (step) {
    const every = step === 1 ? 'Every minute' : `Every ${step} minutes`;
    return hourFull ? every : `${every} during ${hourPhrase(hours)}`;
  }
  if (hourFull) {
    return minutes.length === 1
      ? `Every hour at minute ${minutes[0]}`
      : `Every hour at ${minutePhrase(minutes)}`;
  }
  const times = hours.flatMap((h) => minutes.map((m) => `${pad(h)}:${pad(m)}`));
  if (times.length <= 8) return `At ${joinList(times)}`;
  return `At ${minutePhrase(minutes)} past ${hourPhrase(hours)}`;
}

function domPhrase(values: number[]): string {
  const head = values.length === 1 ? 'day' : 'days';
  if (isConsecutive(values) && values.length > 2) {
    return `${head} ${values[0]} through ${values.at(-1)}`;
  }
  return `${head} ${joinList(values.map(String))}`;
}

function dowPhrase(values: number[]): string {
  if (isConsecutive(values) && values.length > 2) {
    return `${DAYS[values[0]!]} through ${DAYS[values.at(-1)!]}`;
  }
  return joinList(values.map((v) => DAYS[v]!));
}

function monthPhrase(values: number[]): string {
  const names = values.map((v) => MONTHS[v - 1]!);
  if (isConsecutive(values) && values.length > 2) {
    return `from ${names[0]} through ${names.at(-1)}`;
  }
  return `in ${joinList(names)}`;
}

function describeDay(p: ParsedCron): string {
  const domRestricted = !p.dayOfMonth.wildcard;
  const dowRestricted = !p.dayOfWeek.wildcard;
  const monthRestricted = !p.month.wildcard;
  const month = monthRestricted ? ` ${monthPhrase(p.month.values)}` : '';
  if (domRestricted && dowRestricted) {
    return `on ${domPhrase(p.dayOfMonth.values)} of the month or on ${dowPhrase(p.dayOfWeek.values)}${month}`;
  }
  if (domRestricted) {
    return `on ${domPhrase(p.dayOfMonth.values)} of ${monthRestricted ? 'the month' : 'every month'}${month}`;
  }
  if (dowRestricted) return `on ${dowPhrase(p.dayOfWeek.values)}${month}`;
  return `every day${month}`;
}

function describe(p: ParsedCron): string {
  const sentence = `${describeTime(p)}, ${describeDay(p)}.`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

function resolvedText(
  values: number[],
  min: number,
  max: number,
  unit: string,
  names?: string[],
): string {
  if (values.length === max - min + 1) {
    const span = names ? `${names[0]}–${names.at(-1)}` : `${min}–${max}`;
    return `every ${unit} (${span})`;
  }
  return values.map((v) => (names ? names[v - min]! : String(v))).join(', ');
}

function toIsoLocal(d: Date): string {
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

function parseFrom(text: string): Date {
  const trimmed = text.trim();
  if (!trimmed) return new Date();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const d = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(trimmed);
  if (Number.isNaN(d.getTime())) {
    throw new ToolError(
      `“${trimmed}” is not a valid start date.`,
      'Try 2026-01-31 or 2026-01-31T09:00:00.',
    );
  }
  return d;
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  if (!input.text.trim()) return { output: '' };

  const parsed = parseCron(input.text);
  const count = Math.trunc(Number(o.count));
  if (!Number.isFinite(count) || count < 1 || count > 20) {
    throw new ToolError(
      'Number of runs must be between 1 and 20.',
      'Pick a whole number from 1 to 20.',
    );
  }
  const from = parseFrom(String(o.from ?? ''));
  const runs = nextRuns(parsed, from, count);

  const rows: string[][] = [
    ['Expression', parsed.expression],
    ['Meaning', describe(parsed)],
    ...runs.map((d, i) => [`Next run ${i + 1}`, toIsoLocal(d)]),
  ];
  if (String(o.from ?? '').trim()) rows.push(['Starting from', toIsoLocal(from)]);
  rows.push(
    ['Minute', resolvedText(parsed.minute.values, 0, 59, 'minute')],
    ['Hour', resolvedText(parsed.hour.values, 0, 23, 'hour')],
    ['Day of month', resolvedText(parsed.dayOfMonth.values, 1, 31, 'day')],
    ['Month', resolvedText(parsed.month.values, 1, 12, 'month', MONTHS_SHORT)],
    ['Day of week', resolvedText(parsed.dayOfWeek.values, 0, 6, 'day', DAYS_SHORT)],
  );

  const result: TextRunResult = {
    output: JSON.stringify({ headers: ['Field', 'Value'], rows }),
    render: 'table',
    stats: { runs: runs.length },
  };
  if (runs.length < count) {
    result.notes = ['No further runs were found within five years of the start date.'];
  }
  return result;
}

const tool: TextToolModule = { meta, run };
export default tool;
