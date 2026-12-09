/**
 * Asymmetric key generation and export on top of the WebCrypto API.
 *
 * Pure WebCrypto: no DOM, no network. `subtle` is passed in (or taken from the
 * global) so the tests can run it under Node and stub the Ed25519 case, which
 * older engines do not implement.
 */
import { ToolError } from '@/lib/types';
import { bytesToBase64 } from '@/lib/base64';

export const ED25519_ERROR =
  'This browser cannot generate Ed25519 keys. Choose ECDSA P-256, ECDSA P-384 or RSA instead.';

/** WebCrypto requires an ArrayBufferView exponent; a Uint8Array is cloned per call. */
const PUBLIC_EXPONENT = new Uint8Array([1, 0, 1]);

export interface KeyAlgorithmSpec {
  value: string;
  label: string;
  /** WebCrypto `generateKey` parameters. */
  params: RsaHashedKeyGenParams | EcKeyGenParams | { name: string };
  /** Key usages the pair is generated for. */
  usages: KeyUsage[];
}

export const KEY_ALGORITHMS: KeyAlgorithmSpec[] = [
  {
    value: 'ECDSA-P256',
    label: 'ECDSA P-256 (recommended)',
    params: { name: 'ECDSA', namedCurve: 'P-256' },
    usages: ['sign', 'verify'],
  },
  {
    value: 'ECDSA-P384',
    label: 'ECDSA P-384',
    params: { name: 'ECDSA', namedCurve: 'P-384' },
    usages: ['sign', 'verify'],
  },
  {
    value: 'RSA-PSS-2048',
    label: 'RSA-PSS 2048',
    params: {
      name: 'RSA-PSS',
      modulusLength: 2048,
      publicExponent: PUBLIC_EXPONENT,
      hash: 'SHA-256',
    },
    usages: ['sign', 'verify'],
  },
  {
    value: 'RSA-OAEP-2048',
    label: 'RSA-OAEP 2048',
    params: {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: PUBLIC_EXPONENT,
      hash: 'SHA-256',
    },
    usages: ['encrypt', 'decrypt'],
  },
  {
    value: 'Ed25519',
    label: 'Ed25519',
    params: { name: 'Ed25519' },
    usages: ['sign', 'verify'],
  },
];

/** The spec for an algorithm value, or `undefined` when it is not offered. */
export function findAlgorithm(value: string): KeyAlgorithmSpec | undefined {
  return KEY_ALGORITHMS.find((a) => a.value === value);
}

function subtleOf(subtle?: SubtleCrypto): SubtleCrypto {
  const api = subtle ?? (globalThis.crypto as Crypto | undefined)?.subtle;
  if (!api) throw new ToolError('This browser has no WebCrypto support.', 'Use a current browser.');
  return api;
}

export interface GeneratedKeyPair {
  algorithm: string;
  publicPem: string;
  privatePem: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}

function pem(label: string, bytes: Uint8Array): string {
  const body = bytesToBase64(bytes).replace(/(.{64})/g, '$1\n');
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----\n`;
}

/**
 * Generate a pair and export both halves. SPKI for the public key and PKCS#8
 * for the private one are the encodings `openssl` and JWKS tooling expect.
 */
export async function generateKeyPair(
  algorithm: string,
  subtle?: SubtleCrypto,
): Promise<GeneratedKeyPair> {
  const spec = findAlgorithm(algorithm);
  if (!spec) {
    throw new ToolError(
      `Unknown algorithm "${algorithm}".`,
      `Use one of: ${KEY_ALGORITHMS.map((a) => a.value).join(', ')}.`,
    );
  }
  const api = subtleOf(subtle);
  let pair: CryptoKeyPair;
  try {
    pair = (await api.generateKey(spec.params as never, true, spec.usages)) as CryptoKeyPair;
  } catch {
    throw new ToolError(
      `This browser cannot generate ${spec.value} keys.`,
      spec.value === 'Ed25519' ? ED25519_ERROR : 'Choose another algorithm.',
    );
  }
  const [spki, pkcs8, publicJwk, privateJwk] = await Promise.all([
    api.exportKey('spki', pair.publicKey),
    api.exportKey('pkcs8', pair.privateKey),
    api.exportKey('jwk', pair.publicKey),
    api.exportKey('jwk', pair.privateKey),
  ]);
  return {
    algorithm: spec.value,
    publicPem: pem('PUBLIC KEY', new Uint8Array(spki as ArrayBuffer)),
    privatePem: pem('PRIVATE KEY', new Uint8Array(pkcs8 as ArrayBuffer)),
    publicJwk: publicJwk as JsonWebKey,
    privateJwk: privateJwk as JsonWebKey,
  };
}
