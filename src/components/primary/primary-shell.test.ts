import { describe, it, expect } from 'vitest';
import { PrimaryQueueManager, type PrimaryFileItem } from './primary-shell.client';
import { capabilities } from '@/lib/capabilities';
import { writeOpfsFile, readOpfsFile, deleteOpfsFile, clearOpfsTemp } from '@/lib/opfs';

describe('primary-shell queue and capabilities', () => {
  it('detects system capabilities safely in jsdom', () => {
    expect(capabilities.isBrowser).toBe(true);
    expect(typeof capabilities.hardwareThreads).toBe('number');
    expect(typeof capabilities.webCodecs).toBe('boolean');
    expect(typeof capabilities.webgpu).toBe('boolean');
  });

  it('writes and reads temporary files via OPFS fallback store', async () => {
    const filename = 'test-doc.txt';
    const content = new Blob(['hello opfs world'], { type: 'text/plain' });
    const res = await writeOpfsFile(filename, content);
    expect(res.filename).toBe(filename);
    expect(res.size).toBe(content.size);

    const readBack = await readOpfsFile(filename);
    expect(await readBack.text()).toBe('hello opfs world');

    await deleteOpfsFile(filename);
    await clearOpfsTemp();
  });

  it('queues and processes 50 files sequentially with progress updates', async () => {
    const queueEvents: PrimaryFileItem[][] = [];
    const manager = new PrimaryQueueManager({
      onChange: (items) => queueEvents.push(items),
    });

    manager.setProcessor(async (file, signal, onProgress) => {
      onProgress(0.5, 'Converting');
      signal.throwIfAborted();
      onProgress(1.0, 'Done');
      return {
        filename: `output-${file.name}`,
        blob: new Blob([`processed-${file.name}`], { type: 'text/plain' }),
      };
    });

    const testFiles: File[] = [];
    for (let i = 1; i <= 50; i++) {
      const blob = new Blob([`file payload ${i}`], { type: 'text/plain' });
      testFiles.push(new File([blob], `sample-${i}.txt`, { type: 'text/plain' }));
    }

    manager.addFiles(testFiles);

    // Wait for queue processing to complete
    let waitCount = 0;
    while (manager.isProcessing && waitCount < 100) {
      await new Promise((r) => setTimeout(r, 20));
      waitCount++;
    }

    expect(manager.items.length).toBe(50);
    const allDone = manager.items.every((item) => item.status === 'done');
    expect(allDone).toBe(true);
    expect(manager.items[49]!.outputName).toBe('output-sample-50.txt');
  });

  it('supports item cancellation and retry', async () => {
    const manager = new PrimaryQueueManager();

    manager.setProcessor(async (_file, signal) => {
      await new Promise((r) => setTimeout(r, 50));
      if (signal.aborted) {
        throw new Error('Aborted');
      }
      return { filename: 'out.txt', blob: new Blob(['done']) };
    });

    const file = new File([new Blob(['test'])], 'cancel-test.txt');
    manager.addFiles([file]);

    const itemId = manager.items[0]!.id;
    manager.cancelItem(itemId);

    expect(manager.items[0]!.status).toBe('cancelled');

    while (manager.isProcessing) {
      await new Promise((r) => setTimeout(r, 10));
    }

    manager.retryItem(itemId);

    while (manager.isProcessing) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(manager.items[0]!.status).toBe('done');
  });

  it('handles out of memory quota errors gracefully', async () => {
    let oomReported = false;
    const manager = new PrimaryQueueManager({
      onOOM: () => {
        oomReported = true;
      },
    });

    manager.setProcessor(async () => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    });

    const file = new File([new Blob(['huge'])], 'huge.bin');
    manager.addFiles([file]);

    while (manager.isProcessing) {
      await new Promise((r) => setTimeout(r, 10));
    }

    expect(manager.items[0]!.status).toBe('error');
    expect(oomReported).toBe(true);
  });
});

describe('primary-shell real-tool routing', () => {
  it('errors with a helpful message when the mode has no route', async () => {
    const manager = new PrimaryQueueManager({ mode: 'no-such-mode' });
    manager.addFiles([new File([new Blob(['x'])], 'a.txt')]);
    while (manager.isProcessing) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(manager.items[0]!.status).toBe('error');
    expect(manager.items[0]!.message).toContain('not wired up yet');
  });

  it('runs a real registry tool for a mapped mode (passthrough zip-create)', async () => {
    const manager = new PrimaryQueueManager({ mode: 'zip-create' });
    const file = new File([new Blob(['hello zip'])], 'note.txt', { type: 'text/plain' });
    manager.addFiles([file]);
    let waited = 0;
    while (manager.isProcessing && waited < 300) {
      await new Promise((r) => setTimeout(r, 20));
      waited++;
    }
    const item = manager.items[0]!;
    expect(item.status).toBe('done');
    expect(item.outputBlob).toBeDefined();
    expect(item.outputName).toMatch(/\.zip$/);
  });
});
