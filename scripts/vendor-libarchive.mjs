#!/usr/bin/env node
/**
 * Copies the libarchive.js worker and WebAssembly binary out of `node_modules`
 * into `public/vendor/libarchive/`, so the archive extractor can fetch them
 * from this origin at runtime instead of a CDN.
 *
 * The worker resolves the wasm with `new URL('libarchive.wasm', import.meta.url)`,
 * so both files must sit side by side under a stable (unhashed) path; the tool
 * passes that path to `Archive.init({ workerUrl })`.
 *
 * The files are committed to the repository: the site must build and run
 * without a network connection, and they have to be served from our own origin
 * for the "no third-party requests" guarantee to hold.
 *
 * Re-run this after bumping the `libarchive.js` dependency:
 *   node scripts/vendor-libarchive.mjs
 *
 * `node scripts/vendor-libarchive.mjs --check` verifies that the committed
 * copies still match the installed package without writing anything.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'node_modules', 'libarchive.js', 'dist');
const target = join(root, 'public', 'vendor', 'libarchive');
const check = process.argv.includes('--check');

const FILES = ['worker-bundle.js', 'libarchive.wasm'];
/** The wrapper's MIT text; libarchive's own BSD-2-Clause lives in THIRD_PARTY.md. */
const LICENSE = join(root, 'node_modules', 'libarchive.js', 'LICENSE');

if (!existsSync(join(source, 'libarchive.wasm'))) {
  console.error('libarchive.js is not installed — run `npm install` first.');
  process.exit(1);
}

function digest(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

mkdirSync(target, { recursive: true });

let stale = 0;
for (const name of FILES) {
  const from = join(source, name);
  const to = join(target, name);
  if (!existsSync(from)) {
    console.error(`libarchive.js does not ship ${name} — skipping.`);
    continue;
  }
  if (check) {
    if (!existsSync(to) || digest(from) !== digest(to)) {
      console.error(
        `public/vendor/libarchive/${name} is out of date — run \`node scripts/vendor-libarchive.mjs\`.`,
      );
      stale += 1;
    }
    continue;
  }
  copyFileSync(from, to);
  const kb = (statSync(to).size / 1024).toFixed(0);
  console.log(`public/vendor/libarchive/${name} (${kb} kB)`);
}

if (check) {
  if (!existsSync(join(target, 'LICENSE')) || digest(LICENSE) !== digest(join(target, 'LICENSE'))) {
    console.error(
      'public/vendor/libarchive/LICENSE is out of date — run `node scripts/vendor-libarchive.mjs`.',
    );
    stale += 1;
  }
  if (stale) process.exit(1);
  console.log('public/vendor/libarchive/ matches the installed libarchive.js.');
} else {
  copyFileSync(LICENSE, join(target, 'LICENSE'));
  console.log('Done. The archive decoder is now served from this origin.');
}
