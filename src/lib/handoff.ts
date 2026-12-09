/**
 * Tool-to-tool handoff: pass text or files from one tool straight into another
 * (`/tools/<id>?handoff=1`).
 *
 * Text rides in `sessionStorage`; files go to IndexedDB. Both entries carry a
 * timestamp and are dropped after {@link HANDOFF_TTL_MS}, so a stale handoff
 * from an abandoned tab never surprises someone. Nothing leaves the device and a
 * blocked store degrades to "no handoff", never an error.
 */
/** `sessionStorage` key holding a pending text handoff. */
export const HANDOFF_TEXT_KEY = 'tb-handoff-text';
/** IndexedDB database, store and record key for a pending file handoff. */
export const HANDOFF_DB_NAME = 'tesserae-handoff';
export const HANDOFF_STORE = 'pending';
export const HANDOFF_FILE_KEY = 'files';
/** How long a handoff stays valid. */
export const HANDOFF_TTL_MS = 5 * 60 * 1000;
export interface TextHandoff {
  kind: 'text';
  text: string;
  sourceTool?: string;
  savedAt: number;
}
export interface FileHandoff {
  kind: 'files';
  files: File[];
  sourceTool?: string;
  savedAt: number;
}
export interface TextHandoffPayload {
  text: string;
  sourceTool?: string;
}
function store(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}
/** Save text for the next tool page; a no-op when storage is unavailable. */
export function saveTextHandoff(payload: TextHandoffPayload): void {
  const entry: TextHandoff = {
    kind: 'text',
    text: payload.text,
    sourceTool: payload.sourceTool,
    savedAt: Date.now(),
  };
  try {
    store()?.setItem(HANDOFF_TEXT_KEY, JSON.stringify(entry));
  } catch {
    /* quota or a blocked store — the receiving tool simply starts empty */
  }
}
/** Take (and clear) a fresh text handoff, or null when there is none. */
export function consumeTextHandoff(now = Date.now()): TextHandoff | null {
  const s = store();
  if (!s) return null;
  let raw: string | null = null;
  try {
    raw = s.getItem(HANDOFF_TEXT_KEY);
    if (raw !== null) s.removeItem(HANDOFF_TEXT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw) as Partial<TextHandoff>;
    if (entry.kind !== 'text' || typeof entry.text !== 'string' || !entry.text) return null;
    if (typeof entry.savedAt !== 'number' || now - entry.savedAt > HANDOFF_TTL_MS) return null;
    return {
      kind: 'text',
      text: entry.text,
      sourceTool: typeof entry.sourceTool === 'string' ? entry.sourceTool : undefined,
      savedAt: entry.savedAt,
    };
  } catch {
    return null;
  }
}
function openDatabase(): Promise<IDBDatabase> {
  const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase>();
  const request = globalThis.indexedDB.open(HANDOFF_DB_NAME, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(HANDOFF_STORE)) db.createObjectStore(HANDOFF_STORE);
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
  return promise;
}
type StoredFiles = Omit<FileHandoff, 'kind'>;
/** Save files for the next tool page. Resolves even when IndexedDB is absent. */
export async function saveFileHandoff(files: File[], sourceTool?: string): Promise<void> {
  if (!files.length || typeof globalThis.indexedDB === 'undefined') return;
  const entry: StoredFiles = { files, sourceTool, savedAt: Date.now() };
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    const written = Promise.withResolvers<void>();
    const tx = db.transaction(HANDOFF_STORE, 'readwrite');
    tx.objectStore(HANDOFF_STORE).put(entry, HANDOFF_FILE_KEY);
    tx.oncomplete = () => written.resolve();
    tx.onerror = () => written.reject(tx.error ?? new Error('IndexedDB write failed'));
    await written.promise;
  } catch {
    /* private mode, a sandbox without storage, quota — no handoff, no crash */
  } finally {
    db?.close();
  }
}
/** Take (and clear) fresh files from the last handoff, or null when none. */
export async function consumeFileHandoff(now = Date.now()): Promise<FileHandoff | null> {
  if (typeof globalThis.indexedDB === 'undefined') return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    const read = Promise.withResolvers<StoredFiles | undefined>();
    const tx = db.transaction(HANDOFF_STORE, 'readwrite');
    const objectStore = tx.objectStore(HANDOFF_STORE);
    const request = objectStore.get(HANDOFF_FILE_KEY);
    let found: StoredFiles | undefined;
    request.onsuccess = () => {
      found = request.result as StoredFiles | undefined;
      if (found) objectStore.delete(HANDOFF_FILE_KEY);
    };
    tx.oncomplete = () => read.resolve(found);
    tx.onerror = () => read.reject(tx.error ?? new Error('IndexedDB read failed'));
    const entry = await read.promise;
    if (!entry || !Array.isArray(entry.files) || !entry.files.length) return null;
    if (typeof entry.savedAt !== 'number' || now - entry.savedAt > HANDOFF_TTL_MS) return null;
    return {
      kind: 'files',
      files: entry.files,
      sourceTool: typeof entry.sourceTool === 'string' ? entry.sourceTool : undefined,
      savedAt: entry.savedAt,
    };
  } catch {
    return null;
  } finally {
    db?.close();
  }
}
