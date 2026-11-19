import { downloadZip } from '@/lib/files';
import { resolveModeRoute } from '@/lib/mode-routes';
import { runToolById, type RunOptions } from '@/lib/worker/client';

export type JobStatus = 'queued' | 'processing' | 'done' | 'error' | 'cancelled';

export interface PrimaryFileItem {
  id: string;
  file: File;
  thumbnailUrl?: string;
  status: JobStatus;
  progress: number;
  message?: string;
  outputBlob?: Blob;
  outputName?: string;
  error?: string;
  abortController?: AbortController;
}

export type FileProcessor = (
  file: File,
  signal: AbortSignal,
  onProgress: (p: number, msg?: string) => void,
) => Promise<{ filename: string; blob: Blob }>;

export class PrimaryQueueManager {
  items: PrimaryFileItem[] = [];
  isProcessing = false;
  mode: string = '';
  private processor?: FileProcessor;
  private onChange?: (items: PrimaryFileItem[]) => void;
  private onOOM?: (msg: string) => void;

  constructor(opts?: {
    mode?: string;
    processor?: FileProcessor;
    onChange?: (items: PrimaryFileItem[]) => void;
    onOOM?: (msg: string) => void;
  }) {
    this.mode = opts?.mode || '';
    this.processor = opts?.processor;
    this.onChange = opts?.onChange;
    this.onOOM = opts?.onOOM;
  }

  setProcessor(fn: FileProcessor) {
    this.processor = fn;
  }

  addFiles(files: FileList | File[]) {
    const newItems: PrimaryFileItem[] = Array.from(files).map((file, i) => {
      let thumbnailUrl: string | undefined;
      if (file.type.startsWith('image/')) {
        thumbnailUrl = URL.createObjectURL(file);
      }
      return {
        id: `job-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        thumbnailUrl,
        status: 'queued',
        progress: 0,
        message: 'Queued',
      };
    });

    this.items.push(...newItems);
    this.notify();
    if (!this.isProcessing) {
      void this.processQueue();
    }
  }

  cancelItem(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (!item) return;
    if (item.status === 'processing' && item.abortController) {
      item.abortController.abort();
    }
    item.status = 'cancelled';
    item.message = 'Cancelled';
    this.notify();
  }

  retryItem(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (!item) return;
    item.status = 'queued';
    item.progress = 0;
    item.error = undefined;
    item.message = 'Queued';
    this.notify();
    if (!this.isProcessing) {
      void this.processQueue();
    }
  }

  removeItem(id: string) {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx !== -1) {
      const item = this.items[idx];
      if (item && item.thumbnailUrl) {
        URL.revokeObjectURL(item.thumbnailUrl);
      }
      this.items.splice(idx, 1);
      this.notify();
    }
  }

  clearAll() {
    for (const item of this.items) {
      if (item.status === 'processing' && item.abortController) {
        item.abortController.abort();
      }
      if (item.thumbnailUrl) {
        URL.revokeObjectURL(item.thumbnailUrl);
      }
    }
    this.items = [];
    this.isProcessing = false;
    this.notify();
  }

  async downloadAllZip(zipName = 'processed-files.zip') {
    const ready = this.items.filter((i) => i.status === 'done' && i.outputBlob && i.outputName);
    if (!ready.length) return;
    const files = ready.map((r) => ({
      filename: r.outputName!,
      blob: r.outputBlob!,
    }));
    await downloadZip(files, zipName);
  }

  private async processQueue() {
    this.isProcessing = true;
    while (true) {
      const next = this.items.find((i) => i.status === 'queued');
      if (!next) break;

      next.status = 'processing';
      next.progress = 0;
      next.message = 'Starting...';
      const ac = new AbortController();
      next.abortController = ac;
      this.notify();

      try {
        if (!this.processor && this.mode) {
          // Real tool execution: the landing page's mode is routed to the
          // registered tool that implements it (see src/lib/mode-routes.ts).
          const route = resolveModeRoute(this.mode);
          if (!route) {
            throw new Error(
              `This page's tool (“${this.mode}”) is not wired up yet — use the tool's workbench page instead.`,
            );
          }
          const result = await runToolById<{ outputs: { filename: string; blob: Blob }[] }>(
            route.toolId,
            { files: [next.file], options: route.options ?? {} },
            {
              signal: ac.signal,
              onProgress: (pct: number, msg?: string) => {
                next.progress = Math.max(0, Math.min(1, pct));
                if (msg) next.message = msg;
                this.notify();
              },
            } satisfies RunOptions,
          );
          const first = result.outputs?.[0];
          if (!first) throw new Error('The tool produced no output file for this input.');
          next.outputName = first.filename || `processed-${next.file.name}`;
          next.outputBlob = first.blob;
        } else if (this.processor) {
          const res = await this.processor(next.file, ac.signal, (pct, msg) => {
            next.progress = pct;
            if (msg) next.message = msg;
            this.notify();
          });
          next.outputName = res.filename;
          next.outputBlob = res.blob;
        } else {
          // No mode and no explicit processor: passthrough so the queue still
          // demonstrates its bookkeeping (used only by unit tests).
          await new Promise((r) => setTimeout(r, 0));
          next.outputName = `processed-${next.file.name}`;
          next.outputBlob = next.file;
        }
        next.status = 'done';
        next.progress = 1;
        next.message = 'Completed';
      } catch (err: unknown) {
        if ((next.status as JobStatus) === 'queued') {
          // Item was retried while aborted, preserve queued state
          return;
        }
        if (ac.signal.aborted) {
          next.status = 'cancelled';
          next.message = 'Cancelled';
        } else {
          const error = err as { name?: string; message?: string };
          if (
            error?.name === 'QuotaExceededError' ||
            error?.message?.toLowerCase().includes('out of memory') ||
            error?.message?.toLowerCase().includes('quota')
          ) {
            next.status = 'error';
            next.error = 'Out of memory';
            next.message = 'Failed: Out of memory';
            this.onOOM?.('Device ran out of memory. Try processing fewer files at once or closing other tabs.');
          } else {
            next.status = 'error';
            next.error = error?.message || 'Processing failed';
            next.message = `Failed: ${error?.message || 'Error'}`;
          }
        }
      } finally {
        next.abortController = undefined;
        this.notify();
      }
    }
    this.isProcessing = false;
    this.notify();
  }

  private notify() {
    this.onChange?.([...this.items]);
  }
}
