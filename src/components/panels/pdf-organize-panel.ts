/**
 * The PDF organiser panel.
 *
 * Owns the thumbnail grid: the user reorders the pages (by dragging or with
 * the keyboard), rotates them, deletes them and inserts blank sheets. The
 * resulting page plan is handed to the generic Web Worker
 * (`pdf-organize.tool.ts`), which rebuilds the PDF with pdf-lib — so a large
 * document never freezes the tab.
 *
 * The thumbnails are rendered locally with pdf.js — a lazily loaded, same
 * origin dependency. No request ever leaves the site.
 *
 * For PDF Studio (which shares this panel) it also lists the document outline
 * read by pdf.js, lets the user rename, add, nest, retarget and reorder
 * bookmarks, and hands the edited outline to the tool as JSON.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { createDropZone, validateFileSelection } from '@/lib/files';
import { escapeHtml, formatBytes } from '@/lib/format';
import { clearError, showError } from '../workbench/shared';
import { DEFAULT_BLANK_SIZE } from '@/tools/pdf/shared';
// The `%PDF-` header probe is shared with the signing workbench.
import { looksLikePdfBytes } from '@/tools/pdf/pdf-sign.core';
import { createBookmarkTree } from './pdf-organize/bookmark-tree';
import { wireExport } from './pdf-organize/export';
import { createPageGrid } from './pdf-organize/page-grid';
import {
  describeOrder,
  insertBlankPage,
  outlineToRows,
  type OutlineEntry,
} from './pdf-organize/plan';
import type { OrganizeState } from './pdf-organize/state';

export * from './pdf-organize/plan';

type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { data: Uint8Array; isEvalSupported: boolean }) => {
    promise: Promise<PDFDocumentProxy>;
  };
};

/** How many bytes of a file are inspected for the `%PDF-` header. */
const HEADER_SCAN_BYTES = 1024;

/* -------------------------------------------------------------------------- */
/*  pdf.js                                                                      */
/* -------------------------------------------------------------------------- */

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

/** Cheap check that a file really is a PDF: the `%PDF-` header. */
async function looksLikePdf(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, HEADER_SCAN_BYTES).arrayBuffer());
  return looksLikePdfBytes(head);
}

/** The shape pdf.js returns from `getOutline()` (destinations unresolved). */
type RawOutlineNode = {
  title?: string;
  dest?: string | unknown[] | null;
  items?: RawOutlineNode[];
};

/** Read the PDF outline through pdf.js, resolving destinations to page numbers. */
async function readOutline(doc: PDFDocumentProxy): Promise<OutlineEntry[]> {
  if (typeof doc.getOutline !== 'function') return [];
  const raw = (await doc.getOutline().catch(() => null)) as unknown as RawOutlineNode[] | null;
  if (!raw || !raw.length) return [];

  const pageOf = async (dest: RawOutlineNode['dest']): Promise<number | null> => {
    try {
      const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
      const ref = Array.isArray(explicit) ? explicit[0] : null;
      if (!ref || typeof ref !== 'object') return null;
      const index = await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
      return Number.isInteger(index) ? index + 1 : null;
    } catch {
      return null;
    }
  };

  const walk = async (nodes: RawOutlineNode[], depth: number): Promise<OutlineEntry[]> => {
    if (depth > 8) return [];
    const out: OutlineEntry[] = [];
    for (const node of nodes) {
      const title = String(node.title ?? '').trim();
      const children = node.items?.length ? await walk(node.items, depth + 1) : [];
      if (title) out.push({ title, page: await pageOf(node.dest ?? null), children });
    }
    return out;
  };

  return walk(raw, 0);
}
/* -------------------------------------------------------------------------- */
/*  Panel                                                                       */
/* -------------------------------------------------------------------------- */

