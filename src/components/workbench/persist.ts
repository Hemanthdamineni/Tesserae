/**
 * Shared persistence glue for the text and file workbenches: the URL-hash
 * share link, the opt-in local draft, the remember checkbox and the copy-link
 * button all live here so the two workbenches cannot drift apart.
 */

import { copyText } from '@/lib/clipboard';
import { notify } from './shared';
import {
  clearDraft,
  decodeHash,
  encodeHash,
  isMeaningful,
  isRememberEnabled,
  loadDraft,
  saveDraft,
  setRememberEnabled,
  type WorkbenchState,
} from './state';

const PERSIST_DEBOUNCE = 500;

export interface PersistOptions {
  toolId: string;
  rememberBox: HTMLInputElement | null;
  copyLinkBtn: HTMLButtonElement | null;
  /** The current input + option values, as a plain snapshot. */
  snapshot(): WorkbenchState;
  /** Push a snapshot back into the form (the caller re-syncs its own UI). */
  restore(state: WorkbenchState): void;
}

export interface Persistence {
  /** Debounced draft save + hash sync, for edit handlers. */
  schedulePersist(): void;
  /** Write the current state into the URL hash (no-op when empty). */
  syncHash(): void;
  /** Apply the shared hash, else the remembered draft; true when restored. */
  restoreInitial(): boolean;
}

export function wirePersistence(opts: PersistOptions): Persistence {
  const { toolId, rememberBox, copyLinkBtn, snapshot, restore } = opts;
  let persistTimer: ReturnType<typeof setTimeout> | undefined;

  function syncHash() {
    const state = snapshot();
    if (!isMeaningful(state)) return;
    const hash = encodeHash(state);
    if (!hash) return;
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}#${hash}`);
    } catch {
      /* history is unavailable — the link is still built on demand */
    }
  }

  function schedulePersist() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      if (rememberBox?.checked) saveDraft(toolId, snapshot());
      syncHash();
    }, PERSIST_DEBOUNCE);
  }

  // Opt-in "remember my input" — off until the visitor ticks the box.
  rememberBox?.addEventListener('change', () => {
    setRememberEnabled(rememberBox.checked);
    if (rememberBox.checked) saveDraft(toolId, snapshot());
    else clearDraft(toolId);
  });

  // Copy a shareable link carrying the current input + options.
  copyLinkBtn?.addEventListener('click', async () => {
    syncHash();
    const url = `${location.origin}${location.pathname}${location.search}${location.hash}`;
    const ok = await copyText(url);
    notify(ok ? 'Link copied' : 'Copy failed');
  });

  // Restore the shared hash when present, else the remembered draft.
  function restoreInitial(): boolean {
    if (rememberBox) rememberBox.checked = isRememberEnabled();
    const shared = decodeHash(location.hash);
    if (isMeaningful(shared)) {
      restore(shared);
      return true;
    }
    if (rememberBox?.checked) {
      const draft = loadDraft(toolId);
      if (draft) {
        restore(draft);
        return true;
      }
    }
    return false;
  }

  return { schedulePersist, syncHash, restoreInitial };
}
