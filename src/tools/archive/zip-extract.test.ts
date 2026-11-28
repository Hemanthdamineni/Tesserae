import { describe, it, expect, vi, beforeEach } from 'vitest';
import { gzipSync, zipSync } from 'fflate';
import { ToolError } from '@/lib/types';
import tool, { archiveKind } from './zip-extract.tool';
import createTool from './zip-create.tool';

// libarchive.js needs a Worker and WebAssembly, neither of which exists in
// jsdom, so the WASM decoder is stubbed. The routing, flattening, filter and
// error paths around it are the real code under test.
const libarchive = vi.hoisted(() => {
  const state = {
    encrypted: false as boolean | null,
    tree: {} as Record<string, unknown>,
    init: [] as { workerUrl?: string }[],
  };
  class Archive {
    static init(options: { workerUrl?: string }) {
      state.init.push(options);
      return options;
    }
    static async open() {
      return {
        hasEncryptedData: async () => state.encrypted,
        extractFiles: async () => state.tree,
        close: async () => {},
      };
    }
  }
  return { state, Archive };
});

vi.mock('libarchive.js', () => ({ Archive: libarchive.Archive }));

const file = (bytes: Uint8Array, name = 'input.zip') =>
  new File([bytes as unknown as BlobPart], name);

/** Minimal ustar archive: one regular file plus the two end-of-archive blocks. */
function tarFixture(name: string, text: string): Uint8Array {
  const data = new TextEncoder().encode(text);
  const padded = Math.ceil(data.length / 512) * 512;
  const out = new Uint8Array(512 + padded + 1024);
  const header = out.subarray(0, 512);
  header.set(new TextEncoder().encode(name), 0);
  header.set(new TextEncoder().encode(`${data.length.toString(8).padStart(11, '0')}\0`), 124);
  header[156] = 0x30; // regular file
  header.set(new TextEncoder().encode('ustar\0'), 257);
  out.set(data, 512);
  return out;
}

async function text(blob: Blob): Promise<string> {
  return new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
}

describe('archiveKind', () => {
  it('routes every advertised extension to its decoder', () => {
    expect(archiveKind('a.zip')).toBe('zip');
    expect(archiveKind('a.ZIP')).toBe('zip');
    expect(archiveKind('a.tar')).toBe('tar');
    expect(archiveKind('a.tar.gz')).toBe('tar');
    expect(archiveKind('a.tgz')).toBe('tar');
    expect(archiveKind('a.gz')).toBe('gzip');
    expect(archiveKind('a.rar')).toBe('libarchive');
    expect(archiveKind('a.7z')).toBe('libarchive');
    expect(archiveKind('a.tar.bz2')).toBe('libarchive');
    expect(archiveKind('a.tbz2')).toBe('libarchive');
    expect(archiveKind('a.tar.xz')).toBe('libarchive');
    expect(archiveKind('a.txz')).toBe('libarchive');
  });

  it('refuses names it cannot decode, including bare .bz2/.xz', () => {
    expect(archiveKind('a.pdf')).toBe('unsupported');
    expect(archiveKind('no-extension')).toBe('unsupported');
    expect(archiveKind('a.bz2')).toBe('unsupported');
    expect(archiveKind('a.xz')).toBe('unsupported');
  });
});

