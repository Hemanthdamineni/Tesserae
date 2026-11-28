/**
 * The Document Scanner panel.
 *
 * Owns the page list and the corner editor: each photo is shown on a canvas
 * with four draggable handles, and the normalised corners travel to the tool as
 * JSON. Flattening, tone mapping and PDF assembly happen in
 * `document-scanner.tool.ts` — this module only touches the DOM.
 */
import type { FileRunResult, OptionValues } from '@/lib/types';
import { createDropZone, downloadBlob, validateFileSelection } from '@/lib/files';
import { formatBytes } from '@/lib/format';
import { runToolById } from '@/lib/worker/client';
import {
  applyShowWhen,
  bindRangeOutputs,
  clearError,
  readOptions,
  showError,
} from '@/components/workbench/shared';

export interface ScanCorner {
  x: number;
  y: number;
}

export interface ScanPageState {
  file: File;
  bitmap: ImageBitmap;
  /** Object URL of the original file, used for the thumbnail. */
  url: string;
  /** Normalised corners in reading order: TL, TR, BR, BL. */
  corners: ScanCorner[];
}

const CORNER_NAMES = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
const CORNER_STEP = 0.004;
const HIT_RADIUS = 24;
/** Longest preview edge; corners are normalised, so the editor never needs full resolution. */
const PREVIEW_MAX = 1400;

/**
 * Decode a page for the editor at preview resolution. The tool re-decodes the
 * original file at full resolution when it scans, so holding twenty 12 MP
 * bitmaps here would only risk running the tab out of memory.
 */
async function decodePreview(file: File): Promise<ImageBitmap> {
  let full: ImageBitmap;
  try {
    full = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    full = await createImageBitmap(file);
  }
  const scale = Math.min(1, PREVIEW_MAX / Math.max(full.width, full.height));
  if (scale === 1) return full;
  try {
    return await createImageBitmap(full, {
      resizeWidth: Math.max(1, Math.round(full.width * scale)),
      resizeHeight: Math.max(1, Math.round(full.height * scale)),
      resizeQuality: 'high',
    });
  } finally {
    full.close();
  }
}

/** Corners at the image edges — the starting position for a new page. */
export function defaultCorners(): ScanCorner[] {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
}

/** The per-page corner JSON the tool's `corners` option expects. */
export function cornersToJson(pages: { corners: ScanCorner[] }[]): string {
  return JSON.stringify(pages.map((page) => page.corners.map((c) => [c.x, c.y])));
}

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

function need<T extends Element>(parent: ParentNode, selector: string): T {
  const el = parent.querySelector<T>(selector);
  if (!el) throw new Error(`document-scanner panel is missing ${selector}`);
  return el;
}

