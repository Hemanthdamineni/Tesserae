import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  consumeFileHandoff,
  consumeTextHandoff,
  HANDOFF_DB_NAME,
  HANDOFF_FILE_KEY,
  HANDOFF_STORE,
  HANDOFF_TEXT_KEY,
  HANDOFF_TTL_MS,
  saveFileHandoff,
  saveTextHandoff,
} from './handoff';
describe('text handoff', () => {
  beforeEach(() => sessionStorage.clear());
  it('saves and consumes a payload once', () => {
    saveTextHandoff({ text: 'hello', sourceTool: 'base64' });
    const entry = consumeTextHandoff();
    expect(entry).toMatchObject({ text: 'hello', sourceTool: 'base64' });
    expect(consumeTextHandoff()).toBeNull();
  });
  it('returns null when nothing was saved', () => {
    expect(consumeTextHandoff()).toBeNull();
  });
  it('drops an expired payload', () => {
    saveTextHandoff({ text: 'old' });
    expect(consumeTextHandoff(Date.now() + HANDOFF_TTL_MS + 1)).toBeNull();
  });
  it('ignores malformed payloads', () => {
    sessionStorage.setItem(HANDOFF_TEXT_KEY, 'not json');
    expect(consumeTextHandoff()).toBeNull();
    sessionStorage.setItem(HANDOFF_TEXT_KEY, JSON.stringify({ kind: 'text', text: '' }));
    expect(consumeTextHandoff()).toBeNull();
  });
});
/**
 * An in-memory `IDBFactory` fake: one store, requests answer on a microtask.
 * `onsuccess` is read after the tick, so an open request that nobody awaited
 * cannot resolve anything later.
 */
function fakeIndexedDB(): IDBFactory {
  const rows = new Map<string, unknown>();
  const later = (fn: () => void) => queueMicrotask(fn);
  const open = (() => {
    const request: Record<string, unknown> = {
      result: {
        objectStoreNames: { contains: () => true },
        close: () => {},
        transaction: () => {
          const tx: Record<string, unknown> = { error: null };
          tx.objectStore = () => ({
            put: (value: unknown, key: string) => {
              rows.set(key, value);
              later(() => (tx.oncomplete as (() => void) | null)?.());
            },
            get: (key: string) => {
              // Two ticks: the result lands first, then the transaction
              // completes, as with a real request the caller has awaited.
              const get: Record<string, unknown> = { onsuccess: null };
              later(() =>
                later(() => {
                  get.result = rows.get(key);
                  (get.onsuccess as (() => void) | null)?.();
                  later(() => (tx.oncomplete as (() => void) | null)?.());
                }),
              );
              return get;
            },
            delete: (key: string) => rows.delete(key),
          });
          return tx;
        },
      },
    };
    later(() => (request.onsuccess as (() => void) | null)?.());
    return request;
  }) as unknown as IDBFactory['open'];
  return { open } as unknown as IDBFactory;
}
describe('file handoff', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  beforeEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: fakeIndexedDB(),
      configurable: true,
      writable: true,
    });
  });
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'indexedDB', original);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  });
  it('treats a missing IndexedDB as no handoff', async () => {
    Reflect.deleteProperty(globalThis, 'indexedDB');
    await expect(saveFileHandoff([new File(['x'], 'x.txt')])).resolves.toBeUndefined();
    expect(await consumeFileHandoff()).toBeNull();
  });
  it('uses the documented database, store and record', () => {
    expect(HANDOFF_DB_NAME).toBe('tesserae-handoff');
    expect(HANDOFF_STORE).toBe('pending');
    expect(HANDOFF_FILE_KEY).toBe('files');
  });
  it('round-trips files once, with their source tool', async () => {
    const file = new File(['hello'], 'a.txt', { type: 'text/plain' });
    await saveFileHandoff([file], 'smart-drop');
    const entry = await consumeFileHandoff();
    expect(entry?.files.map((f) => f.name)).toEqual(['a.txt']);
    expect(entry?.sourceTool).toBe('smart-drop');
    expect(await consumeFileHandoff()).toBeNull();
  });
  it('drops an expired file payload', async () => {
    await saveFileHandoff([new File(['x'], 'x.txt')]);
    expect(await consumeFileHandoff(Date.now() + HANDOFF_TTL_MS + 1)).toBeNull();
  });
});
