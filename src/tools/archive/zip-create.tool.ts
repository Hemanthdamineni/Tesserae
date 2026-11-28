import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { gzipSync, zip } from 'fflate';
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js';
import { buildTar } from './zip-create.core';
import { meta } from './zip-create.meta';

interface Entry {
  name: string;
  data: Uint8Array;
  mtime: number;
}

/** Swap whatever archive extension the name carries for `ext`. */
function withExtension(name: string, ext: string): string {
  return name.replace(/\.(zip|tar|tar\.gz|tgz)$/i, '') + ext;
}

async function zipPlain(entries: Entry[], level: number): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (const entry of entries) files[entry.name] = entry.data;
  const { promise, resolve, reject } = Promise.withResolvers<Uint8Array>();
  zip(
    files,
    { level: Math.max(0, Math.min(9, level)) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 },
    (err, data) => {
      if (err) reject(new ToolError('ZIP creation failed.', err.message));
      else resolve(data);
    },
  );
  return promise;
}

async function zipEncrypted(
  entries: Entry[],
  level: number,
  password: string,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  try {
    const writer = new ZipWriter(new Uint8ArrayWriter(), {
      password,
      encryptionStrength: 3,
      level: Math.max(0, Math.min(9, level)),
      useWebWorkers: false,
      signal,
    });
    for (const entry of entries) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      await writer.add(entry.name, new Uint8ArrayReader(entry.data));
    }
    return await writer.close();
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new ToolError('ZIP creation failed.', (err as Error).message);
  }
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, signal, onProgress } = input;
  const o = resolveOptions(meta, input.options);
  if (!files.length) throw new ToolError('Choose at least one file.');
  const format = String(o.format || 'zip');
  const password = String(o.password ?? '');
  if (password && format !== 'zip') {
    throw new ToolError(
      'Passwords only apply to ZIP archives.',
      'Choose the ZIP format, or clear the password to create a TAR.',
    );
  }
  const entries: Entry[] = [];
  let total = 0;
  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const file = files[i]!;
    const rawName = o.flatten
      ? file.name.split(/[\\/]/).pop()!
      : file.webkitRelativePath || file.name;
    const name = rawName.replace(/\\/g, '/');
    if (
      !name ||
      name.startsWith('/') ||
      /^[A-Za-z]:/.test(name) ||
      name.split('/').some((part) => !part || part === '.' || part === '..')
    ) {
      throw new ToolError(
        'Invalid archive path.',
        'Archive entry paths must be relative and cannot contain empty, dot or traversal segments.',
      );
    }
    const data = new Uint8Array(await file.arrayBuffer());
    total += file.size;
    entries.push({
      name,
      data,
      mtime: Math.floor(Math.max(0, file.lastModified || Date.now()) / 1000),
    });
    onProgress?.((i + 1) / files.length, `Adding ${file.name}`);
  }

  const level = Number(o.level) || 0;
  let filename = String(o.zipName || 'bundle.zip');
  let type = 'application/zip';
  let bytes: Uint8Array;
  if (format === 'zip') {
    bytes = password
      ? await zipEncrypted(entries, level, password, signal)
      : await zipPlain(entries, level);
  } else {
    const tar = buildTar(entries);
    if (format === 'tar.gz') {
      bytes = gzipSync(tar);
      filename = withExtension(filename, '.tar.gz');
      type = 'application/gzip';
    } else {
      bytes = tar;
      filename = withExtension(filename, '.tar');
      type = 'application/x-tar';
    }
  }
  return {
    outputs: [{ filename, blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type }) }],
    stats: {
      files: files.length,
      inputBytes: total,
      outputBytes: bytes.length,
      ratio: total ? bytes.length / total : 0,
    },
  };
}
const tool: FileToolModule = { meta, run };
export default tool;
