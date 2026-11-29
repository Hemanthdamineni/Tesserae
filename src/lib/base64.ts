/**
 * Dependency-free base64 / data-URL helpers shared across tools.
 *
 * Worker-safe and SSR-safe: `btoa`/`atob` only, which are allowed globals in
 * `run()` and exist in Node 16+ as well. Big inputs are encoded in chunks so a
 * `String.fromCharCode(...bytes)` spread never overflows the argument limit.
 */

/** 32 KiB keeps the spread well under the ~64k argument ceiling. */
const CHUNK = 0x8000;

/** Standard (RFC 4648 §4) base64 of raw bytes. */
export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
  return btoa(parts.join(''));
}

/** Lower-case hex of raw bytes — digests, checksums and cache keys. */
export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i]!.toString(16).padStart(2, '0');
  return out;
}

/** URL-safe, unpadded base64 (RFC 4648 §5) — JWT segments, query strings. */
export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decode base64 or base64url into bytes. Whitespace is ignored and padding is
 * optional; anything else malformed throws a plain `Error` so callers can wrap
 * it in their own user-facing message.
 */
export function base64ToBytes(text: string): Uint8Array {
  const clean = String(text ?? '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  // A remainder of 1 cannot be produced by any whole-byte input.
  if (clean.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean))
    throw new Error('Not valid base64.');
  const padded = clean + '==='.slice((clean.length + 3) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('Not valid base64.');
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export interface DecodedDataUrl {
  /** Lower-cased MIME type, e.g. `image/png`. */
  mime: string;
  /** The decoded payload. */
  bytes: Uint8Array;
}

/**
 * Decode a `data:` URL into its MIME type and bytes.
 *
 * Only base64 payloads are supported — that is what `canvas.toDataURL()` and
 * `FileReader.readAsDataURL()` produce, and it keeps binary data intact.
 */
export function decodeDataUrl(dataUrl: string): DecodedDataUrl {
  const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(;[^,]*)?,([\s\S]*)$/i.exec(
    String(dataUrl ?? '').trim(),
  );
  if (!match) throw new Error('Not a data URL.');
  const mime = match[1]!.toLowerCase();
  if (!/;base64/i.test(match[2] ?? '')) throw new Error('Only base64 data URLs are supported.');
  const payload = (match[3] ?? '').replace(/\s+/g, '');
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(payload);
  } catch {
    throw new Error('The data URL payload is not valid base64.');
  }
  return { mime, bytes };
}

/** Encode bytes as a base64 `data:` URL. */
export function bytesToDataUrl(mime: string, bytes: Uint8Array): string {
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}
