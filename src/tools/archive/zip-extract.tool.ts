import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { gunzipSync, unzip } from 'fflate';
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js';
import type { Archive as ArchiveClass } from 'libarchive.js';
import { meta } from './zip-extract.meta';

const MAX_ENTRIES = 200;
const TAR_BLOCK = 512;

export type ArchiveKind = 'zip' | 'tar' | 'gzip' | 'libarchive' | 'unsupported';

/**
 * Route by file name. Bare .bz2/.xz are absent on purpose: libarchive only
 * decodes them inside a container (checked against libarchive.js 2.0.2).
 */
export function archiveKind(name: string): ArchiveKind {
  const n = name.toLowerCase();
  if (n.endsWith('.zip')) return 'zip';
  if (n.endsWith('.tar') || n.endsWith('.tar.gz') || n.endsWith('.tgz')) return 'tar';
  if (n.endsWith('.gz')) return 'gzip';
  if (/\.(rar|7z|tar\.bz2|tbz2|tar\.xz|txz)$/.test(n)) return 'libarchive';
  return 'unsupported';
}

function safePath(path: string): boolean {
  const segments = path.replace(/\\/g, '/').split('/');
  return (
    !!path &&
    !path.startsWith('/') &&
    !/^[A-Za-z]:/.test(path) &&
    segments.every((part) => !!part && part !== '.' && part !== '..')
  );
}

function entryStatus(path: string, filter: string, taken: number): string {
  if (!safePath(path) || (filter && !path.includes(filter))) return 'skipped';
  return taken < MAX_ENTRIES ? 'extracted' : 'skipped (limit)';
}

interface ZipCentralEntry {
  path: string;
  encrypted: boolean;
}

/** Read the central directory to detect encryption and, if safe, delegate the rest to unzip. */
function parseCentralDirectory(bytes: Uint8Array): ZipCentralEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0)
    throw new ToolError(
      'Could not find the ZIP central directory.',
      'The file is not a valid ZIP archive.',
    );
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries: ZipCentralEntry[] = [];
  for (let i = 0; i < count && offset + 46 <= bytes.length; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const flags = view.getUint16(offset + 8, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLen);
    let path: string;
    try {
      path = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes);
    } catch {
      path = new TextDecoder('latin1').decode(nameBytes);
    }
    entries.push({ path, encrypted: (flags & 0x0001) !== 0 });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

type Part = { outputs: FileRunResult['outputs']; rows: string[][] };

function emit(entries: [string, Uint8Array][], filter: string, signal?: AbortSignal): Part {
  const rows: string[][] = [];
  const outputs: FileRunResult['outputs'] = [];
  for (const [path, bytes] of entries) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const status = entryStatus(path, filter, outputs.length);
    if (status === 'extracted') {
      outputs.push({
        filename: path.replace(/\//g, '__'),
        blob: new Blob([bytes.slice().buffer as ArrayBuffer]),
      });
    }
    rows.push([path, String(bytes.length), status]);
  }
  return { outputs, rows };
}

async function extractEncryptedZip(
  raw: Uint8Array,
  filter: string,
  password: string,
  signal?: AbortSignal,
): Promise<Part> {
  if (!password) {
    throw new ToolError(
      'This archive is password-protected.',
      'Enter its password to extract the files.',
    );
  }
  const entries: [string, Uint8Array][] = [];
  try {
    const reader = new ZipReader(new Uint8ArrayReader(raw), { password, useWebWorkers: false });
    try {
      for (const entry of await reader.getEntries()) {
        if (entry.directory) continue;
        entries.push([entry.filename, await entry.getData(new Uint8ArrayWriter())]);
      }
    } finally {
      await reader.close();
    }
  } catch {
    throw new ToolError(
      'This archive is password-protected.',
      'The password is incorrect, or the archive is damaged.',
    );
  }
  return emit(entries, filter, signal);
}

