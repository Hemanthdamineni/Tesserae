#!/usr/bin/env node
/**
 * Copies the ONNX Runtime WebAssembly assets used by the ML tools into the
 * static site so the ML tools never need a third-party runtime CDN.
 *
 * The wasm is committed gzip-compressed: Cloudflare Pages rejects files over
 * 25 MiB and the uncompressed build is 26.9 MB. `src/lib/ml/loader.ts`
 * decompresses it once per page and hands onnxruntime the bytes.
 *
 * Re-run this after bumping onnxruntime-web:
 *   npm run vendor:onnx
 *
 * `npm run vendor:onnx -- --check` verifies the committed copies.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'node_modules', 'onnxruntime-web', 'dist');
const target = join(root, 'public', 'vendor', 'onnxruntime');
const check = process.argv.includes('--check');

const MJS = 'ort-wasm-simd-threaded.asyncify.mjs';
const WASM = 'ort-wasm-simd-threaded.asyncify.wasm';
const GZ = `${WASM}.gz`;

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Decompressed content of a committed .gz, or `null` when missing/corrupt. */
function gzipPayloadDigest(path) {
  try {
    return digest(gunzipSync(readFileSync(path)));
  } catch {
    return null;
  }
}

for (const name of [MJS, WASM]) {
  if (!existsSync(join(source, name))) {
    console.error(`Missing ONNX Runtime source: ${join(source, name)}`);
    console.error('Run `npm install` first.');
    process.exit(1);
  }
}

const mjs = readFileSync(join(source, MJS));
const wasm = readFileSync(join(source, WASM));

let stale = 0;

if (check) {
  const localMjs = join(target, MJS);
  if (!existsSync(localMjs) || digest(readFileSync(localMjs)) !== digest(mjs)) {
    console.error(
      `public/vendor/onnxruntime/${MJS} is out of date — run \`npm run vendor:onnx\`.`,
    );
    stale += 1;
  }
  const localGz = join(target, GZ);
  if (gzipPayloadDigest(localGz) !== digest(wasm)) {
    console.error(
      `public/vendor/onnxruntime/${GZ} is out of date — run \`npm run vendor:onnx\`.`,
    );
    stale += 1;
  }
  if (existsSync(join(target, WASM))) {
    console.error(
      `public/vendor/onnxruntime/${WASM} is uncompressed and over the host's 25 MiB limit — run \`npm run vendor:onnx\`.`,
    );
    stale += 1;
  }
  if (stale) process.exit(1);
  console.log('public/vendor/onnxruntime/ matches the installed onnxruntime-web package.');
} else {
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, MJS), mjs);
  writeFileSync(join(target, GZ), gzipSync(wasm, { level: 9 }));
  rmSync(join(target, WASM), { force: true });
  for (const name of [MJS, GZ]) {
    console.log(
      `public/vendor/onnxruntime/${name} (${(statSync(join(target, name)).size / 1024 / 1024).toFixed(1)} MB)`,
    );
  }
  console.log('Done. ONNX Runtime WASM assets are served from this origin.');
}
