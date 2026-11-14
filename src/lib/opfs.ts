/**
 * Origin Private File System (OPFS) helper for temporary storage of large files (> 200 MB).
 * Provides streaming chunk writes, quota detection, and automatic cleanup.
 */

import { capabilities } from './capabilities';

const memoryStore = new Map<string, Blob>();

export interface OpfsTempResult {
  filename: string;
  size: number;
  getBlob: () => Promise<Blob>;
}

export async function getOpfsDirectory(subfolder = 'tesserae-temp'): Promise<FileSystemDirectoryHandle | null> {
  if (!capabilities.opfs || typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    return null;
  }
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(subfolder, { create: true });
  } catch {
    return null;
  }
}

export async function writeOpfsFile(
  filename: string,
  data: Blob | Uint8Array | ReadableStream<Uint8Array>,
  subfolder = 'tesserae-temp',
): Promise<OpfsTempResult> {
  const dir = await getOpfsDirectory(subfolder);

  if (!dir) {
    // Fall back to in-memory blob map when OPFS is unavailable
    let blob: Blob;
    if (data instanceof Blob) {
      blob = data;
    } else if (data instanceof Uint8Array) {
      const part = data.slice() as unknown as BlobPart;
      blob = new Blob([part]);
    } else {
      const reader = data.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      blob = new Blob(chunks as unknown as BlobPart[]);
    }
    memoryStore.set(filename, blob);
    return {
      filename,
      size: blob.size,
      getBlob: async () => blob,
    };
  }

  try {
    const fileHandle = await dir.getFileHandle(filename, { create: true });
    // In workers with sync access handle, prefer createSyncAccessHandle for streaming, otherwise createWritable
    if ('createWritable' in fileHandle) {
      const writable = await fileHandle.createWritable();
      if (data instanceof ReadableStream) {
        await data.pipeTo(writable);
      } else {
        await writable.write(data as unknown as BufferSource);
        await writable.close();
      }
    } else {
      // Fallback for browsers without createWritable on FileSystemFileHandle
      let blob: Blob;
      if (data instanceof Blob) {
        blob = data;
      } else if (data instanceof Uint8Array) {
        const part = data.slice() as unknown as BlobPart;
        blob = new Blob([part]);
      } else {
        const reader = data.getReader();
        const chunks: Uint8Array[] = [];
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) chunks.push(value);
        }
        blob = new Blob(chunks as unknown as BlobPart[]);
      }
      memoryStore.set(filename, blob);
      return {
        filename,
        size: blob.size,
        getBlob: async () => blob,
      };
    }

    const file = await fileHandle.getFile();
    return {
      filename,
      size: file.size,
      getBlob: async () => {
        const h = await dir.getFileHandle(filename);
        return await h.getFile();
      },
    };
  } catch (err: unknown) {
    const error = err as { name?: string; message?: string };
    if (error?.name === 'QuotaExceededError') {
      throw new Error(
        'Storage quota exceeded. The file is too large for the browser temporary storage. Try closing other tabs or processing a smaller file.',
        { cause: err },
      );
    }
    throw err;
  }
}

export async function readOpfsFile(filename: string, subfolder = 'tesserae-temp'): Promise<Blob> {
  const dir = await getOpfsDirectory(subfolder);
  if (!dir) {
    const blob = memoryStore.get(filename);
    if (!blob) throw new Error(`Temporary file "${filename}" not found`);
    return blob;
  }
  const handle = await dir.getFileHandle(filename);
  return await handle.getFile();
}

export async function deleteOpfsFile(filename: string, subfolder = 'tesserae-temp'): Promise<void> {
  memoryStore.delete(filename);
  const dir = await getOpfsDirectory(subfolder);
  if (dir) {
    try {
      await dir.removeEntry(filename);
    } catch {
      // File may already be removed
    }
  }
}

export async function clearOpfsTemp(subfolder = 'tesserae-temp'): Promise<void> {
  memoryStore.clear();
  if (capabilities.opfs && typeof navigator !== 'undefined' && navigator.storage?.getDirectory) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(subfolder, { recursive: true });
    } catch {
      // Directory may not exist
    }
  }
}
