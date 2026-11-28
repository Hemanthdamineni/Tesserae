import { describe, it, expect } from 'vitest';
import { gunzipSync, unzipSync } from 'fflate';
import tool from './zip-create.tool';
import extractTool from './zip-extract.tool';

function file(content: string, name = 'a.txt'): File {
  return new File([content], name, { type: 'text/plain', lastModified: 0 });
}
const readBytes = async (r: Awaited<ReturnType<typeof tool.run>>) =>
  new Uint8Array(await r.outputs[0]!.blob.arrayBuffer());
const asFile = (bytes: Uint8Array, name: string) => new File([bytes as unknown as BlobPart], name);

describe('zip-create', () => {
  it('zips files and round-trips through unzipSync', async () => {
    const r = await tool.run({
      files: [file('hello', 'a.txt'), file('world', 'b.txt')],
      options: {},
    });
    const entries = unzipSync(await readBytes(r));
    const names = Object.keys(entries).sort();
    expect(names).toEqual(['a.txt', 'b.txt']);
    expect(new TextDecoder().decode(entries['a.txt']!)).toBe('hello');
    expect(new TextDecoder().decode(entries['b.txt']!)).toBe('world');
  });

  it('rejects an empty file list', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/at least one file/i);
  });

  it('reports stats', async () => {
    const r = await tool.run({ files: [file('hello')], options: {} });
    expect(r.stats?.files).toBe(1);
    expect(r.stats?.inputBytes).toBe(5);
  });

  it('honours a custom archive name', async () => {
    const r = await tool.run({ files: [file('x')], options: { zipName: 'out.zip' } });
    expect(r.outputs[0]!.filename).toBe('out.zip');
  });

  it('flattens nested paths when asked', async () => {
    const nested = new File(['deep'], 'b.txt');
    Object.defineProperty(nested, 'webkitRelativePath', { value: 'folder/sub/b.txt' });
    const r = await tool.run({ files: [nested], options: { flatten: true } });
    const entries = unzipSync(await readBytes(r));
    expect(Object.keys(entries)).toEqual(['b.txt']);
  });

  it('rejects absolute and traversal entry paths', async () => {
    const traversal = new File(['x'], 'evil.txt');
    Object.defineProperty(traversal, 'webkitRelativePath', { value: '../evil.txt' });
    await expect(tool.run({ files: [traversal], options: {} })).rejects.toThrow(
      /invalid archive path/i,
    );
    const absolute = new File(['x'], 'evil.txt');
    Object.defineProperty(absolute, 'webkitRelativePath', { value: '/etc/evil.txt' });
    await expect(tool.run({ files: [absolute], options: {} })).rejects.toThrow(
      /invalid archive path/i,
    );
  });

  describe('password-protected ZIP', () => {
    it('encrypts with AES and round-trips through zip-extract', async () => {
      const r = await tool.run({
        files: [file('hello', 'a.txt')],
        options: { password: 'correct horse', zipName: 'secret.zip' },
      });
      const bytes = await readBytes(r);
      expect(bytes[6]! & 1).toBe(1); // general-purpose flag: encrypted
      expect(new TextDecoder().decode(bytes.slice(0, 2))).toBe('PK');

      const out = await extractTool.run({
        files: [asFile(bytes, 'secret.zip')],
        options: { password: 'correct horse' },
      });
      expect(out.outputs.map((o) => o.filename)).toEqual(['a.txt']);
      expect(await out.outputs[0]!.blob.text()).toBe('hello');
    });

    it('fails to extract without a password', async () => {
      const r = await tool.run({ files: [file('x')], options: { password: 'pw' } });
      const bytes = await readBytes(r);
      await expect(
        extractTool.run({ files: [asFile(bytes, 'secret.zip')], options: {} }),
      ).rejects.toThrow(/password-protected/i);
    });

    it('fails to extract with the wrong password', async () => {
      const r = await tool.run({ files: [file('x')], options: { password: 'pw' } });
      const bytes = await readBytes(r);
      await expect(
        extractTool.run({ files: [asFile(bytes, 'secret.zip')], options: { password: 'nope' } }),
      ).rejects.toThrow(/password-protected/i);
    });
  });

  describe('TAR formats', () => {
    it('writes a ustar archive that zip-extract reads back', async () => {
      const r = await tool.run({
        files: [file('hello', 'a.txt'), file('world', 'dir/b.txt')],
        options: { format: 'tar' },
      });
      expect(r.outputs[0]!.filename).toBe('bundle.tar');
      const packed = await readBytes(r);
      expect(packed.length % 512).toBe(0);
      expect(new TextDecoder().decode(packed.slice(257, 263))).toBe('ustar\0');

      const out = await extractTool.run({
        files: [asFile(packed, 'archive.tar')],
        options: {},
      });
      expect(out.outputs.map((o) => o.filename).sort()).toEqual(['a.txt', 'dir__b.txt']);
      expect((await Promise.all(out.outputs.map((o) => o.blob.text()))).sort()).toEqual([
        'hello',
        'world',
      ]);
    });

    it('gzips the TAR and uses a .tar.gz filename', async () => {
      const r = await tool.run({ files: [file('hello')], options: { format: 'tar.gz' } });
      expect(r.outputs[0]!.filename).toBe('bundle.tar.gz');
      const unpacked = gunzipSync(await readBytes(r));
      expect(new TextDecoder().decode(unpacked.slice(512, 517))).toBe('hello');
    });

    it('stores epoch mtime in whole seconds with a valid checksum', async () => {
      const f = new File(['x'], 'a.txt', { lastModified: 1_700_000_000_123 });
      const r = await tool.run({ files: [f], options: { format: 'tar' } });
      const packed = await readBytes(r);
      const mtimeField = new TextDecoder().decode(packed.slice(136, 148)).replace(/[ \0]/g, '');
      expect(parseInt(mtimeField, 8)).toBe(1_700_000_000); // 123 ms truncated
      // POSIX checksum: sum the block with the checksum field read as spaces.
      const block = packed.slice(0, 512);
      const stored = parseInt(
        new TextDecoder().decode(block.slice(148, 154)).replace(/[ \0]/g, ''),
        8,
      );
      let sum = 0;
      for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : block[i]!;
      expect(stored).toBe(sum);
    });

    it('writes the size field as a full 12-byte ustar field', async () => {
      const r = await tool.run({ files: [file('hello')], options: { format: 'tar' } });
      const packed = await readBytes(r);
      const sizeField = new TextDecoder().decode(packed.slice(124, 136)).replace(/[ \0]/g, '');
      expect(parseInt(sizeField, 8)).toBe(5);
      // The 12-byte field must be terminated, not truncated into the next one.
      expect(packed[135]).toBe(0);
    });

    it('refuses a password for a TAR archive instead of ignoring it', async () => {
      await expect(
        tool.run({ files: [file('x')], options: { format: 'tar', password: 'pw' } }),
      ).rejects.toThrow(/passwords only apply to zip/i);
    });
  });
});
