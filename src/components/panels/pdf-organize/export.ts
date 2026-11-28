import type { FileRunResult } from '@/lib/types';
import { runToolById } from '@/lib/worker/client';
import { clearError, createRun, renderFileOutputs, showError } from '../../workbench/shared';
import { DEFAULT_BLANK_SIZE } from '@/tools/pdf/shared';
import { buildBookmarks, buildPlan, outputNameFor } from './plan';
import type { OrganizeState } from './state';

/** What the export step needs from the panel that owns it. */
export interface ExportContext {
  toolId: string;
  supportsBookmarks: boolean;
  state: OrganizeState;
  /** Forget the current file, as the panel's reset button does. */
  resetFile(): void;
  els: {
    runBtn: HTMLButtonElement;
    cancelBtn: HTMLButtonElement;
    resetBtn: HTMLButtonElement;
    errorBox: HTMLElement;
    progressWrap: HTMLElement;
    progressBar: HTMLElement;
    progressMsg: HTMLElement;
    resultWrap: HTMLElement;
    outputsEl: HTMLUListElement;
    notesEl: HTMLUListElement;
    blankSizeEl: HTMLSelectElement;
  };
}

/** The wired export step, so the panel can cancel an in-flight save on unload. */
export interface ExportHandle {
  invalidate(): void;
}

/** Wire the save button, its progress report and the reset button. */
export function wireExport(ctx: ExportContext): ExportHandle {
  const { state, els } = ctx;

  /*  Run                                                                   */
  /* ---------------------------------------------------------------------- */

  function renderOutputs(result: FileRunResult): void {
    els.resultWrap.hidden = false;
    renderFileOutputs(result, {
      host: els.outputsEl,
      notes: els.notesEl,
      layout: 'plain',
    });
  }

  const runner = createRun<FileRunResult>({
    ui: {
      runBtn: els.runBtn,
      cancelBtn: els.cancelBtn,
      progressWrap: els.progressWrap,
      progressBar: els.progressBar,
      progressMsg: els.progressMsg,
      errorBox: els.errorBox,
      resultWrap: els.resultWrap,
    },
    task: (signal, onProgress) =>
      runToolById<FileRunResult>(
        ctx.toolId,
        {
          files: [state.file!],
          options: {
            pages: buildPlan(state.pages),
            blankSize: els.blankSizeEl.value || DEFAULT_BLANK_SIZE,
            // Only the PDF-producing tools understand this name; the image
            // converter keeps its own page names.
            ...(ctx.toolId === 'pdf-image-convert'
              ? {}
              : { outputName: outputNameFor(state.file!.name) }),
            // Only PDF Studio has a bookmark option; the organiser tool ignores it.
            ...(ctx.supportsBookmarks
              ? { bookmarks: buildBookmarks(state.bookmarks, state.pages) }
              : {}),
          },
        },
        { signal, onProgress },
      ),
    onResult: renderOutputs,
    failureMessage: 'Saving failed',
  });

  function run(): void {
    if (!state.file) return;
    if (!state.pages.length) {
      showError(els.errorBox, 'There are no pages to save.', 'Pick a PDF with at least one page.');
      return;
    }
    void runner.run();
  }

  els.runBtn.addEventListener('click', run);
  els.cancelBtn.addEventListener('click', () => runner.abort());
  els.resetBtn.addEventListener('click', () => {
    runner.invalidate();
    ctx.resetFile();
    els.progressWrap.hidden = true;
    els.outputsEl.innerHTML = '';
    els.notesEl.innerHTML = '';
    els.resultWrap.hidden = true;
    clearError(els.errorBox);
  });

  return { invalidate: () => runner.invalidate() };
}
