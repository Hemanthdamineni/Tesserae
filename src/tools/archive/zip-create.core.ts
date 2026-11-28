/** ustar writing shared by the ZIP/TAR creator. */

const BLOCK = 512;

export interface TarEntry {
  name: string;
  data: Uint8Array;
  /** Modification time in seconds since the epoch. */
  mtime: number;
}

function octal(value: number, field: number): string {
  const s = value.toString(8).padStart(field - 1, '0') + '\0';
  return s.slice(0, field);
}

/**
 * Encode a ustar numeric field. `size` and `mtime` are 12 bytes wide (11 octal
 * digits + NUL); values too large for octal fall back to the base-256 encoding
 * POSIX defines (leading 0x80 byte, remaining bytes big-endian).
 */
function numericField(value: number, field: number): Uint8Array {
  const max = Math.pow(8, field - 1) - 1;
  if (value <= max) return new TextEncoder().encode(octal(value, field));
  const out = new Uint8Array(field);
  out[0] = 0x80;
  let v = Math.max(0, Math.floor(value));
  for (let i = field - 1; i >= 1; i--) {
    out[i] = v % 256;
    v = Math.floor(v / 256);
  }
  if (v > 0) out.fill(0xff); // saturate values too large for the field
  return out;
}

function header(name: string, size: number, mtime: number): Uint8Array {
  const block = new Uint8Array(BLOCK);
  const enc = new TextEncoder();
  const nameBytes = enc.encode(name.slice(0, 99));
  block.set(nameBytes, 0);
  const fields: [number, string, number][] = [
    [100, '0000644\0', 8],
    [108, '0000000\0', 8],
    [116, '0000000\0', 8],
    [148, '        ', 8], // 8 spaces, per spec, replaced with the checksum below
  ];
  for (const [off, val, len] of fields) block.set(enc.encode(val.slice(0, len)), off);
  block.set(numericField(size, 12), 124);
  block.set(numericField(mtime, 12), 136);
  block[156] = 0x30; // typeflag '0' (regular file)
  block.set(enc.encode('ustar\0'), 257);
  block.set(enc.encode('00'), 263);
  // checksum
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += block[i]!;
  const chk = sum.toString(8).padStart(6, '0') + '\0 ';
  block.set(enc.encode(chk), 148);
  return block;
}

/** Assemble a POSIX ustar stream: header + data + padding per entry, then two zero blocks. */
export function buildTar(entries: TarEntry[]): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const entry of entries) {
    parts.push(header(entry.name, entry.data.length, entry.mtime));
    parts.push(entry.data);
    const pad = BLOCK - (entry.data.length % BLOCK);
    if (pad !== BLOCK) parts.push(new Uint8Array(pad));
  }
  parts.push(new Uint8Array(BLOCK * 2));
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
