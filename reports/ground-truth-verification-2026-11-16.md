# Ground-Truth Verification of TODOS.md (Primary Tools Track)

Date: 2026-11-16. Method: every `[x]` item checked against the working tree, the built
output, and executed commands — never against `reports/round-*.md`, whose claims were
treated as unverified until reproduced. `TODOS.md` was NOT modified; no tool was deleted
or rewritten.

## 0. Executed baselines (this session)

| Command | Result |
|---|---|
| `npx vitest run` | EXIT=0, 591 files, 7,402 tests, 172.82 s |
| `npm run lint` (ESLint) | EXIT=0, clean |
| `npx astro check` | **EXIT=1, 5 errors** (all in `src/lib/round8-verification.test.ts`: L28 ts(18048); L62/63/65 ts(2345); L84 ts(2353)) |
| `npm run build` | OK, 739 pages, 24.18 s; dist has 739 HTML |
| sitemap | 682 `<loc>` vs 739 built pages |
| page uniqueness (all 739 dist pages) | titles 735 unique, descriptions 691, H1 676; 0 missing |
| landing-page diff (TODOS list vs `src/pages/`) | 150 unique slugs listed, **148 exist**; missing `subtitle-generator`, `image-splitter` |

Duplicate H1 that is NOT an alias stub: `dist/upi-qr-code/` and `dist/qr-code-generator/`
both render H1 "QR Code Generator".

`THIRD_PARTY.md` does not exist anywhere in the repo (confirmed by `find`). The header rule
"Record each new dependency + licence in a `THIRD_PARTY.md` table" is therefore violated for
every round that added a dependency.

Global rules that fail everywhere: "landing page opens the shared workspace preset" is false
— all 150 landing pages render `PrimaryShell` via the five `*LandingPage.astro` wrappers;
`primary-shell.client.ts:38` stores `mode` and never dispatches it; `setProcessor()` is
called only from `src/pages/primary-demo.astro:49` and its own test. `mode` is a cosmetic
badge (`PrimaryShell.astro:108-113`). Real work happens only on `/tools/[tool]` pages
(`ToolPage.astro:72-78` → FileWorkbench/PanelWorkbench, which call `runToolById`).

## 1. Per-item verdicts (43 items)

Legend: **VERIFIED** = criterion met with code evidence · **PARTIAL** = real code, criteria
unmet · **NOT VERIFIED** = central claim absent or false.

### Round 1 — Foundation
| Item | Verdict | Evidence |
|---|---|---|
| primary-shell | PARTIAL | Shell, queue, cancel/retry, progress, tests exist; acceptance "demo page processes 50 files and zips the results" unmet — `src/pages/primary-demo.astro` has an echo dummy processor and zero zip code (`grep zip` → no match) |
| cross-origin-isolation | NOT VERIFIED | COOP/COEP in `public/_headers` + `netlify.toml`, but `vercel.json` has neither → not uniform; no `coi-serviceworker` fallback; **zero** tests assert `crossOriginIsolated` (only `capabilities.ts`, `Layout.astro`, qpdf files mention it) |
| featured-home | VERIFIED | `registry.ts:116-118` `PRIMARY_TOOLS`/`getFeaturedTools`; `index.astro:13` `getFeaturedTools(8)`; `/featured` route exists |
| tool-request-link | VERIFIED | `SearchDialog.astro:130-145` prefilled issue + mailto with search text; `ToolPage.astro:205-215` per-tool links |

### Round 2 — PDF & image core
| Item | Verdict | Evidence |
|---|---|---|
| pdf-studio | PARTIAL | 536-line core: merge/split-by-range/every-N/plan/crop/resize/n-up/booklet/halve/extract-images all real (`pdf-studio.core.ts:107-492`); **bookmarks = 0 hits** (no add/edit, no split-by-bookmarks); 300-page merge <30 s untested (no large fixture) |
| pdf-image-convert | PARTIAL | JPG/PNG/WebP real; HEIC/TIFF/SVG appear only in marketing copy (`pdf-image-convert.meta.ts:10,12`, `content.ts:16`) — no HEIC/TIFF decode path in `tool.ts` (SVG only via OffscreenCanvas rasterize) |
| pdf-compress | VERIFIED | real tier table `light/balanced/strong` + `target-balanced` + `parseTargetSizeBytes` (`pdf-compress.core.ts:61-68,82`) |
| pdf-protect-repair | VERIFIED | qpdf WASM path (`pdf-protect.qpdf.ts`, 8 qpdf refs), permissions, watermark tiled/angle (`pdf-watermark.meta.ts:16`), separate `pdf-repair.qpdf.ts`, `pdf-page-numbers.tool.ts` |
| pdf-editor | PARTIAL | whiteout/sign/flatten/fill present (`pdf-editor.core.ts:26,88,118,201`); "make fillable" AcroForm creation not evidenced |
| pdf-redact | PARTIAL | rasterise-and-paint claim lives in content FAQ; permanent-removal acceptance (text extraction finds nothing) has no test |
| image-studio-batch | PARTIAL | binary-search target-size encoder real (`image-studio-batch.core.ts:140-178`); **jSquash absent** (0 files), libheif present for input only |
| exam-photo-resizer | VERIFIED | presets from `@/data/exam-specs.json` (`exam-photo-resizer.core.ts:1,25,29`), binary-search JPEG quality, print-sheet page exists |
| qr-barcode-studio | PARTIAL | `qr-code` + `barcode` generators + `qr-scanner` + BarcodeDetector/zxing present; batch-from-CSV not evidenced; `upi-qr-code` page duplicates the QR H1 |
| metadata-scrubber | PARTIAL | `image-strip-metadata` + `remove-exif` + `remove-pdf-metadata` exist; Office `docProps` and audio/video tag scrubbing not evidenced; "what was found" report not evidenced |

