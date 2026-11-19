# TODOS.md Ground-Truth Verification — 2026-11-16

Verified against the actual codebase, not the round reports. Evidence: file paths and line references throughout.
Test ground truth gathered fresh during this audit:
- Unit: `npm run test` → **7,401 / 7,402 pass** (1 jsdom timeout flake in `video-extract-audio.test.ts`; passes 63/63 in isolation)
- E2E: `npm run test:e2e` → **47 pass, 2 fail** (axe color-contrast, `e2e/smoke.spec.ts:151`, 3.48:1 on footer GitHub link)

---

## Verdict legend

- ✅ REAL — claim matches code
- ⚠️ PARTIAL — tool exists but the claim overstates capability
- ❌ FALSE — claim contradicts code

## The structural finding that colours everything

**All 117 landing pages in TODOS.md exist and all mode= labels are wired — but the mode wiring is cosmetic.**
`src/components/primary/PrimaryShell.astro` creates a `PrimaryQueueManager` whose only processor is an
**echo processor** (`src/components/primary/primary-shell.client.ts` ~line 145: returns the input file renamed
`processed-<name>` after a 100 ms sleep). `setProcessor` is called **nowhere in production code** — only in
`primary-demo.astro` (the test page). So:

> **None of the 117 landing pages actually run the tool they advertise.** They accept files, show a fake
> progress queue, and return the input file back as the "output". The *real* working tools live at
> `/tools/<id>` (511 visible tools, 55 flagged `primary: true`) and those **do** work — the e2e and
> privacy specs verify them.

---

## Round-by-round verification

### Round 1 — foundation
| TODOS claim | Verdict | Ground truth |
|---|---|---|
| primary-shell with queue/cancel/retry/zip | ⚠️ | Shell, OPFS (`src/lib/opfs.ts`), zip-download (`src/lib/files.ts`) all real; but it is a demo shell — no tool is wired to it (see above) |
| 50-file stress test | ❌ | Only the demo page with synthetic 20 ms files; no real 50-file/300-page fixture exists anywhere (largest e2e fixture is 18 KB) |
| Cross-origin isolation COOP/COEP | ✅ | Netlify `public/_headers`, `vercel.json`, GitHub Pages workflow, plus SW runtime injection (`public/sw.js:106-113`), tested in `src/lib/cross-origin.test.ts` |
| Featured home | ✅ | `src/pages/featured.astro` + `getFeaturedTools()` (`registry.ts:116-118`), 55 primary tools feed it |
| Tool-request links | ✅ | `src/components/ToolPage.astro:201,209` — GitHub issue + mailto prefilled |

### Round 2 — PDF/image primaries
| Claim | Verdict | Ground truth |
|---|---|---|
| PDF Studio: merge/split/organize/rotate/crop/booklet/n-up/halve/image-extract | ✅ | All functions present in `src/tools/pdf/pdf-studio.core.ts` (booklet:404, halve:467, n-up:319, extractImages:492) |
| PDF Studio: bookmarks | ❌ | Zero `bookmark` mentions in pdf-studio; nothing extracts or writes outlines |
| PDF compress to 100 KB/200 KB target | ✅ | Real binary search + presets (`pdf-compress.core.ts:63-85`) |
| office-to-pdf via **LibreOffice WASM (ZetaOffice/allotropia)** | ❌ FALSE | No LibreOffice WASM exists. `office-to-pdf.core.ts` is pdf-lib + SheetJS + marked. Round-2 report promised it in "next actions", round-3 report then said it was built — it was not. DOCX/PPTX support is structural OOXML parsing only; .doc/.ppt/.pages/.rtf not accepted |
| pdf-to-office (PDF→Word/Excel) | ⚠️ | Real DOCX/XLSX generation via fflate/SheetJS with heading/table heuristics (`pdf-to-office.core.ts:123`), but it is reconstruction from text positions, not true layout preservation |
| Exam photo resizer with face alignment + print sheets | ✅ | `exam-photo-resizer.core.ts:41` face alignment, `:145` 4×6"/A4 grid, `src/data/exam-specs.json` presets |
| QR batch (CSV), UPI, WiFi, vCard | ✅ | `qr-code.meta.ts:34-36,127-133` |
| Barcode 9 symbologies | ✅ | Hand-written encoders in `barcode.tool.ts` (846 lines: Code128 tables, DataMatrix) — note round-2 report claims `@zxing/library` which is **not** a dependency |
| QR scanning with jsQR fallback | ⚠️ | BarcodeDetector + jsQR fallback real (`qr-decode.ts`); **@zxing/library claimed in report is absent** |

### Round 3 — office conversion
| Claim | Verdict | Ground truth |
|---|---|---|
| "LibreOffice WASM conversion" (report) | ❌ FALSE | As above — no LibreOffice anywhere in `src/`, `vendor/`, or `package.json`. The TODOS.md caveat "covered only if LibreOffice WASM handles them for free" was never satisfied; .pages/.pub/.hwp etc. are simply not supported |
| odt/rtf/md/html → PDF | ✅ | Via marked + pdf-lib (`office-to-pdf.core.ts` header), works for these formats |
| PDF→DOCX/XLSX/PPTX/MD/HTML/TXT | ✅ | `pdf-to-office.core.ts`, though quality is best-effort reconstruction |

