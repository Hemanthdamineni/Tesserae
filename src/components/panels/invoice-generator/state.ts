/**
 * Invoice drafts — save, load and clear against `localStorage`.
 */
import { clearDraft, emptyModel, readDraft, saveDraft, type InvoiceDraft } from './core';

export interface DraftContext {
  root: HTMLElement;
  saveBtn: HTMLButtonElement | null;
  loadBtn: HTMLButtonElement | null;
  clearBtn: HTMLButtonElement | null;
  collectModel(): InvoiceDraft;
  applyModel(model: InvoiceDraft): void;
}

export function wireDrafts(ctx: DraftContext): void {
  const status = (text: string) => {
    const el = ctx.root.querySelector<HTMLElement>('[data-draft-status]');
    if (el) el.textContent = text;
  };

  ctx.saveBtn?.addEventListener('click', () => {
    saveDraft(window.localStorage, ctx.collectModel());
    status('Draft saved.');
  });
  ctx.loadBtn?.addEventListener('click', () => {
    const model = readDraft(window.localStorage);
    if (model) {
      ctx.applyModel(model);
      status('Draft loaded.');
    } else {
      status('No saved draft.');
    }
  });
  ctx.clearBtn?.addEventListener('click', () => {
    clearDraft(window.localStorage);
    ctx.applyModel(emptyModel());
    status('Draft cleared.');
  });
}