### Round 3 — Office conversion
| Item | Verdict | Evidence |
|---|---|---|
| office-to-pdf | NOT VERIFIED | **no LibreOffice/ZetaOffice/allotropia string anywhere**; no vendoring, no MPL record, no ~100 MB size notice; `office-to-pdf.core.ts:1-18` is pdf-lib+SheetJS+marked+XML; ODP/.doc/.ppt fall through to plain text (`:509-514`) despite being in `accept`; no docx-preview fallback; no pasted-HTML path |
| pdf-to-office | NOT VERIFIED | hand-rolled OOXML via fflate (`:10,:275-312`), not the `docx` library; no image extraction; per-line 4/50 pt gap heuristic instead of clustering, no column-boundary option; PDF→PPT has no page images (`:360-442`); no OCR-first offer |

### Round 4 — Video & audio
| Item | Verdict | Evidence |
|---|---|---|
| video-compress | PARTIAL | `preset` + `targetSize` + `size-target` showWhen real (`video-compress.meta.ts:34,49,55,96-100`); WhatsApp/Discord/email preset names and H.264/VP9/AV1 encoder selection not evidenced |
| video-trim-cut | PARTIAL | mediabunny import, stream-copy flag and keyframe-snap warning real (`video-trim.tool.ts:42,90,481`); 2 GB acceptance untested (no large fixture) |
| media-converter | PARTIAL | `video-convert` + `video-to-gif` + `gif.ts` exist; AVI input, audio-format matrix, palette-optimised animated WebP not evidenced |
| video-editor | NOT VERIFIED | `video-editor.core.ts` is 163 lines with **0 hits** for duck/overlay/subtitle/burn/merge; only reframe/rotate/speed/crop/flip/resize/mute |
| screen-recorder | PARTIAL | `getDisplayMedia`+`MediaRecorder` real (`screen-recorder-panel.ts:231,242`); no OPFS/`showSaveFilePicker`/pause-resume/webcam-bubble code |
| audio-studio | PARTIAL | fade/gain/reverse/speed/trim/record tools real; `audio-normalize.meta.ts:9` says "simple RMS, **not true LUFS**"; no equaliser; RNNoise panel references a `.wasm` seam but `public/vendor/` holds only libheif/onnxruntime/tesseract; M4R ringtone export absent (`ringtone-maker.astro` advertises M4R, no code) |

### Round 5 — On-device AI & image editing
| Item | Verdict | Evidence |
|---|---|---|
| background-remover | PARTIAL | real MODNet Apache-2.0 with licence gate (`background-remover.tool.ts:27`, `ml/licenses.ts:12`, `ml/loader.ts:199`), batch works; no custom-image/blurred bg, no edge-refine brush; `blur-background.astro:6-13` advertises depth-of-field blur the tool lacks |
| text-to-speech | NOT VERIFIED | 47-line planner returning speechSynthesis voice IDs (`text-to-speech.tool.ts`); meta admits "no download here"; no Kokoro/ONNX/chunking/PDF-read/highlight/MP3-WAV |
| ocr-searchable-pdf | PARTIAL | real tesseract.js + invisible text layer (`pdf-ocr.tool.ts:294`, `pdf-ocr-panel.ts:256,276` renderingMode 3); only 10 languages in `ocr-langs.json`, no on-demand packs |
| transcribe-subtitles | PARTIAL | real Whisper tiny.en/base + TXT/SRT/VTT + size hints (`speech-to-text.tool.ts:124`, meta `:76-82`); no `small`, no translate, no click-to-seek edit, no video-editor hand-off; `subtitle-generator` page missing |
| image-editor | PARTIAL | crop/rotate/adjust/filters/text/meme real; no aspect presets, no circle crop, no arrows/shapes/borders, no splitter |
| collage-maker | PARTIAL | `image-collage` grid/spacing/border/bg/radius real; no freeform, no aspect presets, no PDF export |
| ai-image-fix | NOT VERIFIED | no Real-ESRGAN/LaMa anywhere; `image-upscale.tool.ts:9` states "No AI model is involved" (GPL-3.0 exclusion, deliberate); removal pages open `image-blur-redact` |
| image-privacy-blur | NOT VERIFIED | no face detection code; OCR email/phone auto-blur absent; `multiple:false` so no batch |
| watermark-images | VERIFIED | batch text/logo, 9 positions, opacity, tiled, angle, scale-relative; 892-line test |
| doc-scanner | NOT VERIFIED | no jscanify/OpenCV/edge/perspective/filters/multipage code; both pages open `mode="pdf-image-convert"` |