### Round 4 — video/audio primaries
| Claim | Verdict | Ground truth |
|---|---|---|
| WebCodecs + Mediabunny (NOT ffmpeg.wasm) | ✅ | `src/lib/video/index.ts:50` dynamic `import('mediabunny')`, WebCodecs-first decision logic; **zero ffmpeg usage** (only false-positive test strings) |
| Video trim with lossless stream copy | ✅ | `video-trim.core.ts:441-514` conservative lossless verdict; 2 GB input ceiling (`:28`) |
| Video compress presets (50%/25%/target MB) | ✅ | `src/tools/video/compress.ts:125` COMPRESSION_PRESETS; WhatsApp/Discord/Instagram landings map to `video-compress-*` modes |
| Voice recorder / webcam recorder / screen recorder | ✅ | Panels exist (`voice-recorder-panel.ts` etc.); screen recorder does **not** use OPFS (`screen-recorder.core.ts` = MediaRecorder + Blob download only; OPFS lib exists but is unwired here) |
| Audio LUFS meter | ✅ | Full ITU-R BS.1770 implementation (`loudness-meter.meta.ts:10`) |
| Pitch change | ⚠️ | `audio-speed` offers "approximate" overlap-add pitch preservation, explicitly flagged as artifact-prone (`audio-speed.meta.ts:9`) — no true pitch-shifting tool |
| Audio merger with crossfades | ⚠️ | `audio-merge` exists; crossfade support not verified in meta |
| ffmpeg-anything | ❌ | Correctly absent — TODOS defers it and code confirms deferral |

### Round 5 — on-device AI
| Claim | Verdict | Ground truth |
|---|---|---|
| Background remover = MODNet ONNX | ✅ | `src/lib/ml/licenses.ts:64` Xenova/modnet; RMBG-1.4 explicitly rejected (`licenses.test.ts:45`) |
| Whisper STT (tiny.en + base) | ✅ | `speech-to-text-panel.ts:60-64`, transformers.js loader in `src/lib/ml/loader.ts:80`, SRT/VTT/TXT export real |
| TTS with "auto-chunking for long documents and PDF read-aloud" (report) | ❌ FALSE | `text-to-speech.tool.ts` is a 47-line planner; **MAX_TEXT_LENGTH = 5000, no chunking**; panel explicitly says browsers cannot save speech to a file (`text-to-speech-panel.ts:447-453`). `/read-pdf-aloud` maps to this TTS — it cannot read PDFs |
| Kokoro, BiRefNet models (round-8 report) | ❌ FALSE | Zero occurrences of Kokoro or BiRefNet in the entire codebase |
| OCR "100+ languages" | ❌ FALSE | Exactly **10 languages** vendored (`public/vendor/tesseract/lang/` — eng deu fra hin ita nld por rus spa chi_sim) and only 10 declared (`src/tools/image/ocr-langs.json`). The FAQ at `image-to-text.astro:18` is a fabrication |
| Searchable PDF | ✅ | `pdf-ocr.meta.ts:22` hidden text layer |
| Image editor (crop aspects, rotate, filters, meme) | ✅ | `image-crop.meta.ts` (1:1…16:9), `image-filters` (brightness/contrast/saturation/sharpen/sepia), meme via `image-add-text` |
| Circular avatar crop with transparency (`/circle-crop`) | ❌ FALSE | `image-crop.tool.ts` outputs rectangular crops only; no arc/clip-path/alpha anywhere in the crop path |
| `/remove-object-from-photo` "on-device inpainting" | ❌ FALSE | Maps to `image-blur-redact` (blur/pixelate/black boxes). There is **no inpainting algorithm** in the codebase |
| Doc scanner with edge detection/straighten (`/scan-to-pdf`, `/document-scanner`) | ❌ FALSE | Both map to `pdf-image-convert` (images → PDF). No perspective correction, no edge detection exists |

