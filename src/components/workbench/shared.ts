/** DOM helpers shared by the text + file workbenches. */
import type { FileRunResult, OptionValues, OutputFile, TextRunResult } from '@/lib/types';
import { escapeHtml, formatBytes } from '@/lib/format';
import { downloadBlob } from '@/lib/files';

/** `MediaRecorder.isTypeSupported`, guarded for browsers without the API. */
export function isTypeSupported(type: string): boolean {
  try {
    return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type);
  } catch {
    return false;
  }
}

export function readOptions(root: ParentNode): OptionValues {
  const values: OptionValues = {};
  root.querySelectorAll<HTMLElement>('[data-opt-key]').forEach((el) => {
    const key = el.dataset.optKey!;
    const type = el.dataset.optType;
    if (type === 'boolean') {
      values[key] = (el as HTMLInputElement).checked;
    } else if (type === 'number') {
      values[key] = Number((el as HTMLInputElement).value);
    } else {
      values[key] = (el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
    }
  });
  return values;
}

export function applyShowWhen(root: ParentNode): void {
  const values = readOptions(root);
  root.querySelectorAll<HTMLElement>('[data-show-when]').forEach((wrap) => {
    try {
      const cond = JSON.parse(wrap.dataset.showWhen!) as { key: string; value: unknown };
      const shouldShow = values[cond.key] === cond.value;
      if (wrap.hidden === shouldShow) {
        // Visibility actually changed — replay a subtle, reduced-motion-aware
        // fade so an option appearing/disappearing is signposted (E7-T4).
        if (
          !shouldShow &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== true
        ) {
          wrap.classList.remove('tb-reveal');
          void wrap.offsetWidth;
          wrap.classList.add('tb-reveal');
        }
        wrap.hidden = !shouldShow;
      }
    } catch {
      /* ignore malformed condition */
    }
  });
}

export function bindRangeOutputs(root: ParentNode): void {
  root.querySelectorAll<HTMLInputElement>('input[type="range"][data-opt-key]').forEach((input) => {
    const out = root.querySelector<HTMLOutputElement>(`[data-range-out="${input.dataset.optKey}"]`);
    if (out) input.addEventListener('input', () => (out.value = input.value));
  });
}

export function showError(box: HTMLElement, message: string, hint?: string): void {
  box.hidden = false;
  box.innerHTML = `<strong class="font-semibold">${escapeHtml(message)}</strong>${
    hint ? `<br><span class="opacity-80">${escapeHtml(hint)}</span>` : ''
  }`;
}

export function clearError(box: HTMLElement): void {
  box.hidden = true;
  box.textContent = '';
}

/**
 * Show a toast via the layout's `window.toast` helper. Without it (and in
 * tests), log the message and surface it in the panel's `[data-error]` box so
 * copy/export failures are never silent.
 */
export function notify(message: string): void {
  if (window.toast) {
    window.toast(message);
    return;
  }
  console.warn(message);
  const box = document.querySelector<HTMLElement>('[data-error]');
  if (box) {
    box.textContent = message;
    box.hidden = false;
  }
}

/**
 * Declared-default state of every option control, captured at mount.
 *
 * Examples carry only the options they change; without a reset the values of
 * the previously clicked example leak into the next one (for instance a
 * `mode` or a `wildcard` flag stays on and the next example validates
 * against the wrong shape). Resetting to the rendered defaults first makes
 * every example self-contained.
 */
const initialOptions = new WeakMap<ParentNode, Map<string, string | boolean>>();

/** Remember the rendered defaults; call once, before any state is applied. */
export function snapshotOptions(root: ParentNode): void {
  const snapshot = new Map<string, string | boolean>();
  root.querySelectorAll<HTMLElement>('[data-opt-key]').forEach((el) => {
    const key = el.dataset.optKey;
    if (!key) return;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') snapshot.set(key, el.checked);
    else snapshot.set(key, (el as HTMLInputElement).value);
  });
  initialOptions.set(root, snapshot);
}

/** Restore every option control to its declared default. */
export function resetOptions(root: ParentNode): void {
  const snapshot = initialOptions.get(root);
  if (!snapshot) return;
  root.querySelectorAll<HTMLElement>('[data-opt-key]').forEach((el) => {
    const key = el.dataset.optKey;
    if (!key || !snapshot.has(key)) return;
    const value = snapshot.get(key)!;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      el.checked = Boolean(value);
    } else {
      (el as HTMLInputElement).value = String(value);
      const out = root.querySelector<HTMLOutputElement>(`[data-range-out="${key}"]`);
      if (out) out.value = String(value);
    }
  });
}