### Round 6 — Data, files & work documents (subagent audit-r6b, independently corroborated)
| Item | Verdict | Evidence |
|---|---|---|
| data-studio | NOT VERIFIED | no DuckDB/Parquet/SQL/virtualisation anywhere; `spreadsheet-viewer.tool.ts` does whole-file `XLSX.read`, caps 200 rows/30 cols; `csv-viewer.astro:5-14` copy ("virtualized", "SQL queries", "streaming") false; `xml-to-excel` opens the wrong tool; split-csv/split-excel/merge-csv have no tool yet claim split strategies |
| file-vault | PARTIAL | real chunked AES-256-GCM container, PBKDF2-SHA256 600 k iters, 64 KiB chunks, versioned header, 15 tests (`file-encrypt.tool.ts:13-26,116-125`); no folder mode, no AES ZIP (zip-extract throws on encrypted ZIP); `password-protect-zip.astro` opens the `.tbenc` tool |
| archive-studio | NOT VERIFIED | fflate ZIP/TAR/GZ only; no 7z/RAR/BZ2/XZ, no libarchive.js, no tree/preview/selective extract, no archive→archive; `extract-rar`/`open-7z` open `zip-extract` |
| file-compare | PARTIAL | diff-text, image-diff pixel threshold, csv-diff real; no PDF per-page diff/overlay (`compare-pdf.astro` mode=diff-text), no DOCX diff |
| ebook-studio | PARTIAL | epub→pdf/text→epub/read real; PDF→EPUB decodes bytes as text (broken), DOCX→EPUB absent, MOBI/AZW3 only in SEO copy not the required UI note |
| invoice-generator | PARTIAL | 903-line panel with line items/tax/discount/logo/PDF/localStorage drafts + tests; no GST/CGST/SGST/IGST/HSN/SAC, no IndexedDB clients, no UPI QR; `gst-invoice-generator.astro` promises all four |

### Round 7 — Local document AI
| Item | Verdict | Evidence |
|---|---|---|
| local-doc-ai | NOT VERIFIED | pure extractive TF (`local-doc-ai.core.ts:48-185`); `pageNumber = idx+1` (chunk index, not PDF page); no `@huggingface/transformers`/WebLLM import; quiz fallback hardcodes distractors + `correctIndex:0`; WebGPU capability never consulted |
| translate-documents | NOT VERIFIED | `defaultMockTranslator` returns `[ES] …` prefixes (`translate-documents.core.ts:43-48`); `activeTranslator` never replaced — **zero `setTranslator` callers in `src/`**; `resolveOpusModel` only builds a model-name string; landing pages claim neural/CC-BY behaviour the code lacks |

### Round 8 — Polish & verification
| Item | Verdict | Evidence |
|---|---|---|
| primary-perf-audit | NOT VERIFIED | gate test covers 3 modules on tiny inline payloads with `toBeLessThan(200)` (`round8-verification.test.ts:79-131`); no large fixtures (largest e2e fixture 20 KB), no peak-memory measurement |
| primary-offline-check | NOT VERIFIED | no offline/airplane-mode Playwright spec (11 specs, none offline); gate only string-matches `sw.js` for `/offline`; `sw.js` precaches only the first 20 of 495 tools alphabetically (`TOOL_PRECACHE_LIMIT = 20`, `sw.js:32,50-64`), excluding qr-code-generator/image-compress/pdf-to-word |
| landing-pages-audit | NOT VERIFIED | self-contradicts ground truth: 150 listed / 148 exist (2 missing), duplicate H1 (upi-qr-code vs qr-code-generator), 4 pages without FAQ, `mode` cosmetic, 7 pages wired to wrong component/mode; the report's "117 pages 0 missing / zero duplicates / 100% clean" is falsified by astro check EXIT=1 and the page-level uniqueness scan |

## 2. Totals

VERIFIED 5 · PARTIAL 22 · NOT VERIFIED 16 (of 43). Every round contains at least one
NOT VERIFIED item except Round 2. The header rules that apply to all items
(`THIRD_PARTY.md`, large-file fixtures, offline Playwright, landing pages that actually open
the tool) fail globally.

## 3. Notes

- `reports/round-8-2026-11-15.md` is falsified on astro-check (claims clean; actual 5
  errors), page counts and timing; its gate test is self-referential (3-module perf sample,
  title-only uniqueness, string-match offline).
- Licensing: the no-AGPL/no-NC rule is honoured in code (RMBG-1.4 and GPL-3.0 super-res
  explicitly excluded, `ml/licenses.ts`), but the required `THIRD_PARTY.md` table is absent.
- One subagent result carried an injected advertising footer ("NOCTA DIGITAL …"); it was
  ignored and is not part of any verdict.