/** Mount the organiser panel into a `[data-file-workbench]` element. */
export function mountPdfOrganizePanel(root: HTMLElement): void {
  const toolId = root.dataset.toolId || 'pdf-organize';
  const dropEl = root.querySelector<HTMLElement>('[data-drop]')!;
  const listEl = root.querySelector<HTMLUListElement>('[data-file-list]')!;
  const gridEl = root.querySelector<HTMLUListElement>('[data-grid]')!;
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
  const blankSizeEl = root.querySelector<HTMLSelectElement>('[data-blank-size]')!;
  const insertBtn = root.querySelector<HTMLButtonElement>('[data-insert-blank]')!;
  const resetOrderBtn = root.querySelector<HTMLButtonElement>('[data-reset-order]')!;
  const orderStatusEl = root.querySelector<HTMLElement>('[data-order-status]')!;
  const bookmarksSection = root.querySelector<HTMLElement>('[data-bookmarks-section]');
  const bookmarksEl = root.querySelector<HTMLUListElement>('[data-bookmarks]');
  const bookmarksStatusEl = root.querySelector<HTMLElement>('[data-bookmarks-status]');
  const addBookmarkBtn = root.querySelector<HTMLButtonElement>('[data-add-bookmark]');
  const resetBookmarksBtn = root.querySelector<HTMLButtonElement>('[data-reset-bookmarks]');
  // Only PDF Studio has a bookmark option; the organiser tool writes no outline.
  const supportsBookmarks = toolId === 'pdf-studio';
  if (supportsBookmarks && bookmarksSection) bookmarksSection.hidden = false;

  if (
    !dropEl ||
    !listEl ||
    !gridEl ||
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
    !blankSizeEl ||
    !insertBtn ||
    !resetOrderBtn ||
    !orderStatusEl
  ) {
    return;
  }

  const state: OrganizeState = {
    file: null,
    pdfDoc: null,
    pages: [],
    originalPages: [],
    nextId: 1,
    bookmarks: [],
    originalBookmarks: [],
    nextBookmarkId: 1,
    dragId: null,
    // Canvases are reused across re-renders; `rendered` is the rotation last drawn.
    thumbs: new Map(),
    rendered: new Map(),
  };

  /* ---------------------------------------------------------------------- */
  /*  Status + summary                                                      */
  /* ---------------------------------------------------------------------- */

  function announce(message: string): void {
    orderStatusEl.textContent = `${message} New order: ${describeOrder(state.pages)}.`;
  }

  function announceCurrent(message: string): void {
    orderStatusEl.textContent = message;
  }

  function updateRunState(): void {
    runBtn.disabled = !state.file || !state.pages.length;
    insertBtn.disabled = !state.file;
    resetOrderBtn.disabled = !state.file || !state.pages.length;
    if (addBookmarkBtn) addBookmarkBtn.disabled = !state.file;
    if (resetBookmarksBtn) resetBookmarksBtn.disabled = !state.originalBookmarks.length;
  }

  /* ---------------------------------------------------------------------- */
  /*  File selection                                                        */
  /* ---------------------------------------------------------------------- */

  function renderList(): void {
    listEl.innerHTML = state.file
      ? `<li class="flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5">
          <span class="truncate">${escapeHtml(state.file.name)}</span>
          <span class="flex items-center gap-2 shrink-0 text-xs text-[rgb(var(--text-muted))]">
            ${formatBytes(state.file.size)}
            <button type="button" data-remove aria-label="Remove ${escapeHtml(state.file.name)}" class="hover:text-[rgb(var(--danger))]">✕</button>
          </span>
        </li>`
      : '';
    resetBtn.hidden = !state.file;
    updateRunState();
  }

  async function setFile(next: File | null): Promise<void> {
    state.file = next;
    state.pages = [];
    state.originalPages = [];
    state.nextId = 1;
    state.bookmarks = [];
    state.originalBookmarks = [];
    state.nextBookmarkId = 1;
    state.thumbs.clear();
    state.rendered.clear();
    if (state.pdfDoc) {
      await state.pdfDoc.destroy().catch(() => undefined);
      state.pdfDoc = null;
    }
    clearError(errorBox);
    resultWrap.hidden = true;
    renderList();
    gridEl.innerHTML = '';
    tree.render();
    updateRunState();
    if (!state.file) {
      announceCurrent('Choose a PDF to arrange its pages.');
      return;
    }
    if (!(await looksLikePdf(state.file))) {
      showError(errorBox, 'That file is not a PDF.', 'Choose a PDF document to organise.');
      announceCurrent('Choose a PDF to arrange its pages.');
      return;
    }
    try {
      const pdfjs = await loadPdfJs();
      const data = new Uint8Array(await state.file.arrayBuffer());
      const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
      state.pdfDoc = doc;
      state.pages = Array.from({ length: doc.numPages }, (_, i) => ({
        id: state.nextId++,
        source: i + 1,
        rotate: 0,
        blank: false,
      }));
      state.originalPages = state.pages.slice();
      state.bookmarks = supportsBookmarks
        ? outlineToRows(await readOutline(doc), state.pages, state.nextBookmarkId)
        : [];
      state.nextBookmarkId += state.bookmarks.length;
      state.originalBookmarks = state.bookmarks.map((row) => ({ ...row }));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      showError(
        errorBox,
        /password/i.test(message)
          ? 'This PDF is password-protected — unlock it first.'
          : 'That PDF could not be read.',
        'The document may be damaged or encrypted.',
      );
      announceCurrent('That PDF could not be read.');
      return;
    }
    refresh();
    announceCurrent(
      `${state.pages.length} pages loaded. Drag a page or use the arrow keys to rearrange.`,
    );
  }

  /* ---------------------------------------------------------------------- */
  /*  Grid, outline and export                                              */
  /* ---------------------------------------------------------------------- */

  const grid = createPageGrid({
    gridEl,
    state,
    loadPdfJs,
    refresh: () => refresh(),
    announce,
    announceCurrent,
    updateRunState,
  });

  const tree = createBookmarkTree({
    state,
    bookmarksEl,
    bookmarksStatusEl,
    addBookmarkBtn,
    resetBookmarksBtn,
    announceCurrent,
    updateRunState,
  });

  /** Re-render the grid and the outline, and draw the thumbnails that changed. */
  function refresh(): void {
    grid.render();
    tree.render();
    void grid.ensureThumbnails();
  }

  const exporter = wireExport({
    toolId,
    supportsBookmarks,
    state,
    resetFile: () => void setFile(null),
    els: {
      runBtn,
      cancelBtn,
      resetBtn,
      errorBox,
      progressWrap,
      progressBar,
      progressMsg,
      resultWrap,
      outputsEl,
      notesEl,
      blankSizeEl,
    },
  });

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
  /*  Blank pages + reset                                                   */
  /* ---------------------------------------------------------------------- */

  insertBtn.addEventListener('click', () => {
    if (!state.file) return;
    const size = blankSizeEl.value || DEFAULT_BLANK_SIZE;
    state.pages = insertBlankPage(state.pages, state.pages.length, size, state.nextId++);
    refresh();
    announce(`A blank page was added at the end.`);
  });

  resetOrderBtn.addEventListener('click', () => {
    if (!state.originalPages.length) return;
    state.pages = state.originalPages.slice();
    refresh();
    announceCurrent('The original order was restored.');
  });

  window.addEventListener(
    'beforeunload',
    () => {
      exporter.invalidate();
      dz.destroy();
      void state.pdfDoc?.destroy().catch(() => undefined);
    },
    { once: true },
  );

  announceCurrent('Choose a PDF to arrange its pages.');
}
