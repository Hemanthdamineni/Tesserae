import {
  moveBookmark,
  previousSibling,
  setBookmarkLevel,
  subtreeEnd,
  type BookmarkRow,
} from './plan';
import type { OrganizeState } from './state';

/** What the bookmark tree needs from the panel that owns it. */
export interface BookmarkTreeContext {
  state: OrganizeState;
  bookmarksEl: HTMLUListElement | null;
  bookmarksStatusEl: HTMLElement | null;
  addBookmarkBtn: HTMLButtonElement | null;
  resetBookmarksBtn: HTMLButtonElement | null;
  announceCurrent(message: string): void;
  updateRunState(): void;
}

/** The outline editor: rename, retarget, nest, reorder and delete bookmarks. */
export function createBookmarkTree(ctx: BookmarkTreeContext): { render(): void } {
  const { state } = ctx;

  /*  Bookmarks                                                             */
  /* ---------------------------------------------------------------------- */

  function renderBookmarks(): void {
    const bookmarksEl = ctx.bookmarksEl;
    if (!bookmarksEl) return;
    bookmarksEl.innerHTML = '';
    state.bookmarks.forEach((row, index) => {
      const total = state.bookmarks.length;
      const item = document.createElement('li');
      item.className = 'flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5';
      item.style.marginLeft = `${(row.level - 1) * 20}px`;
      item.dataset.bookmarkId = String(row.id);

      const title = document.createElement('input');
      title.type = 'text';
      title.className = 'field !w-auto min-w-40 flex-1';
      title.value = row.title;
      title.placeholder = 'Bookmark title';
      title.setAttribute('aria-label', `Bookmark ${index + 1} of ${total} title`);
      title.dataset.bookmarkTitle = '';
      item.append(title);

      const select = document.createElement('select');
      select.className = 'field !w-36';
      select.setAttribute('aria-label', `Bookmark ${index + 1} of ${total} page`);
      select.dataset.bookmarkPage = '';
      const none = document.createElement('option');
      none.value = '';
      none.textContent = 'No page';
      select.append(none);
      state.pages.forEach((page, pageIndex) => {
        const option = document.createElement('option');
        option.value = String(page.id);
        option.textContent = `Page ${pageIndex + 1}`;
        select.append(option);
      });
      select.value = state.pages.some((page) => page.id === row.pageId) ? String(row.pageId) : '';
      item.append(select);

      const button = (label: string, glyph: string, action: string, disabled = false) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'btn btn-subtle btn-sm';
        el.textContent = glyph;
        el.setAttribute('aria-label', label);
        el.dataset.bookmarkAction = action;
        el.disabled = disabled;
        return el;
      };
      const next = state.bookmarks[subtreeEnd(state.bookmarks, index)];
      item.append(
        button(
          `Move bookmark ${index + 1} up`,
          '↑',
          'up',
          previousSibling(state.bookmarks, index) < 0,
        ),
        button(`Move bookmark ${index + 1} down`, '↓', 'down', !next || next.level < row.level),
        button(
          `Indent bookmark ${index + 1}`,
          '⇥',
          'indent',
          row.level >= (state.bookmarks[index - 1]?.level ?? 0) + 1,
        ),
        button(`Outdent bookmark ${index + 1}`, '⇤', 'outdent', row.level === 1),
        button(`Delete bookmark ${index + 1}`, '✕', 'delete'),
      );
      bookmarksEl.append(item);
    });
    if (ctx.bookmarksStatusEl) {
      ctx.bookmarksStatusEl.textContent = state.bookmarks.length
        ? `${state.bookmarks.length} bookmark${state.bookmarks.length === 1 ? '' : 's'} in the outline.`
        : 'No bookmarks yet — the saved PDF will have no outline.';
    }
    ctx.updateRunState();
  }

  function focusBookmark(id: number): void {
    ctx.bookmarksEl
      ?.querySelector<HTMLInputElement>(`[data-bookmark-id="${id}"] [data-bookmark-title]`)
      ?.focus();
  }

  ctx.bookmarksEl?.addEventListener('input', (event) => {
    const input = (event.target as HTMLElement).closest<HTMLInputElement>('[data-bookmark-title]');
    const id = Number(input?.closest<HTMLElement>('[data-bookmark-id]')?.dataset.bookmarkId);
    const index = state.bookmarks.findIndex((row) => row.id === id);
    if (!input || index < 0) return;
    state.bookmarks = state.bookmarks.slice();
    state.bookmarks[index] = { ...state.bookmarks[index]!, title: input.value };
  });

  ctx.bookmarksEl?.addEventListener('change', (event) => {
    const select = (event.target as HTMLElement).closest<HTMLSelectElement>('[data-bookmark-page]');
    if (!select) return;
    const id = Number(select.closest<HTMLElement>('[data-bookmark-id]')?.dataset.bookmarkId);
    const index = state.bookmarks.findIndex((row) => row.id === id);
    if (index < 0) return;
    state.bookmarks = state.bookmarks.slice();
    state.bookmarks[index] = {
      ...state.bookmarks[index]!,
      pageId: select.value ? Number(select.value) : null,
    };
  });

  ctx.bookmarksEl?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
      '[data-bookmark-action]',
    );
    if (!button) return;
    const id = Number(button.closest<HTMLElement>('[data-bookmark-id]')?.dataset.bookmarkId);
    const index = state.bookmarks.findIndex((row) => row.id === id);
    if (index < 0) return;
    switch (button.dataset.bookmarkAction) {
      case 'up':
        state.bookmarks = moveBookmark(state.bookmarks, index, -1);
        break;
      case 'down':
        state.bookmarks = moveBookmark(state.bookmarks, index, 1);
        break;
      case 'indent':
        state.bookmarks = setBookmarkLevel(state.bookmarks, index, 1);
        break;
      case 'outdent':
        state.bookmarks = setBookmarkLevel(state.bookmarks, index, -1);
        break;
      case 'delete':
        state.bookmarks = state.bookmarks.filter((row) => row.id !== id);
        break;
      default:
        break;
    }
    renderBookmarks();
    focusBookmark(id);
  });

  ctx.addBookmarkBtn?.addEventListener('click', () => {
    if (!state.file) return;
    const row: BookmarkRow = {
      id: state.nextBookmarkId++,
      title: 'New bookmark',
      level: 1,
      pageId: state.pages[0]?.id ?? null,
    };
    state.bookmarks = [...state.bookmarks, row];
    renderBookmarks();
    const input = ctx.bookmarksEl?.querySelector<HTMLInputElement>(
      `[data-bookmark-id="${row.id}"] [data-bookmark-title]`,
    );
    input?.focus();
    input?.select();
  });

  ctx.resetBookmarksBtn?.addEventListener('click', () => {
    if (!state.originalBookmarks.length) return;
    state.bookmarks = state.originalBookmarks.map((row) => ({
      ...row,
      id: state.nextBookmarkId++,
    }));
    renderBookmarks();
    ctx.announceCurrent('The original bookmarks were restored.');
  });

  return { render: renderBookmarks };
}
