import { describe, expect, it } from 'vitest';
import {
  base64ToBytes,
  bytesToBase64,
  bytesToBase64Url,
  bytesToDataUrl,
  decodeDataUrl,
} from './base64';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('bytesToBase64', () => {
  it('pads like the standard alphabet', () => {
    expect(bytesToBase64(bytes())).toBe('');
    expect(bytesToBase64(bytes(104))).toBe('aA==');
    expect(bytesToBase64(bytes(104, 105))).toBe('aGk=');
    expect(bytesToBase64(bytes(104, 105, 106))).toBe('aGlq');
  });

  it('survives inputs larger than one chunk', () => {
    const big = new Uint8Array(70_000);
    for (let i = 0; i < big.length; i++) big[i] = i % 256;
    expect(base64ToBytes(bytesToBase64(big))).toEqual(big);
  });

  it('writes the URL-safe alphabet without padding', () => {
    expect(bytesToBase64Url(bytes(0xfb, 0xff))).toBe('-_8');
    expect(bytesToBase64Url(bytes(104, 105))).toBe('aGk');
  });
});

describe('base64ToBytes', () => {
  it('round-trips every byte value', () => {
    const all = new Uint8Array(256);
    for (let i = 0; i < 256; i++) all[i] = i;
    expect(base64ToBytes(bytesToBase64(all))).toEqual(all);
  });

  it('accepts whitespace, the URL-safe alphabet and missing padding', () => {
    expect(base64ToBytes('aGk=')).toEqual(bytes(104, 105));
    expect(base64ToBytes(' aG\nk ')).toEqual(bytes(104, 105));
    expect(base64ToBytes('aGk')).toEqual(bytes(104, 105));
    expect(base64ToBytes('-_8')).toEqual(bytes(0xfb, 0xff));
  });

  it('rejects malformed input', () => {
    expect(() => base64ToBytes('a')).toThrow(/Not valid base64/);
    expect(() => base64ToBytes('!!!!')).toThrow(/Not valid base64/);
    expect(() => base64ToBytes('aGk=aGk=')).toThrow(/Not valid base64/);
  });
});

describe('data URLs', () => {
  it('encodes and decodes a payload', () => {
    const payload = bytes(0x89, 0x50, 0x4e, 0x47);
    const url = bytesToDataUrl('image/png', payload);
    expect(url).toBe('data:image/png;base64,iVBORw==');
    expect(decodeDataUrl(url)).toEqual({ mime: 'image/png', bytes: payload });
  });

  it('lower-cases the MIME type', () => {
    expect(decodeDataUrl('data:IMAGE/PNG;base64,aGk=').mime).toBe('image/png');
  });

  it('rejects non-data URLs and non-base64 payloads', () => {
    expect(() => decodeDataUrl('https://example.com/a.png')).toThrow(/Not a data URL/);
    expect(() => decodeDataUrl('data:image/png,raw')).toThrow(/base64/);
    expect(() => decodeDataUrl('data:image/png;base64,!!!')).toThrow(/base64/);
  });
});
