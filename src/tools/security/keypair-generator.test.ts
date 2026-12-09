// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './keypair-generator.tool';
import { ED25519_ERROR, generateKeyPair, KEY_ALGORITHMS } from './keypair-generator.core';

const run = async (options: Record<string, string> = {}) =>
  (await tool.run({ text: '', options })) as {
    output: string;
    render?: string;
    notes?: string[];
    stats: Record<string, string>;
  };

describe('keypair-generator core', () => {
  it('exports an ECDSA P-256 pair as PEM, SPKI first', async () => {
    const pair = await generateKeyPair('ECDSA-P256');
    expect(pair.publicPem.startsWith('-----BEGIN PUBLIC KEY-----\n')).toBe(true);
    expect(pair.publicPem.trimEnd().endsWith('-----END PUBLIC KEY-----')).toBe(true);
    expect(pair.privatePem.startsWith('-----BEGIN PRIVATE KEY-----\n')).toBe(true);
    // 91-byte SubjectPublicKeyInfo → 124 base64 chars, wrapped every 64.
    expect(pair.publicPem.split('\n').slice(1, -2).join('')).toHaveLength(124);
    expect(pair.privateJwk.kty).toBe('EC');
    expect(pair.publicJwk.d).toBeUndefined();
  });

  it('exports JWKs with the matching algorithm shape', async () => {
    const ec = await generateKeyPair('ECDSA-P384');
    expect(ec.publicJwk.crv).toBe('P-384');
    const rsa = await generateKeyPair('RSA-OAEP-2048');
    expect(rsa.publicJwk.kty).toBe('RSA');
    expect(rsa.privateJwk.d).toBeTruthy();
  });

  it('rejects an unknown algorithm', async () => {
    await expect(generateKeyPair('DSA-1024')).rejects.toBeInstanceOf(ToolError);
  });

  it('turns an unsupported algorithm into a ToolError with a hint', async () => {
    const unsupported = {
      generateKey: () => Promise.reject(new Error('Unsupported algorithm')),
    } as unknown as SubtleCrypto;
    await expect(generateKeyPair('Ed25519', unsupported)).rejects.toMatchObject({
      message: 'This browser cannot generate Ed25519 keys.',
      hint: ED25519_ERROR,
    });
  });

  it('offers every declared algorithm', () => {
    expect(KEY_ALGORITHMS.map((a) => a.value)).toEqual([
      'ECDSA-P256',
      'ECDSA-P384',
      'RSA-PSS-2048',
      'RSA-OAEP-2048',
      'Ed25519',
    ]);
  });
});

describe('keypair-generator run', () => {
  it('writes both PEM blocks and explains the order', async () => {
    const { output, notes, stats } = await run({ format: 'pem' });
    expect(output.indexOf('BEGIN PUBLIC KEY')).toBeLessThan(output.indexOf('BEGIN PRIVATE KEY'));
    expect(notes?.[1]).toContain('SPKI');
    expect(stats).toEqual({ algorithm: 'ECDSA-P256', format: 'pem' });
  });

  it('writes JWK JSON when asked', async () => {
    const { output, render } = await run({ algorithm: 'ECDSA-P384', format: 'jwk' });
    expect(render).toBe('code');
    const jwk = JSON.parse(output) as { publicKey: JsonWebKey; privateKey: JsonWebKey };
    expect(jwk.publicKey.crv).toBe('P-384');
    expect(jwk.privateKey.d).toBeTruthy();
  });

  it('writes only the public key for public-pem', async () => {
    const { output } = await run({ format: 'public-pem' });
    expect(output).not.toContain('PRIVATE');
  });

  it('rejects an unknown format', async () => {
    await expect(run({ format: 'der' })).rejects.toBeInstanceOf(ToolError);
  });
});
