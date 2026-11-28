import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './crc32.meta';

/** Build a 256-entry lookup table for a reversed CRC polynomial. */
function makeTable(poly: number): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (poly ^ (c >>> 1)) >>> 0 : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

const CRC32_TABLE = makeTable(0xedb88320);
const CRC32C_TABLE = makeTable(0x82f63b78);

/**
 * Reflected CRC over `bytes` with an explicit init and final XOR.
 * `init`/`xorOut` are 0xffffffff/0xffffffff for zip/gzip/PNG; Ogg uses 0/0.
 */
function crc(
  bytes: Uint8Array,
  table: Uint32Array,
  init = 0xffffffff,
  xorOut = 0xffffffff,
): number {
  let c = init;
  for (let i = 0; i < bytes.length; i++) {
    c = (table[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)) >>> 0;
  }
  return (c ^ xorOut) >>> 0;
}

/**
 * CRC-32 (IEEE 802.3, reflected, polynomial 0xEDB88320).
 * The Ogg container calls this with `init`/`xorOut` of 0.
 */
export function crc32(bytes: Uint8Array, init?: number, xorOut?: number): number {
  return crc(bytes, CRC32_TABLE, init, xorOut);
}

function adler32(bytes: Uint8Array): number {
  const MOD = 65521;
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]!) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  if (!input.text) return { output: '' };

  const variant = String(o.variant);
  const bytes = new TextEncoder().encode(input.text);

  let value: number;
  let label: string;
  if (variant === 'crc32') {
    value = crc32(bytes);
    label = 'CRC-32';
  } else if (variant === 'crc32c') {
    value = crc(bytes, CRC32C_TABLE);
    label = 'CRC-32C';
  } else if (variant === 'adler32') {
    value = adler32(bytes);
    label = 'Adler-32';
  } else {
    throw new ToolError(`Unknown variant "${variant}".`, 'Use crc32, crc32c or adler32.');
  }

  const unsigned = value >>> 0;
  const hex = unsigned.toString(16).padStart(8, '0');

  let out: string;
  if (String(o.output) === 'decimal') {
    out = String(unsigned);
  } else {
    out = o.uppercase ? hex.toUpperCase() : hex;
  }

  return {
    output: out,
    render: 'code',
    stats: {
      variant: label,
      bytes: bytes.length,
      decimal: unsigned,
      hex: `0x${hex}`,
    },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