/**
 * Write a parsed options payload into the form controls (checkbox / select /
 * range / number / text / textarea). Shared by the example chips, the
 * remember-this-input restore and the shareable-hash restore.
 */
export function setOptions(root: ParentNode, values: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(values)) {
    const el = root.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-opt-key="${k}"]`);
    if (!el) continue;
    if ((el as HTMLInputElement).type === 'checkbox') {
      (el as HTMLInputElement).checked = Boolean(v);
      continue;
    }
    if (el instanceof HTMLSelectElement && v != null) {
      // An option no longer in the choices list must not blow up the select.
      if ([...el.options].some((o) => o.value === String(v))) el.value = String(v);
      continue;
    }
    el.value = String(v);
    // Range sliders keep an adjacent <output> label in sync.
    const out = root.querySelector<HTMLOutputElement>(`[data-range-out="${k}"]`);
    if (out) out.value = String(v);
  }
}

/**
 * Write a one-shot message into a panel's polite status region. Clearing first
 * and writing a frame later makes a repeat message a real change, so a second
 * identical result is still announced.
 */
export function announce(status: HTMLElement | null, message: string): void {
  if (!status) return;
  status.textContent = '';
  requestAnimationFrame(() => {
    status.textContent = message;
  });
}

/**
 * Reduced-motion-aware result reveal: fade + rise the freshly rendered block,
 * and announce the new result through the workbench's polite status region.
 * Honours `prefers-reduced-motion` (the transition itself is skipped).
 */
export function revealResult(host: HTMLElement, message = 'Result ready'): void {
  const status = host
    .closest('[data-result-wrap]')
    ?.parentElement?.querySelector<HTMLElement>('[data-result-status]');
  announce(status ?? null, message);
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  if (reduce) return;
  host.classList.remove('tb-reveal');
  // Force a reflow so re-running the same tool replays the transition.
  void host.offsetWidth;
  host.classList.add('tb-reveal');
}

/**
 * Rasterise an image data URL to a PNG blob via an offscreen `<img>` + `<canvas>`.
 * SVG must be drawn this way — `createImageBitmap` rejects SVG blobs in Chromium.
 *
 * `image.decode()` never settles in some Chromium builds (onload fires but the
 * promise hangs), so the load is driven by the `load`/`error` events with a
 * timeout backstop instead.
 */
async function imageToPngBlob(url: string, scale = 2): Promise<Blob> {
  const image = new Image();
  image.src = url;
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  let settled = false;
  const done = () => {
    if (!settled) {
      settled = true;
      resolve();
    }
  };
  image.onload = done;
  image.onerror = () => {
    if (!settled) {
      settled = true;
      reject(new Error('The image could not be loaded for rasterisation.'));
    }
  };
  setTimeout(() => {
    if (image.complete) done();
    else if (!settled) {
      settled = true;
      reject(new Error('The image took too long to load for rasterisation.'));
    }
  }, 10_000);
  await promise;
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed.'))), 'image/png'),
  );
}

/** Render a TextRunResult into `host`. Every branch is XSS-safe. */
export function renderTextResult(host: HTMLElement, result: TextRunResult): void {
  const kind = result.render ?? 'text';
  host.innerHTML = '';

  if (kind === 'image') {
    const wrap = document.createElement('div');
    wrap.className = 'flex flex-col items-start gap-3';
    const img = document.createElement('img');
    img.src = result.output;
    img.alt = 'Generated output';
    img.className = 'max-h-[420px] w-auto rounded-lg border';
    img.style.backgroundColor = '#fff';
    wrap.appendChild(img);

    // Vector results get an on-the-spot PNG rasteriser; the toolbar Download
    // still hands over the original SVG.
    if (result.output.startsWith('data:image/svg+xml')) {
      const base = (result.filename ?? 'image').replace(/\.svg$/i, '');
      const png = document.createElement('button');
      png.type = 'button';
      png.className = 'btn btn-ghost !py-1 !px-2 text-xs';
      png.textContent = 'Download PNG';
      png.addEventListener('click', () => {
        void (async () => {
          const label = png.textContent;
          png.disabled = true;
          png.textContent = 'Rendering…';
          try {
            const blob = await imageToPngBlob(result.output);
            const href = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = href;
            a.download = `${base}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(href), 1000);
          } catch {
            (window as unknown as { toast?: (m: string) => void }).toast?.('PNG export failed');
          } finally {
            png.disabled = false;
            png.textContent = label;
          }
        })();
      });
      wrap.appendChild(png);
    }

    host.appendChild(wrap);
    return;
  }

  if (kind === 'audio') {
    const wrap = document.createElement('div');
    wrap.className = 'flex flex-wrap items-center gap-3';
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.src = result.output; // set via property, never innerHTML (XSS-safe)
    audio.preload = 'metadata';
    wrap.appendChild(audio);
    if (result.filename) {
      const dl = document.createElement('a');
      dl.href = result.output;
      dl.download = result.filename;
      dl.className = 'btn btn-ghost !py-1 !px-2 text-xs';
      dl.textContent = `Download ${result.filename}`;
      wrap.appendChild(dl);
    }
    host.appendChild(wrap);
    return;
  }

  if (kind === 'colors') {
    let colors: string[] = [];
    try {
      colors = JSON.parse(result.output);
    } catch {
      colors = [];
    }
    const grid = document.createElement('div');
    grid.className = 'flex flex-wrap gap-2';
    colors.forEach((c) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.title = `Copy ${c}`;
      sw.className = 'h-16 w-24 rounded-lg border text-[11px] font-mono';
      sw.style.backgroundColor = c;
      sw.style.color = readableOn(c);
      sw.textContent = c;
      sw.addEventListener('click', () => navigator.clipboard?.writeText(c));
      grid.appendChild(sw);
    });
    host.appendChild(grid);
    return;
  }

  if (kind === 'table') {
    let data: { headers: string[]; rows: string[][] } = { headers: [], rows: [] };
    try {
      data = JSON.parse(result.output);
    } catch {
      /* fall back to text */
    }
    const wrap = document.createElement('div');
    wrap.className = 'overflow-x-auto rounded-lg border';
    const table = document.createElement('table');
    table.className = 'w-full text-left text-sm';
    const thead = document.createElement('thead');
    thead.innerHTML = `<tr>${data.headers
      .map(
        (h) =>
          `<th scope="col" class="border-b bg-[rgb(var(--bg-subtle))] px-3 py-2 text-left font-semibold text-[rgb(var(--text))]">${escapeHtml(h)}</th>`,
      )
      .join('')}</tr>`;
    const tbody = document.createElement('tbody');
    tbody.innerHTML = data.rows
      .map(
        (r) =>
          `<tr>${r.map((c) => `<td class="border-b px-3 py-1.5 align-top font-mono text-xs text-[rgb(var(--text))]">${escapeHtml(String(c))}</td>`).join('')}</tr>`,
      )
      .join('');
    table.append(thead, tbody);
    wrap.appendChild(table);
    host.appendChild(wrap);
    return;
  }

  if (kind === 'diff') {
    const pre = document.createElement('pre');
    pre.className = 'overflow-x-auto rounded-lg border p-3 text-xs leading-relaxed';
    pre.innerHTML = result.output
      .split('\n')
      .map((line) => {
        const safe = escapeHtml(line);
        if (line.startsWith('+') && !line.startsWith('+++'))
          return `<span style="color: rgb(var(--accent))">${safe}</span>`;
        if (line.startsWith('-') && !line.startsWith('---'))
          return `<span style="color: rgb(var(--danger))">${safe}</span>`;
        if (line.startsWith('@@'))
          return `<span class="text-[rgb(var(--text-faint))]">${safe}</span>`;
        return safe;
      })
      .join('\n');
    host.appendChild(pre);
    return;
  }

  // text / code / html-escaped → read-only textarea for easy select+copy
  const ta = document.createElement('textarea');
  ta.readOnly = true;
  ta.className = 'field';
  ta.setAttribute('aria-label', 'Result output');
  ta.rows = Math.min(20, Math.max(4, result.output.split('\n').length + 1));
  ta.value = result.output;
  host.appendChild(ta);
  if (kind === 'code' && result.language) {
    const tag = document.createElement('span');
    tag.className = 'chip mt-2';
    tag.textContent = result.language;
    host.appendChild(tag);
  }
}

