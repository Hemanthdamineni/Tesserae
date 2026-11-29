/**
 * The PDF signing workbench.
 *
 * Owns three steps: pick the PDF, capture a signature, place it on a preview
 * of the chosen page. The actual signing happens in the generic Web Worker
 * (`pdf-sign.tool.ts`), so a large document never freezes the tab.
 *
 * The page preview is rendered locally with pdf.js — a lazily loaded, same
 * origin dependency. No request ever leaves the site.
 */
import type { FileRunResult } from '@/lib/types';
import { createDropZone, validateFileSelection } from '@/lib/files';
import { escapeHtml, formatBytes } from '@/lib/format';
import { SIGNATURE_CHANGE_EVENT, type SignatureAsset } from '@/lib/signature/types';
import {
  clampRect,
  defaultPlacement,
  fitSize,
  looksLikePdfBytes,
  type DisplayRect,
} from '@/tools/pdf/pdf-sign.core';
import { runToolById } from '@/lib/worker/client';
import { clearError, createRun, renderFileOutputs, revealResult, showError } from './shared';

type PdfJsModule = typeof import('pdfjs-dist');
type PdfDocument = Awaited<ReturnType<PdfJsModule['getDocument']>['promise']>;

/** Page size used when the preview cannot be rendered (A4 in points). */
const FALLBACK_PAGE = { width: 595.28, height: 841.89 };

/** How many bytes of a file are inspected for the `%PDF-` header. */
const HEADER_SCAN_BYTES = 1024;

/**
 * Cheap check that a file really is a PDF: the `%PDF-` header, which the spec
 * allows to be preceded by a little junk.
 */
async function looksLikePdf(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, HEADER_SCAN_BYTES).arrayBuffer());
  return looksLikePdfBytes(head);
}

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/** Load pdf.js once, pointing it at the bundled (same-origin) worker. */
function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).href;
      return mod;
    });
  }
  return pdfJsPromise;
}

