import type { ToolMeta } from '@/lib/types';
import { KEY_ALGORITHMS } from './keypair-generator.core';

export const meta: ToolMeta = {
  id: 'keypair-generator',
  name: 'Key Pair Generator',
  category: 'security',
  summary: 'Generate an ECDSA, RSA or Ed25519 key pair in the browser and export it as PEM or JWK.',
  description:
    'Create an asymmetric key pair with the WebCrypto API and copy the public and private halves as PEM (SPKI and PKCS#8) or as JWK JSON. The keys are generated on your device and are never uploaded.',
  keywords: [
    'key pair generator',
    'public private key',
    'ecdsa key',
    'rsa key generator',
    'ed25519 key',
    'pem generator',
    'jwk generator',
    'spki pkcs8',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'algorithm',
      label: 'Algorithm',
      type: 'select',
      default: 'ECDSA-P256',
      choices: KEY_ALGORITHMS.map((a) => ({ value: a.value, label: a.label })),
      help: 'Ed25519 needs a recent browser; others fall back gracefully.',
    },
    {
      key: 'format',
      label: 'Output format',
      type: 'select',
      default: 'pem',
      choices: [
        { value: 'pem', label: 'PEM (public + private)' },
        { value: 'jwk', label: 'JWK (public + private JSON)' },
        { value: 'public-pem', label: 'Public key only (PEM)' },
      ],
    },
  ],
  examples: [
    { title: 'ECDSA P-256 PEM', options: { algorithm: 'ECDSA-P256', format: 'pem' } },
    { title: 'Ed25519 JWK', options: { algorithm: 'Ed25519', format: 'jwk' } },
    { title: 'RSA-PSS public key', options: { algorithm: 'RSA-PSS-2048', format: 'public-pem' } },
    { title: 'ECDSA P-384 PEM', options: { algorithm: 'ECDSA-P384', format: 'pem' } },
  ],
  related: ['password', 'hash', 'file-encrypt'],
  status: 'stable',
  updated: '2026-12-08',
};