function readableOn(bg: string): string {
  // crude luminance check for swatch label colour
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(bg.trim());
  if (!m || !m[1] || !m[2] || !m[3]) return '#000';
  const lin = (hex: string) => {
    const c = parseInt(hex, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const L = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
  return L > 0.4 ? '#000' : '#fff';
}

/* -------------------------------------------------------------------------- */
/*  File results                                                               */
/* -------------------------------------------------------------------------- */

export interface RenderFileOutputsOptions {
  /** List element that receives one row per output file. */
  host: Element | null;
  /** List element that receives warnings + notes. */
  notes?: Element | null;
  /**
   * Row shape: `preview` (large image), `thumb` (40 px thumbnail),
   * `plain` (filename only) or `row` (compact, non-list row).
   */
  layout?: 'preview' | 'thumb' | 'plain' | 'row';
  /** Object URLs created for previews, so the caller can revoke them later. */
  urls?: Set<string>;
  /** Thumbnail source; defaults to an object URL of the blob. */
  thumbUrl?: (output: OutputFile) => string | undefined;
  /** Extra classes for the thumbnail. */
  thumbClass?: string;
  /** `muted` renders every note (warnings included) in the muted style. */
  notesStyle?: 'standard' | 'muted' | 'plain';
  /** Set false to drop `result.warnings` (recorder panels). */
  showWarnings?: boolean;
  /** Keep only these filename extensions, in this order. */
  order?: string[];
  /** Render `result.report` here with `renderTextResult` (hidden when absent). */
  report?: HTMLElement | null;
  /** Render `result.report.output` as plain text here. */
  reportText?: HTMLElement | null;
}

/** The outputs to show, optionally filtered/ordered by filename extension. */
function outputRows(result: FileRunResult, order?: string[]): OutputFile[] {
  if (!order) return result.outputs;
  return order
    .map((ext) => result.outputs.find((o) => o.filename.toLowerCase().endsWith(`.${ext}`)))
    .filter((o): o is OutputFile => o !== undefined);
}

/** One result row; `Save` downloads the blob. */
function outputRow(
  output: OutputFile,
  layout: NonNullable<RenderFileOutputsOptions['layout']>,
  opts: RenderFileOutputsOptions,
): HTMLElement {
  const row = document.createElement(layout === 'row' ? 'div' : 'li');
  const name = document.createElement('span');
  name.textContent = `${output.filename} · ${formatBytes(output.blob.size)}`;
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = 'Save';
  save.addEventListener('click', () => downloadBlob(output.blob, output.filename));

  if (layout === 'preview') {
    row.className = 'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2';
    const preview = document.createElement('img');
    const url = URL.createObjectURL(output.blob);
    opts.urls?.add(url);
    preview.src = url;
    preview.alt = `Preview of ${output.filename}`;
    preview.className = 'max-h-64 w-auto rounded border';
    name.className = 'min-w-0 flex-1 truncate text-sm';
    save.className = 'btn btn-subtle btn-sm shrink-0';
    row.append(preview, name, save);
    return row;
  }

  if (layout === 'thumb') {
    row.className = 'flex items-center justify-between gap-3 rounded-lg border px-3 py-2';
    const left = document.createElement('div');
    left.className = 'flex min-w-0 items-center gap-3';
    const src = opts.thumbUrl ? opts.thumbUrl(output) : URL.createObjectURL(output.blob);
    if (src) {
      if (src.startsWith('blob:')) opts.urls?.add(src);
      const thumb = document.createElement('img');
      thumb.src = src;
      thumb.alt = '';
      thumb.className = opts.thumbClass ?? 'h-10 w-10 rounded object-cover';
      left.append(thumb);
    }
    name.className = 'truncate text-sm';
    save.className = 'btn btn-subtle btn-sm shrink-0';
    left.append(name);
    row.append(left, save);
    return row;
  }

  if (layout === 'row') {
    row.className = 'flex items-center gap-2';
    name.className = 'min-w-0 flex-1 truncate text-sm';
    save.className = 'btn btn-subtle btn-sm';
    row.append(name, save);
    return row;
  }

  row.className = 'flex items-center justify-between gap-3 rounded-lg border px-3 py-2';
  name.className = 'truncate text-sm';
  save.className = 'btn btn-subtle btn-sm shrink-0';
  row.append(name, save);
  return row;
}

/** Render a file tool's outputs, warnings, notes and inline report. */
export function renderFileOutputs(result: FileRunResult, opts: RenderFileOutputsOptions): void {
  if (opts.report) {
    if (result.report) {
      renderTextResult(opts.report, {
        output: result.report.output,
        render: result.report.render,
        language: result.report.language,
      });
      opts.report.hidden = false;
    } else {
      opts.report.hidden = true;
      opts.report.innerHTML = '';
    }
  }
  if (opts.reportText) opts.reportText.textContent = result.report?.output ?? '';

  if (opts.host) {
    opts.host.innerHTML = '';
    const layout = opts.layout ?? 'plain';
    for (const output of outputRows(result, opts.order)) {
      opts.host.append(outputRow(output, layout, opts));
    }
  }

  if (opts.notes) {
    opts.notes.innerHTML = '';
    const style = opts.notesStyle ?? 'standard';
    const warnings = opts.showWarnings === false ? [] : (result.warnings ?? []);
    for (const warning of warnings) {
      const li = document.createElement('li');
      if (style === 'standard') li.style.color = 'rgb(var(--warning))';
      else if (style === 'muted') li.className = 'text-[rgb(var(--text-muted))]';
      li.textContent = style === 'plain' ? warning : `⚠ ${warning}`;
      opts.notes.append(li);
    }
    for (const note of result.notes ?? []) {
      const li = document.createElement('li');
      if (style !== 'plain') li.className = 'text-[rgb(var(--text-muted))]';
      li.textContent = note;
      opts.notes.append(li);
    }
  }
}

/** Render a result's stats as `<span>` pairs (textContent, never HTML). */
export function renderStats(host: Element | null, stats?: Record<string, string | number>): void {
  if (!host) return;
  host.innerHTML = '';
  for (const [key, value] of Object.entries(stats ?? {})) {
    const span = document.createElement('span');
    const label = document.createElement('span');
    label.className = 'font-medium text-[rgb(var(--text))]';
    label.textContent = `${key}:`;
    span.append(label, ` ${value}`);
    host.append(span);
  }
}

/* -------------------------------------------------------------------------- */
/*  Run lifecycle                                                              */
/* -------------------------------------------------------------------------- */

export interface RunUi {
  runBtn?: HTMLButtonElement | null;
  cancelBtn?: HTMLButtonElement | null;
  progressWrap?: HTMLElement | null;
  progressBar?: HTMLElement | null;
  progressMsg?: HTMLElement | null;
  errorBox?: HTMLElement | null;
  resultWrap?: HTMLElement | null;
}

export interface RunConfig<T> {
  ui: RunUi;
  /** The work: receives the abort signal and a progress reporter. */
  task: (
    signal: AbortSignal,
    onProgress: (fraction: number, message?: string) => void,
  ) => Promise<T>;
  onResult: (result: T) => void;
  /** Fallback error message when the thrown error carries none. */
  failureMessage: string;
  /** Text shown in the progress region while running. Default `Working…`. */
  workingMessage?: string;
  /** Set `aria-busy` on the run button while running. */
  busy?: boolean;
  /** Custom progress painter. Default: bar width + `message — pct%`. */
  onProgress?: (fraction: number, message: string | undefined) => void;
  /** Runs after the UI is reset and before the task starts. */
  onStart?: () => void;
  /** Restore the run button's own disabled state after the run. */
  onDone?: () => void;
  /** AbortError branch. Default: write `Cancelled` into the progress message. */
  onAbort?: () => void;
  /** Any other error, before the default `showError`. */
  onError?: (error: Error & { hint?: string }) => void;
}

export interface RunHandle {
  /** Start a run, aborting any in-flight one. */
  run(): Promise<void>;
  /** Abort the in-flight run. */
  abort(): void;
  /** Abort and invalidate, so a late reply can never publish a result. */
  invalidate(): void;
}

/**
 * The shared panel run lifecycle: one generation counter, one AbortController,
 * busy/disabled state, progress painting and the AbortError branch.
 */
export function createRun<T>(config: RunConfig<T>): RunHandle {
  const { ui } = config;
  let controller: AbortController | null = null;
  let generation = 0;

  async function run(): Promise<void> {
    controller?.abort();
    const current = ++generation;
    controller = new AbortController();

    if (ui.errorBox) clearError(ui.errorBox);
    if (ui.runBtn) {
      ui.runBtn.disabled = true;
      if (config.busy) ui.runBtn.setAttribute('aria-busy', 'true');
    }
    if (ui.cancelBtn) ui.cancelBtn.hidden = false;
    if (ui.progressWrap) ui.progressWrap.hidden = false;
    if (ui.progressBar) ui.progressBar.style.width = '0%';
    if (ui.progressMsg) ui.progressMsg.textContent = config.workingMessage ?? 'Working…';
    if (ui.resultWrap) ui.resultWrap.hidden = true;
    config.onStart?.();

    try {
      const result = await config.task(controller.signal, (fraction, message) => {
        // A cancelled run must not paint progress over the "Cancelled" message.
        if (current !== generation || controller?.signal.aborted) return;
        if (config.onProgress) {
          config.onProgress(fraction, message);
          return;
        }
        const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
        if (ui.progressBar) ui.progressBar.style.width = `${pct}%`;
        if (ui.progressMsg)
          ui.progressMsg.textContent = message ? `${message} — ${pct}%` : `${pct}%`;
      });
      if (current !== generation) return;
      if (ui.progressBar) ui.progressBar.style.width = '100%';
      if (ui.progressMsg) ui.progressMsg.textContent = 'Done';
      config.onResult(result);
    } catch (error) {
      if (current !== generation) return;
      const err = error as Error & { hint?: string };
      if (err.name === 'AbortError') {
        if (config.onAbort) config.onAbort();
        else if (ui.progressMsg) ui.progressMsg.textContent = 'Cancelled';
      } else if (config.onError) {
        config.onError(err);
      } else if (ui.errorBox) {
        showError(ui.errorBox, err.message || config.failureMessage, err.hint);
      }
    } finally {
      if (current === generation) {
        if (ui.runBtn) {
          ui.runBtn.disabled = false;
          ui.runBtn.removeAttribute('aria-busy');
        }
        if (ui.cancelBtn) ui.cancelBtn.hidden = true;
        controller = null;
        config.onDone?.();
      }
    }
  }

  return {
    run,
    abort: () => controller?.abort(),
    invalidate: () => {
      generation += 1;
      controller?.abort();
      controller = null;
    },
  };
}