/** Mount the signing panel into a `[data-file-workbench]` element. */
export function mountSignatureWorkbench(root: HTMLElement): void {
  const toolId = root.dataset.toolId || 'pdf-sign';
  const dropEl = root.querySelector<HTMLElement>('[data-drop]')!;
  const listEl = root.querySelector<HTMLUListElement>('[data-file-list]')!;
  const runBtn = root.querySelector<HTMLButtonElement>('[data-run]')!;
  const cancelBtn = root.querySelector<HTMLButtonElement>('[data-cancel]')!;
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const errorBox = root.querySelector<HTMLElement>('[data-error]')!;
  const progressWrap = root.querySelector<HTMLElement>('[data-progress-wrap]')!;
  const progressBar = root.querySelector<HTMLElement>('[data-progress-bar]')!;
  const progressMsg = root.querySelector<HTMLElement>('[data-progress-msg]')!;
  const resultWrap = root.querySelector<HTMLElement>('[data-result-wrap]')!;
  const outputsEl = root.querySelector<HTMLUListElement>('[data-outputs]')!;
  const notesEl = root.querySelector<HTMLUListElement>('[data-notes]')!;
  const pageInput = root.querySelector<HTMLInputElement>('[data-page-input]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-page-canvas]')!;
  const box = root.querySelector<HTMLElement>('[data-signature-box]')!;
  const image = root.querySelector<HTMLImageElement>('[data-signature-image]')!;
  const previewStatus = root.querySelector<HTMLElement>('[data-preview-status]')!;
  const xInput = root.querySelector<HTMLInputElement>('[data-placement="x"]')!;
  const yInput = root.querySelector<HTMLInputElement>('[data-placement="y"]')!;
  const widthInput = root.querySelector<HTMLInputElement>('[data-placement="width"]')!;
  const capture = root.querySelector<HTMLElement>('[data-signature-capture]');

  if (
    !dropEl ||
    !listEl ||
    !runBtn ||
    !cancelBtn ||
    !resetBtn ||
    !errorBox ||
    !progressWrap ||
    !progressBar ||
    !progressMsg ||
    !resultWrap ||
    !outputsEl ||
    !notesEl ||
    !pageInput ||
    !canvas ||
    !box ||
    !image ||
    !previewStatus ||
    !xInput ||
    !yInput ||
    !widthInput
  ) {
    return;
  }
  let file: File | null = null;
  /** False when the chosen file is not a PDF and cannot be signed. */
  let fileUsable = false;
  let asset: SignatureAsset | null = null;
  let placement: DisplayRect | null = null;
  let pageNumber = 1;
  let pageCount = 1;
  let pageSize = { ...FALLBACK_PAGE };
  /** CSS pixels per point. */
  let scale = 1;
  let pdfDoc: PdfDocument | null = null;

  /* ---------------------------------------------------------------------- */
  /*  Placement helpers                                                      */
  /* ---------------------------------------------------------------------- */

  const aspect = (): number => (asset && asset.height ? asset.width / asset.height : 1);

  function syncInputs(): void {
    if (!placement) return;
    xInput.value = String(Math.round(placement.x * 10) / 10);
    yInput.value = String(Math.round(placement.y * 10) / 10);
    widthInput.value = String(Math.round(placement.width * 10) / 10);
  }

  function updateOverlay(): void {
    if (!asset || !placement) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.style.left = `${placement.x * scale}px`;
    box.style.top = `${placement.y * scale}px`;
    box.style.width = `${Math.max(4, placement.width * scale)}px`;
    box.style.height = `${Math.max(4, placement.height * scale)}px`;
  }

  function applyPlacement(next: Partial<DisplayRect>): void {
    if (!placement) return;
    const merged: DisplayRect = { ...placement, ...next };
    if (next.width !== undefined) {
      // The height always follows the signature's own aspect ratio.
      const size = fitSize(next.width, aspect(), pageSize);
      // Resizing keeps the bottom edge — the baseline — where it was, so the
      // mark does not jump away from the line it sits on.
      merged.y = placement.y + (placement.height - size.height);
      merged.width = size.width;
      merged.height = size.height;
    }
    placement = clampRect(merged, pageSize);
    syncInputs();
    updateOverlay();
  }

  function resetPlacement(): void {
    if (!asset) {
      placement = null;
      updateOverlay();
      return;
    }
    const width = Math.min(180, pageSize.width * 0.35);
    placement = defaultPlacement(pageSize, aspect(), width);
    syncInputs();
    updateOverlay();
  }

  function updateRunState(): void {
    runBtn.disabled = !fileUsable || !asset || !placement;
  }

  /* ---------------------------------------------------------------------- */
  /*  Page preview                                                           */
  /* ---------------------------------------------------------------------- */

  async function renderPreview(): Promise<void> {
    if (!file) return;
    previewStatus.textContent = 'Rendering the page preview…';
    try {
      const pdfjs = await loadPdfJs();
      if (!pdfDoc) {
        const data = new Uint8Array(await file.arrayBuffer());
        pdfDoc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
        pageCount = pdfDoc.numPages;
        pageInput.max = String(pageCount);
      }
      if (pageNumber > pageCount) {
        pageNumber = pageCount;
        pageInput.value = String(pageNumber);
      }
      const page = await pdfDoc.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      pageSize = { width: base.width, height: base.height };

      const cssWidth = Math.max(240, canvas.getBoundingClientRect().width || 640);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: (cssWidth / base.width) * dpr });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('This browser cannot open a 2D canvas.');
      await page.render({ canvasContext: ctx, viewport }).promise;
      page.cleanup();

      scale = cssWidth / base.width;
      previewStatus.textContent = `Page ${pageNumber} of ${pageCount} — ${Math.round(base.width)} × ${Math.round(base.height)} pt.`;
      if (placement) {
        placement = clampRect(placement, pageSize);
        syncInputs();
      } else {
        resetPlacement();
      }
      updateOverlay();
    } catch (error) {
      // The preview is a convenience: if it cannot be rendered the signature
      // can still be placed on a blank sheet of the right proportions.
      const message = error instanceof Error ? error.message : '';
      if (/password/i.test(message)) {
        previewStatus.textContent = 'This PDF is password-protected — unlock it before signing.';
      } else {
        previewStatus.textContent =
          'The page preview could not be rendered — the signature is placed on a blank A4 outline.';
      }
      pageSize = { ...FALLBACK_PAGE };
      const cssWidth = Math.max(240, canvas.getBoundingClientRect().width || 640);
      scale = cssWidth / FALLBACK_PAGE.width;
      canvas.width = Math.round(FALLBACK_PAGE.width * scale * 2);
      canvas.height = Math.round(FALLBACK_PAGE.height * scale * 2);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // A blank sheet of paper, not a black rectangle.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (placement) {
        placement = clampRect(placement, pageSize);
        syncInputs();
      } else {
        resetPlacement();
      }
      updateOverlay();
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  File selection                                                         */
  /* ---------------------------------------------------------------------- */

  function renderList(): void {
    listEl.innerHTML = file
      ? `<li class="flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5">
          <span class="truncate">${escapeHtml(file.name)}</span>
          <span class="flex items-center gap-2 shrink-0 text-xs text-[rgb(var(--text-muted))]">
            ${formatBytes(file.size)}
            <button type="button" data-remove aria-label="Remove ${escapeHtml(file.name)}" class="hover:text-[rgb(var(--danger))]">✕</button>
          </span>
        </li>`
      : '';
    resetBtn.hidden = !file;
    updateRunState();
  }

  async function setFile(next: File | null): Promise<void> {
    file = next;
    fileUsable = false;
    pageNumber = 1;
    pageInput.value = '1';
    if (pdfDoc) {
      await pdfDoc.destroy().catch(() => undefined);
      pdfDoc = null;
    }
    clearError(errorBox);
    resultWrap.hidden = true;
    renderList();
    if (!file) {
      canvas.width = 0;
      canvas.height = 0;
      box.hidden = true;
      previewStatus.textContent = 'Choose a PDF to see the page.';
      return;
    }
    if (!(await looksLikePdf(file))) {
      box.hidden = true;
      previewStatus.textContent = 'That file is not a PDF — choose a PDF to sign.';
      showError(errorBox, 'That file is not a PDF.', 'Choose a PDF document to sign.');
      updateRunState();
      return;
    }
    fileUsable = true;
    await renderPreview();
    // The signature may already exist (the user can sign before picking a
    // file), so the run button is refreshed once the PDF is usable.
    updateRunState();
  }

  const dz = createDropZone(dropEl, {
    accept: 'application/pdf',
    multiple: false,
    onFiles: (files) => {
      const next = files[0] ?? null;
      if (next) {
        const limit = validateFileSelection([next]);
        if (limit) {
          showError(errorBox, limit);
          return;
        }
      }
      void setFile(next);
    },
  });

  listEl.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-remove]');
    if (!button) return;
    void setFile(null);
  });

  /* ---------------------------------------------------------------------- */
  /*  Signature + placement interaction                                      */
  /* ---------------------------------------------------------------------- */

  capture?.addEventListener(SIGNATURE_CHANGE_EVENT, (event) => {
    const detail = (event as CustomEvent<SignatureAsset | null>).detail ?? null;
    asset = detail;
    if (asset) {
      image.src = asset.dataUrl;
      resetPlacement();
    } else {
      placement = null;
      updateOverlay();
    }
    updateRunState();
  });

  pageInput.addEventListener('change', () => {
    const next = Math.round(Number(pageInput.value) || 1);
    pageNumber = next < 1 ? 1 : next;
    pageInput.value = String(pageNumber);
    void renderPreview();
  });

  xInput.addEventListener('input', () => applyPlacement({ x: Number(xInput.value) || 0 }));
  yInput.addEventListener('input', () => applyPlacement({ y: Number(yInput.value) || 0 }));
  widthInput.addEventListener('input', () => {
    const width = Number(widthInput.value);
    if (Number.isFinite(width) && width > 0) applyPlacement({ width });
  });

  type Drag = { mode: 'move' | 'resize'; startX: number; startY: number; origin: DisplayRect };
  let drag: Drag | null = null;

  box.addEventListener('pointerdown', (event) => {
    if (!placement || !asset) return;
    const target = event.target as HTMLElement;
    const mode = target.closest('[data-resize-handle]') ? 'resize' : 'move';
    drag = { mode, startX: event.clientX, startY: event.clientY, origin: { ...placement } };
    box.setPointerCapture(event.pointerId);
    // `preventDefault()` below stops the compatibility mouse events, so the
    // box would not be focused — focus it explicitly so the arrow keys work
    // right after a drag.
    box.focus();
    event.preventDefault();
  });

  box.addEventListener('pointermove', (event) => {
    if (!drag || !placement) return;
    const dx = (event.clientX - drag.startX) / scale;
    const dy = (event.clientY - drag.startY) / scale;
    if (drag.mode === 'move') {
      applyPlacement({ x: drag.origin.x + dx, y: drag.origin.y + dy });
    } else {
      const width = Math.max(8, drag.origin.width + dx);
      applyPlacement({ width });
    }
  });

  const endDrag = () => {
    drag = null;
  };
  box.addEventListener('pointerup', endDrag);
  box.addEventListener('pointercancel', endDrag);

  box.addEventListener('keydown', (event) => {
    if (!placement) return;
    const step = event.shiftKey ? 10 : 1;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;
    event.preventDefault();
    applyPlacement({ x: placement.x + dx, y: placement.y + dy });
  });

  /* ---------------------------------------------------------------------- */
  /*  Run                                                                    */
  /* ---------------------------------------------------------------------- */

  function renderOutputs(result: FileRunResult): void {
    resultWrap.hidden = false;
    revealResult(resultWrap, 'Result ready: signed PDF');
    renderFileOutputs(result, {
      host: outputsEl,
      notes: notesEl,
      layout: 'plain',
    });
  }

  const runner = createRun<FileRunResult>({
    ui: { runBtn, cancelBtn, progressWrap, progressBar, progressMsg, errorBox, resultWrap },
    task: (signal, onProgress) =>
      runToolById<FileRunResult>(
        toolId,
        {
          files: [file!],
          options: {
            page: pageNumber,
            x: Math.round(placement!.x * 100) / 100,
            y: Math.round(placement!.y * 100) / 100,
            width: Math.round(placement!.width * 100) / 100,
            signature: asset!.dataUrl,
          },
        },
        { signal, onProgress },
      ),
    onResult: renderOutputs,
    failureMessage: 'Signing failed',
  });

  function run(): void {
    if (!file) return;
    if (!asset || !placement) {
      showError(errorBox, 'Create a signature first — draw it, type it or upload one.');
      return;
    }
    void runner.run();
  }

  runBtn.addEventListener('click', run);
  cancelBtn.addEventListener('click', () => runner.abort());
  resetBtn.addEventListener('click', () => {
    runner.invalidate();
    void setFile(null);
    progressWrap.hidden = true;
    outputsEl.innerHTML = '';
    notesEl.innerHTML = '';
    resultWrap.hidden = true;
    clearError(errorBox);
  });

  window.addEventListener(
    'beforeunload',
    () => {
      runner.invalidate();
      dz.destroy();
      void pdfDoc?.destroy().catch(() => undefined);
    },
    { once: true },
  );
}
