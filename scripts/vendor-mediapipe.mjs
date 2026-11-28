#!/usr/bin/env node
/**
 * Vendors the MediaPipe Tasks Vision runtime and the BlazeFace face-detection
 * model into `public/vendor/mediapipe/`, so the Face Blur tool loads every byte
 * from this origin instead of a CDN.
 *
 *   wasm/   copied from `node_modules/@mediapipe/tasks-vision/wasm`
 *           (Apache-2.0). Only the "internal" build is shipped:
 *           `FilesetResolver.forVisionTasks()` loads exactly
 *           vision_wasm_internal.js + vision_wasm_internal.wasm.
 *   *.tflite  the official MediaPipe face detector (Apache-2.0), downloaded
 *           once and committed:
 *           https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite
 *
 * Re-run this after bumping `@mediapipe/tasks-vision`:
 *   node scripts/vendor-mediapipe.mjs
 */
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = join(root, 'public', 'vendor', 'mediapipe');
const source = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');

/** Model URL — the official float16 BlazeFace short-range detector (v1). */
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const MODEL_FILE = 'blaze_face_short_range.tflite';

const WASM_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

if (process.argv.includes('--check')) {
  const missing = [...WASM_FILES.map((f) => join('wasm', f)), MODEL_FILE].filter(
    (file) => !existsSync(join(target, file)),
  );
  if (missing.length) {
    console.error(
      `Missing vendored MediaPipe files: ${missing.join(', ')}. Run: node scripts/vendor-mediapipe.mjs`,
    );
    process.exit(1);
  }
  process.exit(0);
}

mkdirSync(join(target, 'wasm'), { recursive: true });
for (const file of WASM_FILES) {
  copyFileSync(join(source, file), join(target, 'wasm', file));
}

const model = join(target, MODEL_FILE);
if (!existsSync(model)) {
  const response = await fetch(MODEL_URL);
  if (!response.ok) {
    throw new Error(`Downloading ${MODEL_URL} failed: ${response.status} ${response.statusText}`);
  }
  writeFileSync(model, Buffer.from(await response.arrayBuffer()));
}

for (const file of [...WASM_FILES.map((f) => join('wasm', f)), MODEL_FILE]) {
  console.log(`${(statSync(join(target, file)).size / 1024 / 1024).toFixed(2)} MB  ${file}`);
}