async function extractZip(
  file: File,
  filter: string,
  password: string,
  signal?: AbortSignal,
): Promise<Part> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const directory = parseCentralDirectory(raw);
  if (directory.some((e) => e.encrypted)) {
    return extractEncryptedZip(raw, filter, password, signal);
  }
  let entries: Record<string, Uint8Array>;
  try {
    const { promise, resolve, reject } = Promise.withResolvers<Record<string, Uint8Array>>();
    unzip(raw, (err, data) => (err ? reject(err) : resolve(data)));
    entries = await promise;
  } catch {
    throw new ToolError(
      'Could not read this ZIP archive.',
      'The file may be invalid or use an unsupported compression method.',
    );
  }
  return emit(Object.entries(entries), filter, signal);
}

async function extractTar(file: File, filter: string, signal?: AbortSignal): Promise<Part> {
  const raw = new Uint8Array(await file.arrayBuffer());
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  let bytes = raw;
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    try {
      bytes = gunzipSync(raw);
    } catch {
      throw new ToolError('Could not decompress this TAR.', 'The gzip wrapper is invalid.');
    }
  }
  const rows: string[][] = [];
  const outputs: FileRunResult['outputs'] = [];
  let offset = 0;
  while (offset + TAR_BLOCK <= bytes.length) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const header = bytes.subarray(offset, offset + TAR_BLOCK);
    // End of archive: two zero blocks.
    if (!header.some((b) => b !== 0)) break;
    const nameField = new TextDecoder().decode(header.subarray(0, 100)).replace(/\0.*$/, '');
    if (!nameField) break;
    const sizeOctal = new TextDecoder().decode(header.subarray(124, 136)).replace(/[ \0]/g, '');
    const size = sizeOctal ? parseInt(sizeOctal, 8) : 0;
    if (!Number.isFinite(size) || size < 0 || offset + TAR_BLOCK + size > bytes.length)
      throw new ToolError('Invalid TAR archive.', 'A header declares an out-of-bounds file size.');
    const typeflag = String.fromCharCode(header[156] ?? 0x30);
    const isRegular = typeflag === '0' || typeflag === '\0' || typeflag === '';
    const dataStart = offset + TAR_BLOCK;
    const name = safePath(nameField) ? nameField : '';
    if (isRegular && name) {
      const data = bytes.subarray(dataStart, dataStart + size);
      const status = entryStatus(name, filter, outputs.length);
      if (status === 'extracted') {
        outputs.push({ filename: name.replace(/\//g, '__'), blob: new Blob([data]) });
      }
      rows.push([name, String(size), status]);
    } else {
      rows.push([nameField, String(size), 'skipped']);
    }
    offset += TAR_BLOCK + size + ((TAR_BLOCK - (size % TAR_BLOCK)) % TAR_BLOCK);
  }
  if (!rows.length) throw new ToolError('Not a TAR archive.', 'No ustar header blocks were found.');
  return { outputs, rows };
}

async function extractGzip(file: File, filter: string): Promise<Part> {
  let bytes: Uint8Array;
  try {
    bytes = gunzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ToolError(
      'Could not decompress this gzip file.',
      'The file may be corrupt or not actually gzip-compressed.',
    );
  }
  const name = file.name.replace(/\.gz$/i, '') || 'decompressed';
  const status = entryStatus(name, filter, 0);
  return {
    outputs:
      status === 'extracted'
        ? [{ filename: name, blob: new Blob([bytes.slice().buffer as ArrayBuffer]) }]
        : [],
    rows: [[name, String(bytes.length), status]],
  };
}

type ArchiveTree = Record<string, unknown>;

function flatten(tree: ArchiveTree, prefix = ''): { path: string; file: File }[] {
  const out: { path: string; file: File }[] = [];
  for (const [name, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}/${name}` : name;
    if (value instanceof File) out.push({ path, file: value });
    else if (value && typeof value === 'object') out.push(...flatten(value as ArchiveTree, path));
  }
  return out;
}

let libarchive: Promise<typeof ArchiveClass> | undefined;

/**
 * libarchive.js runs in its own worker, so the generic tool worker is disabled
 * in the meta. Worker and wasm are vendored to public/vendor/libarchive.
 */
function loadLibarchive(): Promise<typeof ArchiveClass> {
  libarchive ??= import('libarchive.js')
    .then((mod) => {
      mod.Archive.init({
        workerUrl: `${import.meta.env.BASE_URL}vendor/libarchive/worker-bundle.js`,
      });
      return mod.Archive;
    })
    .catch((err: unknown) => {
      libarchive = undefined; // a failed load must not poison later attempts
      throw err;
    });
  return libarchive;
}

async function extractLibarchive(file: File, filter: string): Promise<Part> {
  const Archive = await loadLibarchive();
  const reader = await Archive.open(file).catch(() => {
    throw new ToolError(
      'Could not open this archive.',
      'The file may be corrupt, encrypted, or not a supported archive.',
    );
  });
  try {
    if ((await reader.hasEncryptedData()) === true) {
      throw new ToolError(
        'This archive is encrypted.',
        'ZIP passwords are supported here; RAR and 7z passwords are not. Use password-aware software for those.',
      );
    }
    let tree: ArchiveTree;
    try {
      tree = (await reader.extractFiles()) as ArchiveTree;
    } catch {
      throw new ToolError(
        'Could not read this archive.',
        'The file may be corrupt or use a compression method this build cannot decode.',
      );
    }
    const entries = flatten(tree ?? {});
    if (!entries.length) {
      throw new ToolError(
        'No files could be read from this archive.',
        'The file may be corrupt or use a compression method this build cannot decode.',
      );
    }
    const rows: string[][] = [];
    const outputs: FileRunResult['outputs'] = [];
    for (const entry of entries) {
      const status = entryStatus(entry.path, filter, outputs.length);
      if (status === 'extracted') {
        outputs.push({ filename: entry.path.replace(/\//g, '__'), blob: entry.file });
      }
      rows.push([entry.path, String(entry.file.size), status]);
    }
    return { outputs, rows };
  } finally {
    await reader.close().catch(() => {});
  }
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const { files, signal, onProgress } = input;
  const o = resolveOptions(meta, input.options);
  const filter = String(o.filter ?? '');
  const password = String(o.password ?? '');
  if (!files.length) throw new ToolError('Choose an archive file.');
  const rows: string[][] = [];
  const outputs: FileRunResult['outputs'] = [];
  for (const file of files) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const kind = archiveKind(file.name);
    const part =
      kind === 'zip'
        ? await extractZip(file, filter, password, signal)
        : kind === 'tar'
          ? await extractTar(file, filter, signal)
          : kind === 'gzip'
            ? await extractGzip(file, filter)
            : kind === 'libarchive'
              ? await extractLibarchive(file, filter)
              : null;
    if (!part) {
      throw new ToolError(
        `Cannot open “${file.name}”.`,
        'Supported: ZIP, RAR, 7z, TAR, TAR.GZ, TGZ, TAR.BZ2, TBZ2, TAR.XZ, TXZ and GZ. Bare .bz2/.xz, password-protected RAR/7z and other encrypted archives are not supported.',
      );
    }
    outputs.push(...part.outputs);
    rows.push(...part.rows);
  }
  onProgress?.(1, 'Archive processed');
  return {
    outputs,
    report: {
      output: JSON.stringify({ headers: ['Path', 'Size', 'Status'], rows }),
      render: 'table',
    },
    notes: rows.some((row) => row[2] === 'skipped (limit)')
      ? [`Extraction is limited to the first ${MAX_ENTRIES} matching entries.`]
      : undefined,
    stats: { entries: rows.length, extracted: outputs.length },
  };
}
const tool: FileToolModule = { meta, run };
export default tool;