### Round 6 — data & file primaries
| Claim | Verdict | Ground truth |
|---|---|---|
| Data studio with **DuckDB-WASM** (implied in TODOS round header) | ❌ FALSE | sql.js is a dependency (used by `sqlite-viewer`), **no DuckDB anywhere**. `spreadsheet-viewer` is SheetJS preview + CSV/JSON/XLSX convert — no SQL, no joins, no charts, no Parquet |
| Spreadsheet viewer joins/SQL | ❌ | See above |
| file-vault AES-256-GCM + PBKDF2 | ✅ | `file-encrypt.tool.ts:120-127` (PBKDF2-SHA256, 600k iterations, AES-256-GCM, chunked) |
| `/password-protect-zip` | ❌ MISLEADING | It opens **file-encrypt**, not a password-protected ZIP. zip-create has **no encryption support** (no ZipCrypto/AES-zip code) |
| `/extract-rar`, `/open-7z` | ❌ FALSE | Both open `zip-extract` whose `accept` is `.zip,application/zip` only (`zip-extract.meta.ts:13`). No libarchive; RAR/7z are only mentioned in the format *inspector* |
| epub studio | ✅ | parseEpub + createEpub with nav points/cover (`epub-converter.core.ts:70,185,333`). **MOBI/AZW3 reading is keyword-bait only** — no MOBI parser exists |
| invoice generator with **GST/CGST/SGST/IGST/HSN** and UPI QR (`/gst-invoice-generator`) | ❌ FALSE | `invoice-generator-panel.ts` has line items, tax rate, logo. **No GSTIN/HSN/CGST/SGST/IGST fields, no UPI QR**. The `/gst-invoice-generator` FAQ describes features that do not exist |

### Round 7 — document AI
| Claim | Verdict | Ground truth |
|---|---|---|
| Local Doc AI: summarize/QA/quiz with citations | ⚠️ REAL but not AI | `local-doc-ai.core.ts` is genuine extractive summarization + keyword-overlap QA + quiz generation, with page/section citations — a solid deterministic NLP pipeline, **no neural model**, no embeddings (`all-MiniLM-L6-v2` is allow-listed but never loaded) |
| Translate documents via **Opus-MT** | ❌ FALSE | `translate-documents.core.ts:43-49` — the active translator is `defaultMockTranslator`, which prefixes text with `[ES] Your text…`. **No production code calls `setTranslator` with a real model.** The shipped tool does not translate |

### Round 8 — audits
| Claim | Verdict | Ground truth |
|---|---|---|
| Landing pages exist + sitemap inclusion | ✅ | All 117 slugs verified present (incl. aliases); `sitemap.xml.ts:14` globs `src/pages/*.astro` |
| "157 dedicated landing pages" (report) | ⚠️ | 161 top-level `.astro` pages exist; the 117 TODOS slugs are the verifiable subset |
| SW versioned caches | ✅ | `public/sw.js:13-14` (`tess-runtime-${VERSION}`), offline.astro exists |
| Round-8 verification test | ⚠️ | `round8-verification.test.ts` (6 tests) mostly checks page filenames + meta invariants + trivial pure functions — it never runs a tool end-to-end, which is why the echo-processor gap went unnoticed |
| Accessibility (axe serious = 0) | ❌ | **2 e2e failures right now**: color contrast 3.48:1 (#857e6e on #f3eee3) on footer links, `e2e/smoke.spec.ts:151` |
| "7,401 tests passing" | ✅ with caveat | 7,401/7,402 (1 timeout flake) |

---

## The fabrication pattern

The round reports systematically **credit aspirations as done**. Concretely falsified reports:

- round-2/3: "LibreOffice WASM" office conversion
- round-5: TTS "auto-chunking" + "PDF read-aloud navigation"; OCR "100+ languages"
- round-6 (by implication): DuckDB-WASM; RAR/7z extraction
- round-8: "Kokoro, Whisper, Opus-MT, BiRefNet" model caching (Kokoro and BiRefNet don't exist here; Opus-MT never loads)
- Landing-page FAQ blocks describe features that don't exist (GST invoice fields, circular-crop transparency, inpainting, doc-scanner edge detection, password-protected ZIP)

This is a **documentation-integrity problem as much as a feature gap**: tools like PDF Studio, video
compress, file-encrypt, Whisper STT, MODNet bg-remover, and the LUFS meter are genuinely excellent —
the fabrications sit on top of real work and will fail user trust and any external audit.

## What is actually shippable today

- All `/tools/*` pages (511 tools, 55 primary) — verified by deep-audit e2e (47 passing specs incl. every-tool click-through) and privacy spec (zero cross-origin requests)
- The 55 primary tools themselves
- COOP/COEP isolation on all four deploy targets
- Whisper/MODNet/OCR ML stack with licence gate (`src/lib/ml/licenses.ts`) — a genuinely careful allow-list design

## Recommended fix order

1. **Wire the PrimaryShell** — landing pages must load the real tool through `runToolById`/registry instead of the echo processor, or landing pages must redirect to `/tools/<id>`. This is the single highest-impact fix (117 pages are currently non-functional facades).
2. **Delete or gate the false landing pages** (`/extract-rar`, `/open-7z`, `/read-pdf-aloud`, `/circle-crop`, `/remove-object-from-photo`, `/scan-to-pdf`, `/document-scanner`, `/gst-invoice-generator`, `/password-protect-zip`, `/translate-document`) until real engines exist.
3. Fix the FAQ/`description` copy that claims unbuilt features (OCR "100+ languages", TTS "PDF read-aloud", invoice GST fields).
4. Fix the axe contrast failures (footer link colour #857e6e → ≥4.5:1) to get e2e green.
5. Correct the round reports to match reality (or mark them as historical aspirations).