describe('zip-extract tool', () => {
  it('extracts ZIP entries and reports them', async () => {
    const bytes = zipSync({ 'a.txt': new TextEncoder().encode('hello') });
    const result = await tool.run({ files: [file(bytes)], options: {} });
    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]!.filename).toBe('a.txt');
    expect(await text(result.outputs[0]!.blob)).toBe('hello');
    const report = JSON.parse(result.report!.output);
    expect(report.headers).toEqual(['Path', 'Size', 'Status']);
    expect(report.rows).toEqual([['a.txt', '5', 'extracted']]);
  });

  it('filters entries and skips unsafe paths', async () => {
    const bytes = zipSync({
      'keep.log': new Uint8Array([1]),
      'skip.txt': new Uint8Array([2]),
      '../evil.txt': new Uint8Array([3]),
      '/etc/rooted.txt': new Uint8Array([4]),
    });
    const result = await tool.run({ files: [file(bytes)], options: { filter: '.log' } });
    expect(result.outputs.map((o) => o.filename)).toEqual(['keep.log']);
    const statuses = Object.fromEntries(
      (JSON.parse(result.report!.output).rows as string[][]).map((row) => [row[0], row[2]]),
    );
    expect(statuses).toEqual({
      'keep.log': 'extracted',
      'skip.txt': 'skipped',
      '../evil.txt': 'skipped',
      '/etc/rooted.txt': 'skipped',
    });
  });

  it('rejects a file that is not a ZIP', async () => {
    await expect(
      tool.run({ files: [file(new Uint8Array([1, 2, 3]))], options: {} }),
    ).rejects.toThrow(/ZIP/i);
  });

  it('extracts a real .tar.gz fixture', async () => {
    const archive = gzipSync(tarFixture('notes.txt', 'hello tar'));
    const result = await tool.run({ files: [file(archive, 'notes.tar.gz')], options: {} });
    expect(result.outputs.map((o) => o.filename)).toEqual(['notes.txt']);
    expect(await text(result.outputs[0]!.blob)).toBe('hello tar');
    expect(JSON.parse(result.report!.output).rows).toEqual([['notes.txt', '9', 'extracted']]);
    expect(result.stats).toEqual({ entries: 1, extracted: 1 });
  });

  it('applies the path filter to TAR entries', async () => {
    const archive = gzipSync(tarFixture('notes.txt', 'hello tar'));
    const result = await tool.run({
      files: [file(archive, 'notes.tgz')],
      options: { filter: 'nope' },
    });
    expect(result.outputs).toHaveLength(0);
    expect(JSON.parse(result.report!.output).rows).toEqual([['notes.txt', '9', 'skipped']]);
  });

  it('inflates a bare .gz file to its single payload', async () => {
    const archive = gzipSync(new TextEncoder().encode('plain text'));
    const result = await tool.run({ files: [file(archive, 'notes.txt.gz')], options: {} });
    expect(result.outputs.map((o) => o.filename)).toEqual(['notes.txt']);
    expect(await text(result.outputs[0]!.blob)).toBe('plain text');
  });

  it('round-trips a TAR created by zip-create', async () => {
    const created = await createTool.run({
      files: [new File(['hello'], 'a.txt'), new File(['world'], 'dir/b.txt')],
      options: { format: 'tar' },
    });
    const packed = new Uint8Array(await created.outputs[0]!.blob.arrayBuffer());
    const result = await tool.run({ files: [file(packed, 'archive.tar')], options: {} });
    expect(result.outputs.map((o) => o.filename).sort()).toEqual(['a.txt', 'dir__b.txt']);
    expect((await Promise.all(result.outputs.map((o) => o.blob.text()))).sort()).toEqual([
      'hello',
      'world',
    ]);
    expect(result.report?.render).toBe('table');
  });

  it('round-trips a gzipped TAR created by zip-create', async () => {
    const created = await createTool.run({
      files: [new File(['payload'], 'p.bin')],
      options: { format: 'tar.gz' },
    });
    const packed = new Uint8Array(await created.outputs[0]!.blob.arrayBuffer());
    const result = await tool.run({ files: [file(packed, 'archive.tar.gz')], options: {} });
    expect(await text(result.outputs[0]!.blob)).toBe('payload');
  });

  it('rejects data that is not a TAR', async () => {
    await expect(
      tool.run({ files: [file(new TextEncoder().encode('not a tar'), 'x.tar')], options: {} }),
    ).rejects.toThrow(/TAR/i);
  });

  it('refuses an extension it cannot open', async () => {
    await expect(
      tool.run({ files: [file(new Uint8Array([1]), 'report.pdf')], options: {} }),
    ).rejects.toThrow(/Cannot open/);
  });

  describe('libarchive formats', () => {
    beforeEach(() => {
      libarchive.state.encrypted = false;
      libarchive.state.tree = {};
      libarchive.state.init.length = 0;
    });

    it('extracts .rar entries, flattening folders', async () => {
      libarchive.state.tree = {
        'a.txt': new File(['x'], 'a.txt'),
        sub: { 'b.txt': new File(['yy'], 'b.txt') },
      };
      const result = await tool.run({ files: [file(new Uint8Array([0]), 'set.rar')], options: {} });
      expect(result.outputs.map((o) => o.filename)).toEqual(['a.txt', 'sub__b.txt']);
      expect(await text(result.outputs[1]!.blob)).toBe('yy');
      expect(JSON.parse(result.report!.output).rows).toEqual([
        ['a.txt', '1', 'extracted'],
        ['sub/b.txt', '2', 'extracted'],
      ]);
      expect(libarchive.state.init[0]!.workerUrl).toContain('vendor/libarchive/worker-bundle.js');
    });

    it('routes .7z and honours the path filter', async () => {
      libarchive.state.tree = {
        'a.txt': new File(['x'], 'a.txt'),
        'b.log': new File(['y'], 'b.log'),
      };
      const result = await tool.run({
        files: [file(new Uint8Array([0]), 'set.7z')],
        options: { filter: '.log' },
      });
      expect(result.outputs.map((o) => o.filename)).toEqual(['b.log']);
      expect(JSON.parse(result.report!.output).rows).toEqual([
        ['a.txt', '1', 'skipped'],
        ['b.log', '1', 'extracted'],
      ]);
    });

    it('refuses encrypted archives', async () => {
      libarchive.state.encrypted = true;
      await expect(
        tool.run({ files: [file(new Uint8Array([0]), 'secret.rar')], options: {} }),
      ).rejects.toThrow(/encrypted/i);
    });

    it('reports a corrupt archive instead of returning nothing', async () => {
      libarchive.state.tree = {};
      const run = tool.run({ files: [file(new Uint8Array([0]), 'broken.rar')], options: {} });
      await expect(run).rejects.toBeInstanceOf(ToolError);
      await expect(run).rejects.toThrow(/No files could be read/);
    });
  });
});
