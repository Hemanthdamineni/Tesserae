# Third-Party Dependencies

Every bundled dependency is recorded here with its licence, per the project
rule: **no AGPL, GPL, or non-commercial-licensed code or model weights may be
shipped.** All licences below permit commercial use and redistribution.

Two kinds of third-party artefacts exist in this project:

1. **Code dependencies** — npm packages (table below).
2. **Model weights** — separately-licensed ML artefacts, gated at runtime by
   `src/lib/ml/licenses.ts` (deny-by-default allow-list; see
   [Model weights](#model-weights)).

## Code dependencies

| Package                                         | Version  | Licence                         | Used by                                                                | Notes                                                                                                                                          |
| ----------------------------------------------- | -------- | ------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `@breezystack/lamejs`                           | ^1.2.7   | LGPL-3.0                        | audio encode (MP3)                                                     | Dynamically linked (npm dep, not vendored into product source).                                                                                |
| `@huggingface/transformers`                     | ^4.3.1   | Apache-2.0                      | ML runtime (Whisper, MODNet, MiniLM)                                   |                                                                                                                                                |
| `@jitsi/rnnoise-wasm`                           | 0.2.1    | See note                        | audio noise suppression (RNNoise WASM)                                 | Package does not declare a licence field; upstream repo is Jitsi's WASM build of RNNoise (BSD-style). Verify before any redistribution change. |
| `@mediapipe/tasks-vision`                       | ^1.2.3   | Apache-2.0                      | face detection (face-blur)                                             | WASM runtime and face-detector model vendored under `public/vendor/mediapipe/`.                                                                |
| `@jspawn/qpdf-wasm`                             | ^0.0.2   | Apache-2.0                      | PDF qpdf operations                                                    |                                                                                                                                                |
| `@tesseract.js-data/chi_sim` … `spa` (10 packs) | ^1.0.0   | Apache-2.0                      | OCR traineddata (chi_sim, deu, eng, fra, hin, ita, nld, por, rus, spa) |                                                                                                                                                |
| `@zip.js/zip.js`                                | ^2.25.0  | BSD-3-Clause                    | AES-256 ZIP read/write (zip-create, zip-extract)                       |                                                                                                                                                |
| `diff`                                          | ^5.2.2   | BSD-3-Clause                    | file-compare                                                           |                                                                                                                                                |
| `fflate`                                        | ^0.8.2   | MIT                             | ZIP/TAR/GZ, OOXML assembly                                             |                                                                                                                                                |
| `gifenc`                                        | ^1.0.3   | MIT                             | GIF encoding                                                           |                                                                                                                                                |
| `hyparquet`                                     | ^1.33.2  | MIT                             | Parquet reading (data-studio)                                          |                                                                                                                                                |
| `jsqr`                                          | ^1.4.0   | Apache-2.0                      | QR decode                                                              |                                                                                                                                                |
| `kokoro-js`                                     | ^1.2.1   | Apache-2.0                      | neural TTS inference (text-to-speech)                                  | Weights are the separate `onnx-community/Kokoro-82M-v1.0-ONNX` entry below.                                                                    |
| `libarchive.js`                                 | ^2.0.2   | MIT wrapper + BSD-2-Clause WASM | RAR/7z/TAR.BZ2/TAR.XZ extraction (zip-extract)                         | Worker and wasm vendored at `public/vendor/libarchive/` by `scripts/vendor-libarchive.mjs`; wrapper LICENSE shipped beside them.               |
| `libheif-js`                                    | ^1.23.5  | LGPL-3.0                        | HEIC decode                                                            | Dynamically linked (npm dep).                                                                                                                  |
| `marked`                                        | ^14.1.4  | MIT                             | Markdown→HTML (office-to-pdf)                                          |                                                                                                                                                |
| `mediabunny`                                    | ^1.65.0  | MPL-2.0                         | video/audio container+codec pipeline                                   |                                                                                                                                                |
| `onnxruntime-web`                               | ^1.23.0  | MIT                             | ONNX inference backend                                                 | Transitive of `@huggingface/transformers`; credited by the translator.                                                                         |
| `pdf-lib`                                       | ^1.17.1  | MIT                             | PDF create/edit                                                        |                                                                                                                                                |
| `pdfjs-dist`                                    | ^4.10.38 | Apache-2.0                      | PDF render/parse                                                       |                                                                                                                                                |
| `qrcode-generator`                              | ^2.0.4   | MIT                             | QR encode                                                              |                                                                                                                                                |
| `shiki`                                         | ^4.5.0   | MIT                             | syntax highlighting                                                    |                                                                                                                                                |
| `sql.js`                                        | ^1.15.1  | MIT                             | SQLite WASM (data-studio)                                              |                                                                                                                                                |
| `tesseract.js`                                  | ^7.0.0   | Apache-2.0                      | OCR engine                                                             |                                                                                                                                                |
| `xlsx` (vendored tarball)                       | 0.20.3   | Apache-2.0                      | spreadsheets, office conversion                                        | Vendored at `vendor/tarballs/xlsx-0.20.3.tgz` by upstream choice.                                                                              |
| `turndown`                                      | ^7.2.5   | MIT                             | HTML→Markdown (docx-to-markdown)                                       |                                                                                                                                                |

Build-time and dev-only tooling (Astro, Tailwind, ESLint, Prettier, Vitest,
Playwright, TypeScript, terser, csso, html-minifier-terser, sucrase, yaml,
jsdom, axe-core, @types/*) is not part of the shipped product and is not
detailed above; each is permissively licensed (MIT/Apache-2.0/ISC/BSD).

## Model weights

Model weights are **not** covered by npm licences. The loader denies every
model id unless it is on this reviewed allow-list (verified against the live
Hugging Face model card; re-verify before adding an entry):

| Hugging Face id                       | Licence    | Powers                                  | Verified   |
| ------------------------------------- | ---------- | --------------------------------------- | ---------- |
| `Xenova/whisper-tiny.en`              | Apache-2.0 | speech-to-text (English)                | 2026-10-17 |
| `Xenova/whisper-base`                 | Apache-2.0 | speech-to-text (multilingual)           | 2026-10-17 |
| `Xenova/modnet`                       | Apache-2.0 | background remover (portrait matting)   | 2026-10-17 |
| `Xenova/all-MiniLM-L6-v2`             | Apache-2.0 | embeddings (semantic search/clustering) | 2026-10-17 |
| `Xenova/opus-mt-en-de`                | CC-BY-4.0  | translation (en→de)                     | 2026-11-27 |
| `Xenova/opus-mt-*` (11 other pairs)   | Apache-2.0 | translation between en/es/fr/de         | 2026-11-27 |
| `onnx-community/Kokoro-82M-v1.0-ONNX` | Apache-2.0 | text-to-speech (neural voice)           | 2026-11-28 |

Known counter-example kept **rejected** by the gate: `briaai/RMBG-1.4`
(licence `other`, non-commercial).

## Adding a dependency

1. Check the licence permits commercial use and redistribution (SPDX on the
   package or model card). AGPL/GPL/non-commercial ⇒ do not add.
2. Add a row to the table above (and to the model allow-list in
   `src/lib/ml/licenses.ts` for weights, with a verified date).
3. Re-verify model cards before each release that bumps weights.
