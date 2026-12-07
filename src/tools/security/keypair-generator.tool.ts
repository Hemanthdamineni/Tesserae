import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './keypair-generator.meta';
import { generateKeyPair } from './keypair-generator.core';

const FORMATS = ['pem', 'jwk', 'public-pem'] as const;

async function run(input: TextRunInput): Promise<TextRunResult> {
  const o = resolveOptions(meta, input.options);
  const format = String(o.format);
  if (!(FORMATS as readonly string[]).includes(format)) {
    throw new ToolError(`Unknown format "${format}".`, `Use one of: ${FORMATS.join(', ')}.`);
  }
  const pair = await generateKeyPair(String(o.algorithm));

  let output: string;
  let render: TextRunResult['render'] = 'text';
  let filename = 'keypair.txt';
  if (format === 'jwk') {
    output = JSON.stringify({ publicKey: pair.publicJwk, privateKey: pair.privateJwk }, null, 2);
    render = 'code';
    filename = 'keypair.jwk.json';
  } else if (format === 'public-pem') {
    output = pair.publicPem;
    filename = 'public.key.pem';
  } else {
    output = `${pair.publicPem}\n${pair.privatePem}`;
    filename = 'keypair.pem';
  }

  const notes = [
    'The private key never leaves this page. Copy it somewhere safe now — it cannot be shown again once you reload.',
  ];
  if (format === 'pem') {
    notes.push('The first block is the public key (SPKI); the second is the private key (PKCS#8).');
  }
  return {
    output,
    render,
    language: format === 'jwk' ? 'json' : undefined,
    filename,
    notes,
    stats: { algorithm: pair.algorithm, format },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