export function mountDocumentScannerPanel(root: HTMLElement): void {
  const toolId = root.dataset.toolId || 'document-scanner';
  const accept = root.dataset.accept || 'image/*';

  const dropEl = need<HTMLElement>(root, '[data-drop]');
  const listEl = need<HTMLUListElement>(root, '[data-page-list]');
  const pageStatus = need<HTMLElement>(root, '[data-page-status]');
  const editorWrap = need<HTMLElement>(root, '[data-editor-wrap]');
  const canvas = need<HTMLCanvasElement>(root, '[data-scan-canvas]');
  const cornerStatus = need<HTMLElement>(root, '[data-corner-status]');
  const resetCornersBtn = need<HTMLButtonElement>(root, '[data-reset-corners]');
  const runBtn = need<HTMLButtonElement>(root, '[data-run]');
  const cancelBtn = need<HTMLButtonElement>(root, '[data-cancel]');
  const resetBtn = need<HTMLButtonElement>(root, '[data-reset]');
  const errorBox = need<HTMLElement>(root, '[data-error]');
  const progressWrap = need<HTMLElement>(root, '[data-progress-wrap]');
  const progressBar = need<HTMLElement>(root, '[data-progress-bar]');
  const progressMsg = need<HTMLElement>(root, '[data-progress-msg]');
  const resultWrap = need<HTMLElement>(root, '[data-result-wrap]');
  const outputsEl = need<HTMLUListElement>(root, '[data-outputs]');
  const notesEl = need<HTMLUListElement>(root, '[data-notes]');
  const optionsRoot = root;
  bindRangeOutputs(optionsRoot);
  const defaultValues: OptionValues = readOptions(optionsRoot);

  const pages: ScanPageState[] = [];
  let active = -1;
  let selected = 0;
  let dragIndex = -1;
  let controller: AbortController | null = null;
  let runGeneration = 0;
  const resultUrls = new Set<string>();

  const ctx = () => canvas.getContext('2d');
  const accent = () => {
    const value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    return value ? `rgb(${value})` : '#e27640';
  };

  function announce(message: string): void {
    cornerStatus.textContent = message;
  }

  function syncState(): void {
    runBtn.disabled = pages.length === 0;
    resetBtn.hidden = pages.length === 0;
    resetCornersBtn.disabled = !pages[active];
    pageStatus.textContent = pages.length
      ? `${pages.length} page${pages.length === 1 ? '' : 's'} ready.`
      : 'No pages yet.';
  }

  /* ---------------------------------------------------------------------- */
  /*  Page list                                                              */
  /* ---------------------------------------------------------------------- */

  function renderPages(): void {
    listEl.innerHTML = '';
    pages.forEach((page, index) => {
      const li = document.createElement('li');
      li.className =
        'flex items-center gap-3 rounded-lg border px-3 py-2' +
        (index === active ? ' ring-1 ring-[rgb(var(--accent))]' : '');
      const thumb = document.createElement('img');
      thumb.src = page.url;
      thumb.alt = '';
      thumb.className = 'h-12 w-12 shrink-0 rounded border object-cover';
      const name = document.createElement('span');
      name.className = 'min-w-0 flex-1 truncate text-sm';
      name.textContent = `Page ${index + 1} · ${page.file.name}`;
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn btn-subtle btn-sm shrink-0';
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', `Edit corners of page ${index + 1}`);
      edit.disabled = index === active;
      edit.addEventListener('click', () => {
        active = index;
        selected = 0;
        renderPages();
        draw();
        syncState();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-ghost btn-sm shrink-0';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove page ${index + 1}`);
      remove.addEventListener('click', () => removePage(index));
      li.append(thumb, name, edit, remove);
      listEl.append(li);
    });
  }

  function releasePage(page: ScanPageState): void {
    page.bitmap.close();
    URL.revokeObjectURL(page.url);
  }

  function removePage(index: number): void {
    const [page] = pages.splice(index, 1);
    if (page) releasePage(page);
    if (active >= pages.length) active = pages.length - 1;
    if (active < 0 && pages.length) active = 0;
    renderPages();
    draw();
    syncState();
  }

  async function addFiles(files: File[]): Promise<void> {
    clearError(errorBox);
    const problem = validateFileSelection([...pages.map((p) => p.file), ...files]);
    if (problem) {
      showError(errorBox, problem);
      return;
    }
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) {
      showError(errorBox, 'Choose image files.', 'JPEG, PNG and WebP photos work best.');
      return;
    }

    const firstNew = pages.length;
    for (const file of images) {
      try {
        const bitmap = await decodePreview(file);
        pages.push({ file, bitmap, url: URL.createObjectURL(file), corners: defaultCorners() });
      } catch {
        showError(errorBox, `Could not read "${file.name}".`, 'Try a JPEG, PNG or WebP photo.');
      }
    }
    if (pages.length > firstNew) {
      active = firstNew;
      selected = 0;
    }
    renderPages();
    draw();
    syncState();
  }

  /* ---------------------------------------------------------------------- */
  /*  Corner editor                                                          */
  /* ---------------------------------------------------------------------- */

  function draw(): void {
    const page = pages[active];
    editorWrap.hidden = !page;
    if (!page) {
      announce('');
      return;
    }
    const maxWidth = Math.min(1100, page.bitmap.width);
    const width = Math.max(1, Math.round(maxWidth));
    const height = Math.max(1, Math.round((page.bitmap.height / page.bitmap.width) * width));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = ctx();
    if (!context) return;

    context.clearRect(0, 0, width, height);
    context.drawImage(page.bitmap, 0, 0, width, height);

    const points = page.corners.map((c) => ({ x: c.x * width, y: c.y * height }));
    // Dim everything outside the selected page so the crop is obvious.
    context.save();
    context.beginPath();
    context.rect(0, 0, width, height);
    context.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < 4; i++) context.lineTo(points[i]!.x, points[i]!.y);
    context.closePath();
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fill('evenodd');
    context.restore();

    context.beginPath();
    context.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < 4; i++) context.lineTo(points[i]!.x, points[i]!.y);
    context.closePath();
    context.strokeStyle = accent();
    context.lineWidth = Math.max(2, width / 400);
    context.stroke();

    const radius = Math.max(9, width / 90);
    points.forEach((point, index) => {
      context.beginPath();
      context.arc(point.x, point.y, index === selected ? radius + 2 : radius, 0, Math.PI * 2);
      context.fillStyle = index === selected ? accent() : 'rgba(255, 255, 255, 0.92)';
      context.fill();
      context.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      context.lineWidth = 1.5;
      context.stroke();
    });

    announce(
      `Corner ${selected + 1} of 4 (${CORNER_NAMES[selected]}) selected. Drag it, or use the arrow keys.`,
    );
  }

  function toNormalised(event: PointerEvent): ScanCorner {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top) / rect.height),
    };
  }

  function hitCorner(event: PointerEvent): number {
    const page = pages[active];
    if (!page) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    let best = -1;
    let bestDistance = Infinity;
    page.corners.forEach((corner, index) => {
      const distance = Math.hypot((corner.x - x) * rect.width, (corner.y - y) * rect.height);
      if (distance < HIT_RADIUS && distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    });
    return best;
  }

  canvas.addEventListener('pointerdown', (event) => {
    const index = hitCorner(event);
    if (index < 0) return;
    dragIndex = index;
    selected = index;
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
    draw();
  });

  canvas.addEventListener('pointermove', (event) => {
    const page = pages[active];
    if (dragIndex < 0 || !page) return;
    page.corners[dragIndex] = toNormalised(event);
    draw();
  });

  const endDrag = (event: PointerEvent) => {
    if (dragIndex < 0) return;
    dragIndex = -1;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('keydown', (event) => {
    const page = pages[active];
    if (!page) return;
    const step = event.shiftKey ? CORNER_STEP * 5 : CORNER_STEP;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;
    event.preventDefault();
    const corner = page.corners[selected]!;
    corner.x = clamp01(corner.x + dx);
    corner.y = clamp01(corner.y + dy);
    draw();
  });

  resetCornersBtn.addEventListener('click', () => {
    const page = pages[active];
    if (!page) return;
    page.corners = defaultCorners();
    selected = 0;
    draw();
  });

  /* ---------------------------------------------------------------------- */
  /*  Run                                                                    */
  /* ---------------------------------------------------------------------- */

  function revokeResultUrls(): void {
    for (const url of resultUrls) URL.revokeObjectURL(url);
    resultUrls.clear();
  }

  function renderOutputs(result: FileRunResult): void {
    resultWrap.hidden = false;
    outputsEl.innerHTML = '';
    for (const output of result.outputs) {
      const li = document.createElement('li');
      li.className =
        'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2';
      const name = document.createElement('span');
      name.className = 'min-w-0 flex-1 truncate text-sm';
      name.textContent = `${output.filename} · ${formatBytes(output.blob.size)}`;
      const download = document.createElement('button');
      download.type = 'button';
      download.className = 'btn btn-subtle btn-sm shrink-0';
      download.textContent = 'Save PDF';
      download.addEventListener('click', () => downloadBlob(output.blob, output.filename));
      li.append(name, download);
      outputsEl.append(li);
    }
    notesEl.innerHTML = '';
    for (const warning of result.warnings ?? []) {
      const li = document.createElement('li');
      li.style.color = 'rgb(var(--warning))';
      li.textContent = `⚠ ${warning}`;
      notesEl.append(li);
    }
    for (const note of result.notes ?? []) {
      const li = document.createElement('li');
      li.className = 'text-[rgb(var(--text-muted))]';
      li.textContent = note;
      notesEl.append(li);
    }
  }

  async function run(): Promise<void> {
    if (pages.length === 0) return;
    controller?.abort();
    const generation = ++runGeneration;
    controller = new AbortController();
    clearError(errorBox);
    runBtn.disabled = true;
    cancelBtn.hidden = false;
    progressWrap.hidden = false;
    progressBar.style.width = '0%';
    progressMsg.textContent = 'Working…';
    resultWrap.hidden = true;
    revokeResultUrls();

    try {
      const result = await runToolById<FileRunResult>(
        toolId,
        {
          files: pages.map((page) => page.file),
          options: { ...readOptions(optionsRoot), corners: cornersToJson(pages) },
        },
        {
          signal: controller.signal,
          onProgress: (fraction, message) => {
            if (generation !== runGeneration) return;
            const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
            progressBar.style.width = `${percent}%`;
            progressMsg.textContent = message ? `${message} — ${percent}%` : `${percent}%`;
          },
        },
      );
      if (generation !== runGeneration) return;
      progressBar.style.width = '100%';
      progressMsg.textContent = 'Done';
      renderOutputs(result);
    } catch (error) {
      if (generation !== runGeneration) return;
      const err = error as Error & { hint?: string };
      if (err.name === 'AbortError') progressMsg.textContent = 'Cancelled';
      else showError(errorBox, err.message || 'Scanning the pages failed', err.hint);
    } finally {
      if (generation === runGeneration) {
        runBtn.disabled = pages.length === 0;
        cancelBtn.hidden = true;
        controller = null;
      }
    }
  }

  function applyValues(values: OptionValues): void {
    for (const [key, value] of Object.entries(values)) {
      const field = optionsRoot.querySelector<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >(`[data-opt-key="${key}"]`);
      if (!field) continue;
      if (field.dataset.optType === 'boolean') {
        (field as HTMLInputElement).checked = value === true || value === 'true';
      } else {
        field.value = String(value);
      }
      const out = optionsRoot.querySelector<HTMLOutputElement>(`[data-range-out="${key}"]`);
      if (out) out.value = String(value);
    }
    applyShowWhen(optionsRoot);
  }

  function resetAll(): void {
    runGeneration += 1;
    controller?.abort();
    controller = null;
    for (const page of pages) releasePage(page);
    pages.length = 0;
    active = -1;
    selected = 0;
    progressWrap.hidden = true;
    progressMsg.textContent = '';
    outputsEl.innerHTML = '';
    notesEl.innerHTML = '';
    resultWrap.hidden = true;
    clearError(errorBox);
    revokeResultUrls();
    applyValues(defaultValues);
    renderPages();
    draw();
    syncState();
  }

  const dz = createDropZone(dropEl, {
    accept,
    multiple: true,
    onFiles: (files) => void addFiles(files),
  });

  runBtn.addEventListener('click', () => void run());
  cancelBtn.addEventListener('click', () => controller?.abort());
  resetBtn.addEventListener('click', resetAll);

  optionsRoot.addEventListener('change', () => applyShowWhen(optionsRoot));

  window.addEventListener(
    'beforeunload',
    () => {
      controller?.abort();
      runGeneration += 1;
      revokeResultUrls();
      for (const page of pages) releasePage(page);
      dz.destroy();
    },
    { once: true },
  );

  applyShowWhen(optionsRoot);
  renderPages();
  draw();
  syncState();
}
