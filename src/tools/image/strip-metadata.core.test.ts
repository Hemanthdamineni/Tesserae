import { describe, it, expect } from 'vitest';
import { stripImage } from './strip-metadata.core';

/** Minimal RIFF/WEBP container: header, chunks and optional trailing bytes. */
function buildWebp(chunks: [string, Uint8Array][], trailing: Uint8Array): Uint8Array {
  const body: Uint8Array[] = [];
  let total = 4; // "WEBP"
  for (const [fourcc, data] of chunks) {
    const header = new Uint8Array(8);
    for (let i = 0; i < 4; i++) header[i] = fourcc.charCodeAt(i);
    new DataView(header.buffer).setUint32(4, data.length, true);
    body.push(header, data);
    if (data.length & 1) body.push(new Uint8Array(1));
    total += 8 + data.length + (data.length & 1);
  }

  const out = new Uint8Array(8 + total + trailing.length);
  const view = new DataView(out.buffer);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  view.setUint32(4, total, true);
  out.set([0x57, 0x45, 0x42, 0x50], 8); // "WEBP"
  let o = 12;
  for (const part of body) {
    out.set(part, o);
    o += part.length;
  }
  out.set(trailing, o);
  return out;
}

describe('stripImage (WebP)', () => {
  it('keeps bytes after the RIFF end so output stays byte-for-byte apart from metadata', () => {
    const trailing = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    const src = buildWebp(
      [
        ['VP8L', new Uint8Array([1, 2, 3, 4])],
        ['EXIF', new Uint8Array([9, 9])],
      ],
      trailing,
    );

    const { bytes } = stripImage(src, 'webp');
    expect(bytes.subarray(-4)).toEqual(trailing);
    expect(new TextDecoder().decode(bytes)).not.toContain('EXIF');
    expect(new DataView(bytes.buffer).getUint32(4, true)).toBe(bytes.length - 8 - trailing.length);
  });
});
