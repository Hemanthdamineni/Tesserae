import { BLANK_PAGE_SIZES, DEFAULT_BLANK_SIZE } from '@/tools/pdf/shared';
import { describePage, movePage, removePage, rotatePage, type OrganizerPage } from './plan';
import type { OrganizeState } from './state';

/** Largest thumbnail edge, in CSS pixels. */
const THUMB_MAX_W = 132;
const THUMB_MAX_H = 176;

/** What the page grid needs from the panel that owns it. */
export interface PageGridContext {
  gridEl: HTMLUListElement;
  state: OrganizeState;
  loadPdfJs(): Promise<unknown>;
  /** Re-render the grid and the outline, and draw the thumbnails that changed. */
  refresh(): void;
  announce(message: string): void;
  announceCurrent(message: string): void;
  updateRunState(): void;
}

/** The page grid: thumbnails, buttons, arrow keys and drag and drop. */
export function createPageGrid(ctx: PageGridContext): {
  render(): void;
  ensureThumbnails(): Promise<void>;
  focusPage(id: number): void;
} {
  const { state } = ctx;

  /* ---------------------------------------------------------------------- */
  /*  Thumbnails                                                            */
  /* ---------------------------------------------------------------------- */

  async function renderThumb(page: OrganizerPage, canvas: HTMLCanvasElement): Promise<void> {
    if (page.blank || !state.pdfDoc || page.source === undefined) return;
    // Make sure pdf.js (and its worker) is ready before a page is drawn.
    await ctx.loadPdfJs();
    const doc = state.pdfDoc;
    if (!doc) return;
    const pdfPage = await doc.getPage(page.source);
    // The turn the user picked is added to the rotation the page already has,
    // which is exactly what the tool does when it rebuilds the PDF.
    const rotation = ((((pdfPage.rotate || 0) + page.rotate) % 360) + 360) % 360;
    const probe = pdfPage.getViewport({ scale: 1, rotation });
    const scale = Math.min(THUMB_MAX_W / probe.width, THUMB_MAX_H / probe.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewport = pdfPage.getViewport({ scale: scale * dpr, rotation });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
    canvas.style.height = `${Math.round(viewport.height / dpr)}px`;
    const canvasCtx = canvas.getContext('2d');
    if (!canvasCtx) return;
    await pdfPage.render({ canvasContext: canvasCtx, viewport }).promise;
    pdfPage.cleanup();
  }

  /** Draw every thumbnail that is missing or out of date. */
  async function ensureThumbnails(): Promise<void> {
    for (const page of state.pages) {
      if (page.blank) continue;
      const canvas = state.thumbs.get(page.id);
      if (!canvas) continue;
      if (state.rendered.get(page.id) === page.rotate) continue;
      try {
        await renderThumb(page, canvas);
        state.rendered.set(page.id, page.rotate);
      } catch {
        // A page that cannot be drawn keeps its blank placeholder; the PDF
        // itself is still assembled correctly by the worker.
      }
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  Grid                                                                  */
  /* ---------------------------------------------------------------------- */

  function makeButton(
    label: string,
    glyph: string,
    action: string,
    disabled: boolean,
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-subtle btn-sm';
    button.textContent = glyph;
    button.setAttribute('aria-label', label);
    button.dataset.action = action;
    button.disabled = disabled;
    return button;
  }

  function renderGrid(): void {
    ctx.gridEl.innerHTML = '';
    state.pages.forEach((page, index) => {
      const total = state.pages.length;
      const label = describePage(page, index, total);

      const item = document.createElement('li');
      item.className = 'flex flex-col gap-1.5 rounded-lg border p-2';
      item.dataset.pageId = String(page.id);
      item.setAttribute(
        'aria-label',
        page.blank
          ? `${label}, ${BLANK_PAGE_SIZES[page.size ?? DEFAULT_BLANK_SIZE]?.label ?? 'blank sheet'}`
          : `${label}, from original page ${page.source}`,
      );

      const frame = document.createElement('div');
      frame.className =
        'flex h-[184px] w-full items-center justify-center rounded-md border bg-white';
      frame.tabIndex = 0;
      frame.setAttribute('role', 'group');
      frame.dataset.pageFocus = String(page.id);
      frame.setAttribute(
        'aria-label',
        `${label}. Use the left and right arrow keys to move it, or the buttons below.`,
      );
      frame.draggable = true;

      if (page.blank) {
        const placeholder = document.createElement('span');
        placeholder.className = 'text-xs text-[rgb(var(--text-muted))]';
        placeholder.textContent =
          BLANK_PAGE_SIZES[page.size ?? DEFAULT_BLANK_SIZE]?.label ?? 'Blank';
        frame.append(placeholder);
      } else {
        let canvas = state.thumbs.get(page.id);
        if (!canvas) {
          canvas = document.createElement('canvas');
          state.thumbs.set(page.id, canvas);
        }
        canvas.className = 'block';
        frame.append(canvas);
      }
      item.append(frame);

      const caption = document.createElement('p');
      caption.className = 'text-xs font-medium text-[rgb(var(--text))]';
      const position = document.createElement('span');
      position.textContent = `${index + 1}. ${page.blank ? 'Blank page' : `Original page ${page.source}`}`;
      caption.append(position);
      if (page.rotate) {
        const turn = document.createElement('span');
        turn.className = 'ml-1 text-[rgb(var(--text-muted))]';
        turn.textContent = `· turned ${page.rotate}°`;
        caption.append(turn);
      }
      item.append(caption);

      const controls = document.createElement('div');
      controls.className = 'flex flex-wrap gap-1';
      controls.append(
        makeButton(`Move ${label} earlier`, '←', 'move-left', index === 0),
        makeButton(`Move ${label} later`, '→', 'move-right', index === total - 1),
        makeButton(`Rotate ${label} counter-clockwise`, '⟲', 'rotate-left', false),
        makeButton(`Rotate ${label} clockwise`, '⟳', 'rotate-right', false),
        makeButton(`Delete ${label}`, '✕', 'delete', false),
      );
      item.append(controls);

      ctx.gridEl.append(item);
    });
    ctx.updateRunState();
  }
  function moveTo(index: number, target: number): void {
    const page = state.pages[index];
    if (!page) return;
    const clamped = Math.max(0, Math.min(state.pages.length - 1, target));
    if (clamped === index) {
      ctx.announceCurrent(`${describePage(page, index, state.pages.length)} did not move.`);
      return;
    }
    state.pages = movePage(state.pages, index, clamped);
    ctx.refresh();
    ctx.announce(
      `${describePage(page, clamped, state.pages.length)} moved to position ${clamped + 1} of ${state.pages.length}.`,
    );
    focusPage(page.id);
  }

  function focusPage(id: number): void {
    const frame = ctx.gridEl.querySelector<HTMLElement>(`[data-page-focus="${id}"]`);
    frame?.focus();
  }

  /* ---------------------------------------------------------------------- */
  /*  Grid interaction                                                      */
  /* ---------------------------------------------------------------------- */

  ctx.gridEl.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
    if (!button) return;
    const item = button.closest<HTMLElement>('[data-page-id]');
    const id = Number(item?.dataset.pageId);
    const index = state.pages.findIndex((page) => page.id === id);
    if (index < 0) return;
    const page = state.pages[index]!;
    switch (button.dataset.action) {
      case 'move-left':
        moveTo(index, index - 1);
        break;
      case 'move-right':
        moveTo(index, index + 1);
        break;
      case 'rotate-left': {
        state.pages = rotatePage(state.pages, index, -90);
        ctx.refresh();
        ctx.announce(
          `${describePage(page, index, state.pages.length)} turned ${state.pages[index]!.rotate}° clockwise.`,
        );
        break;
      }
      case 'rotate-right': {
        state.pages = rotatePage(state.pages, index, 90);
        ctx.refresh();
        ctx.announce(
          `${describePage(page, index, state.pages.length)} turned ${state.pages[index]!.rotate}° clockwise.`,
        );
        break;
      }
      case 'delete': {
        state.pages = removePage(state.pages, index);
        ctx.refresh();
        ctx.announce(`${describePage(page, index, state.pages.length + 1)} deleted.`);
        break;
      }
      default:
        break;
    }
  });

  ctx.gridEl.addEventListener('keydown', (event) => {
    const frame = (event.target as HTMLElement).closest<HTMLElement>('[data-page-focus]');
    if (!frame) return;
    const id = Number(frame.dataset.pageFocus);
    const index = state.pages.findIndex((page) => page.id === id);
    if (index < 0) return;
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        moveTo(index, index - 1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        moveTo(index, index + 1);
        break;
      case 'Home':
        event.preventDefault();
        moveTo(index, 0);
        break;
      case 'End':
        event.preventDefault();
        moveTo(index, state.pages.length - 1);
        break;
      default:
        break;
    }
  });

  /* --- drag and drop ---------------------------------------------------- */

  ctx.gridEl.addEventListener('dragstart', (event) => {
    const frame = (event.target as HTMLElement).closest<HTMLElement>('[data-page-focus]');
    if (!frame) return;
    state.dragId = Number(frame.dataset.pageFocus);
    const transfer = (event as DragEvent).dataTransfer;
    if (transfer) {
      transfer.effectAllowed = 'move';
      transfer.setData('text/plain', String(state.dragId));
    }
  });

  ctx.gridEl.addEventListener('dragend', () => {
    state.dragId = null;
  });

  ctx.gridEl.addEventListener('dragover', (event) => {
    if (state.dragId === null) return;
    event.preventDefault();
    const transfer = (event as DragEvent).dataTransfer;
    if (transfer) transfer.dropEffect = 'move';
  });

  ctx.gridEl.addEventListener('drop', (event) => {
    if (state.dragId === null) return;
    event.preventDefault();
    const from = state.pages.findIndex((page) => page.id === state.dragId);
    if (from < 0) return;
    const index = dropIndex((event as DragEvent).clientX, (event as DragEvent).clientY);
    state.dragId = null;
    const page = state.pages[from]!;
    const without = state.pages.filter((entry) => entry.id !== page.id);
    const target = Math.max(0, Math.min(without.length, index > from ? index - 1 : index));
    without.splice(target, 0, page);
    state.pages = without;
    ctx.refresh();
    ctx.announce(
      `${describePage(page, target, state.pages.length)} moved to position ${target + 1} of ${state.pages.length}.`,
    );
  });

  /** Where a dropped page lands, from the pointer position. */
  function dropIndex(clientX: number, clientY: number): number {
    const items = Array.from(ctx.gridEl.querySelectorAll<HTMLElement>('[data-page-id]'));
    for (let i = 0; i < items.length; i++) {
      const rect = items[i]!.getBoundingClientRect();
      if (clientY < rect.bottom) {
        return clientX < rect.left + rect.width / 2 ? i : i + 1;
      }
    }
    return items.length;
  }

  return { render: renderGrid, ensureThumbnails, focusPage };
}
