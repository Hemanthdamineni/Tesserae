# TODOS — Primary Tools Track

Goal: add **flagship "primary" tools**. These are full workspaces for jobs where running locally matters: the files are
big (video), private (IDs, contracts, company docs), or people currently upload them to iLovePDF / Smallpdf / PDF24 /
iLoveIMG / 123apps / TinyWow. Do **not** delete or rewrite existing tools.

This list was built by mapping every job on those six sites' tool menus (Nov 2026) to an item below, then ordering the
rounds by search demand. The final section lists jobs that were deliberately left out, with the reason.

## Rules for every item (acceptance criteria apply to ALL items)

- **Check the registry first.** Before building, search the existing tool registry for tools that already do part of
  the job (e.g. QR, HEIC, PNG→JPG, zip, password generator). Reuse or extend them and mark them `primary: true` where
  they satisfy the item. Never create a duplicate tool with a new slug.
- Follow the existing tool module pattern (lazy-loaded module, heavy work in a Web Worker, registered in the tool index).
- Built on `primary-shell` (Round 1): multi-file drag-and-drop + picker + paste, batch queue with per-file progress,
  **Cancel**, **Download all (.zip)**.
- Large inputs must not freeze the tab: stream/chunk where possible, use OPFS for temp files over ~200 MB, show a clear
  message on out-of-memory (never fail silently).
- Zero network requests carrying user data. Model/WASM weights are served from the site's own origin, cached by the
  service worker, and work offline afterward. Show the download size before fetching anything over 20 MB.
- Feature-detect (WebGPU, WebCodecs, SharedArrayBuffer, File System Access) and fall back gracefully, with a visible note.
- **Licences:** no AGPL or non-commercial code or model weights. Known traps: MuPDF.js (AGPL), Ghostscript (AGPL),
  @imgly/background-removal (AGPL), RMBG-1.4 (non-commercial), NLLB translation models (CC-BY-NC).
  Record each new dependency + licence in a `THIRD_PARTY.md` table.
- Tests: Vitest for pure logic, a Playwright smoke test, and an audit fixture (real sample file, plus a large one where
  the item mentions size) for each tool.
- Each primary page: 1-line privacy promise ("Your files never leave this device"), short how-to, FAQ, and a
  "Related tools" strip linking 4–8 existing secondary tools.
- SEO: each job that people search for separately gets its own route/landing page that opens the shared workspace
  preset to that job (e.g. `/jpg-to-pdf`, `/merge-pdf`, `/compress-pdf` all open PDF Studio in the right mode).
  The "Landing pages" line under each item lists these.

Demand reference (Google Ads monthly searches, US, from seodata.dev; India is often larger for PDF/image jobs):
remove background 823K · qr code generator 673K · text to speech 301K · pdf to word 246K · pdf editor 246K ·
heic to jpg 246K · mp4 to mp3 165K · photo editor 135K · image resizer 110K · video compressor 90.5K ·
image to text 90.5K · image compressor 60.5K · png to jpg 60.5K · collage maker 60.5K · upscale image ~50K ·
sign pdf 22.2K · transcribe audio 22.2K. Ahrefs (global, mostly India-driven): jpg to pdf 4.8M · pdf to word 4.0M ·
pdf to jpg 3.4M · word to pdf 2.5M · merge pdf 1.7M · compress pdf 1.6M · image to pdf 896K · split pdf 336K.

---

## Round 1 — Foundation (run alone; everything else depends on it)

- [x] **primary-shell**: Shared workspace component: drop zone, file list with thumbnails, queue with
      progress/cancel/retry, settings panel slot, output list, zip-all download (reuse existing zip util if present),
      OPFS temp-storage helper, out-of-memory handler, capability-detection helper (WebGPU / WebCodecs / SAB), and a
      `mode` URL parameter so landing pages can open the workspace preset to one job.
      Acceptance: a demo page processes 50 files in a queue and zips the results.
- [x] **cross-origin-isolation**: Make SharedArrayBuffer available (needed for multithreaded ffmpeg.wasm and WASM
      threads). Add COOP `same-origin` + COEP `require-corp` (or `credentialless`) in the static host config; fall back
      to coi-serviceworker if headers can't be set. Acceptance: `crossOriginIsolated === true` on tool pages, and all
      526 existing tools still pass the smoke suite (watch for cross-origin embeds this breaks).
- [x] **featured-home**: Homepage "Featured tools" section above the full catalogue (8–12 large cards from a
      `primary: true` flag in tool metadata). Full list and search stay unchanged below. Add `/featured` route.
- [x] **tool-request-link**: "Can't find the tool you need?" on the search no-results state and every tool page,
      opening a prefilled GitHub issue / mailto with the search text (no in-site tracking).

## Round 2 — PDF & image core (highest demand)

- [x] **pdf-studio**: One PDF workspace. Page grid with thumbnails (pdf.js render), drag-reorder, rotate, delete,
      insert blank page, extract/split (by range, every N pages, by selection, by bookmarks), merge many PDFs,
      crop pages, change page size, add/edit bookmarks, extract embedded images, pages-per-sheet (n-up), booklet,
      halve pages. Writing via pdf-lib. Acceptance: merge 3 PDFs (one with 300+ pages) and export in < 30 s on a mid laptop.
      Landing pages: merge-pdf, split-pdf, organize-pdf, rotate-pdf, remove-pdf-pages, extract-pdf-pages, crop-pdf, n-up-pdf, pdf-booklet.
- [x] **pdf-image-convert**: Images → PDF (JPG/PNG/WebP/HEIC/TIFF/SVG; page size, margins, orientation, one image per
      page or fit-many) and PDF → images (JPG/PNG/WebP at chosen DPI, all pages or selection, zipped).
      Landing pages: jpg-to-pdf, image-to-pdf, png-to-pdf, heic-to-pdf, pdf-to-jpg, pdf-to-png.
- [x] **pdf-compress**: Compress with quality presets **and a target size** ("under 100 KB / 200 KB / 500 KB / 1 MB"
      — common for Indian form uploads) by downsampling/re-encoding embedded images; optional greyscale; show
      before/after size. Also: PDF to greyscale, invert colours, rasterise, flatten.
      Landing pages: compress-pdf, compress-pdf-to-100kb, compress-pdf-to-200kb, pdf-to-grayscale, flatten-pdf.
- [x] **pdf-protect-repair**: Add/remove password (AES-256; qpdf compiled to WASM — Apache-2.0 — or a pdf-lib fork with
      encryption; verify licence), set/remove permissions, repair damaged PDFs (qpdf), edit metadata, watermark
      (text/image, opacity, angle, tiled), page numbers (position, format, start number, skip first page).
      Landing pages: protect-pdf, unlock-pdf, repair-pdf, watermark-pdf, add-page-numbers.
- [x] **pdf-editor**: Edit and annotate: add text boxes, white-out + retype for small fixes to existing text, add/replace
      images, highlight/underline/strike, sticky notes, freehand, shapes, fill AcroForm fields, make a PDF fillable
      (add text/checkbox/date fields), and **sign** (draw / type with handwriting font / upload image; remembered in
      IndexedDB only if the user opts in), date stamp, flatten on export.
      Landing pages: edit-pdf, annotate-pdf, fill-pdf, sign-pdf, create-pdf-form.
- [x] **pdf-redact**: TRUE redaction: draw boxes or search text/regex (emails, phone numbers, Aadhaar/PAN-like
      patterns), then permanently remove the content underneath (rasterise affected pages; do NOT just draw black
      rectangles). Also strips metadata, annotations, attachments and JS. Acceptance: redacted text cannot be found by
      text extraction or copy-paste.
- [x] **image-studio-batch**: Batch convert/compress/resize. Input JPG/PNG/WebP/AVIF/GIF/BMP/TIFF/SVG/HEIC
      (libheif-wasm). Output via jSquash codecs (MozJPEG, WebP, AVIF, OxiPNG). Options: max width/height or exact
      size, percentage, quality **or target file size** (e.g. 20 KB / 50 KB / 100 KB), rename pattern, strip metadata.
      Per-file before/after size. Landing pages: compress-image, resize-image, heic-to-jpg, png-to-jpg, webp-to-jpg,
      jpg-to-png, svg-to-png, image-to-webp, resize-image-to-20kb, resize-image-to-50kb.
- [ ] **exam-photo-resizer**: Photo and signature to exact form specs (px or cm, min–max KB, JPG, DPI). Presets in a
      JSON file (SSC, UPSC, IBPS, RRB, state PSCs, NEET/JEE, passport/visa sizes) plus custom. Face-centred auto-crop
      with manual crop box, white-background option (uses background-remover when available), binary-search JPEG
      quality to land inside the KB range; passport-photo print sheet (4×6 in / A4 grid).
      Acceptance: output always lands within the preset's KB range or explains why it can't.
- [ ] **qr-barcode-studio**: Generate QR (URL, text, Wi-Fi, vCard, UPI payment link, email, SMS) with colours, logo,
      error-correction level, SVG/PNG export; batch QR from CSV; scan QR/barcodes from camera or image (BarcodeDetector
      with a zxing-wasm fallback); generate common barcodes (EAN-13, Code128, UPC). Likely partly exists — extend and promote.
      Landing pages: qr-code-generator, qr-code-scanner, barcode-generator, upi-qr-code.
- [ ] **metadata-scrubber**: Show then remove hidden metadata from images (EXIF incl. GPS, camera serial), PDFs (author,
      producer, XMP), Office files (docProps core/app/custom, comment authors), and audio/video tags, with a
      "what was found" report. Landing pages: remove-exif, remove-pdf-metadata.

## Round 3 — Office conversion (top-5 demand, hardest engineering)

- [ ] **office-to-pdf**: Word/Excel/PowerPoint/ODT/ODS/ODP/RTF/TXT/Markdown → PDF fully in the browser using
      LibreOffice compiled to WASM (e.g. ZetaOffice/allotropia build; MPL — verify). Large one-time download (~100 MB+):
      show the size, cache it, load only on this page. Fallback for DOCX when WASM is unavailable: docx-preview render +
      print-to-PDF. Also HTML file / pasted HTML → PDF (no URL fetching — that needs a server).
      Landing pages: word-to-pdf, excel-to-pdf, powerpoint-to-pdf, odt-to-pdf, markdown-to-pdf, html-to-pdf.
- [ ] **pdf-to-office**: PDF → Word (DOCX keeping paragraphs, headings, images, simple tables; pdf.js text positions →
      `docx` library), PDF → Excel (table detection by text-position clustering, user-adjustable column boundaries),
      PDF → PowerPoint (one slide per page: page image + editable text boxes), PDF → text / Markdown / HTML. Scanned
      PDFs: offer OCR first. The UI says plainly that complex layouts are approximate. If the LibreOffice WASM build from
      office-to-pdf can import PDF better, use it as an option.
      Landing pages: pdf-to-word, pdf-to-excel, pdf-to-powerpoint, pdf-to-text, pdf-to-markdown, pdf-to-html.

## Round 4 — Video & audio (the big-file advantage)

Use **WebCodecs + Mediabunny** for fast paths (trim, convert, compress, resize): it streams and handles multi-GB files.
Use **ffmpeg.wasm** (multithreaded core) only as a fallback for codecs/filters WebCodecs can't do.

- [ ] **video-compress**: Compress to a **target size** (8 / 25 / 50 / 100 MB, plus WhatsApp, Discord, email presets) or
      quality level; resolution and fps caps; H.264 / VP9 / AV1 where the browser encoder supports it; estimated output size.
      Landing pages: compress-video, video-compressor, compress-video-for-whatsapp, compress-video-for-discord.
- [ ] **video-trim-cut**: Timeline with thumbnail strip and waveform; set in/out; cut multiple segments out; "lossless"
      (stream copy, keyframe-aligned, warns about snapping) and "precise" (re-encode) modes.
      Acceptance: trims a 2 GB MP4 without crashing. Landing pages: trim-video, cut-video.
- [ ] **media-converter**: Convert video containers/codecs (MP4, WebM, MOV, MKV, AVI input) and audio formats
      (MP3, AAC/M4A, WAV, Opus, OGG, FLAC); extract audio from video; video → GIF / animated WebP (palette-optimised)
      and GIF → MP4. Landing pages: mp4-to-mp3, video-to-mp3, mov-to-mp4, mkv-to-mp4, webm-to-mp4, m4a-to-mp3,
      wav-to-mp3, video-to-gif, gif-to-mp4.
- [ ] **video-editor**: Crop, rotate, flip, resize, change speed, loop, change volume, mute, merge clips, add
      background music (with ducking), add text and image/logo overlays, blur/cover a logo region, reframe to
      9:16 / 1:1 / 4:5 (blurred background or crop with draggable focus), burn in subtitles (SRT/VTT).
      Landing pages: video-editor, crop-video, rotate-video, merge-videos, mute-video, add-audio-to-video,
      add-text-to-video, change-video-speed, resize-video-for-instagram, add-subtitles-to-video.
- [ ] **screen-recorder**: Record screen/window/tab (getDisplayMedia) + optional webcam bubble + mic + system audio;
      webcam-only recorder mode; pause/resume; write straight to disk via OPFS / File System Access so long recordings
      don't exhaust RAM; hand off to video-trim-cut. Landing pages: screen-recorder, webcam-recorder.
- [ ] **audio-studio**: Waveform editor with zoom: trim, cut, fade, join tracks, change volume, normalise loudness
      (-14 / -16 LUFS), change speed, change pitch, equaliser, reverse, **noise removal** (RNNoise WASM), voice recorder,
      ringtone maker (≤30 s export, M4R for iPhone). Landing pages: mp3-cutter, audio-joiner, voice-recorder,
      remove-background-noise, change-pitch, ringtone-maker.

## Round 5 — On-device AI & image editing (run in a worker; WebGPU first, WASM fallback; cache weights)

- [ ] **background-remover**: Remove image background with a permissively licensed segmentation model (e.g. BiRefNet or
      MODNet ONNX — verify licence; not RMBG-1.4). Transparent PNG, solid colour, custom image or blurred background;
      batch mode; edge-refine brush. Landing pages: remove-background, transparent-background, change-photo-background,
      blur-background.
- [ ] **text-to-speech**: Offline TTS (Kokoro-class ONNX model via kokoro-js / transformers.js; check licence), multiple
      voices, speed control, long text auto-chunked, read a PDF/DOCX/TXT aloud with sentence highlighting, export MP3/WAV.
      Landing pages: text-to-speech, read-pdf-aloud.
- [ ] **ocr-searchable-pdf**: OCR images and scanned PDFs with tesseract.js (English + Hindi + major Indian languages +
      any user-chosen language, packs downloaded on demand). Outputs: plain text, per-page copyable text, and a
      **searchable PDF** (invisible text layer over the original page). Landing pages: image-to-text, ocr-pdf,
      extract-text-from-image.
- [ ] **transcribe-subtitles**: Speech-to-text with Whisper via transformers.js (tiny/base/small; show sizes). Audio or
      video input. Outputs TXT, SRT, VTT; language auto-detect; translate-to-English option; editable transcript with
      click-to-seek; one-click hand-off to video-editor to burn in. Landing pages: audio-to-text, video-to-text,
      transcribe-audio, subtitle-generator.
- [ ] **image-editor**: Single-image editor: crop (free + 1:1, 4:5, 9:16, 16:9, passport presets), rotate/flip, adjust
      (brightness, contrast, saturation, sharpen, B&W), filters, text, arrows/shapes, borders, round/circle crop, pixelate
      and blur brush, screenshot annotation, meme templates (user's own images + top/bottom text; no copyrighted template
      images bundled), image splitter (grid for Instagram). Landing pages: photo-editor, crop-image, rotate-image,
      add-text-to-image, meme-generator, image-splitter, circle-crop.
- [ ] **collage-maker**: Grid/freeform layouts, spacing, borders, background colour, aspect presets, combine images
      side-by-side or stacked, export PNG/JPG/PDF. Landing pages: collage-maker, combine-images.
- [ ] **ai-image-fix**: On-device upscaler (2x/4x, Real-ESRGAN-class ONNX, tiled processing for big images) and
      object / watermark / text / person removal by brushing (LaMa-class inpainting ONNX). Verify model licences allow
      commercial use. Landing pages: upscale-image, remove-object-from-photo, remove-watermark-from-image.
- [ ] **image-privacy-blur**: Blur/pixelate faces (on-device face detection) and draw-to-blur regions; one-click blur of
      detected emails/phone numbers in screenshots (via OCR). Batch support. Landing pages: blur-face, blur-image.
- [ ] **watermark-images**: Batch text/logo watermark on images (position, opacity, tiled, scale relative to image).
      Landing pages: watermark-image.
- [ ] **doc-scanner**: Phone-camera document scanner (PWA): live capture, automatic edge detection + perspective
      correction (OpenCV.js or jscanify), filters (B/W, greyscale, colour boost), multi-page, export PDF (optional OCR).
      Also "straighten scan" for uploaded photos. Landing pages: scan-to-pdf, document-scanner.

## Round 6 — Data, files & work documents

- [ ] **data-studio**: Open CSV / TSV / JSON / XML / Parquet / XLSX locally with DuckDB-WASM; virtualised table for files
      up to a few GB; filter/sort/group with UI controls + SQL editor; dedupe, split column, change types; join two
      files; split a big CSV/Excel into parts (by rows or by column value); quick charts; export CSV/XLSX/Parquet/JSON/XML.
      Acceptance: opens a 1 GB CSV and runs a GROUP BY in reasonable time. Landing pages: csv-viewer, csv-to-excel,
      excel-to-csv, csv-to-json, json-to-csv, xml-to-excel, split-csv, split-excel, merge-csv.
- [ ] **file-vault**: Encrypt/decrypt any file or folder with a password (WebCrypto AES-256-GCM, Argon2id or PBKDF2,
      streamed in chunks), self-describing versioned output format; create/open AES password-protected ZIPs. Clear
      "a lost password cannot be recovered" warning. Landing pages: encrypt-file, password-protect-zip.
- [ ] **archive-studio**: Open and extract ZIP, 7z, RAR, TAR, GZ, BZ2, XZ (libarchive.js WASM), browse the tree,
      preview files, extract selected items; create ZIP / TAR.GZ from files or dropped folders; convert between archive
      formats. Landing pages: unzip, extract-rar, open-7z, create-zip.
- [ ] **file-compare**: Side-by-side diff for text/code, DOCX (extracted text), PDF (per-page text diff + visual overlay),
      Excel/CSV (cell diff), and images (pixel diff with threshold slider). Landing pages: compare-pdf, compare-text,
      compare-excel, compare-images.
- [ ] **ebook-studio**: EPUB reader; EPUB → PDF; PDF / Markdown / HTML / DOCX → EPUB; MOBI/AZW3 reading where a JS
      parser supports it (writing MOBI/AZW3 is out of scope — say so in the UI). Landing pages: epub-to-pdf, pdf-to-epub,
      epub-reader.
- [ ] **invoice-generator**: Invoice / quotation / receipt builder: logo, items, tax lines (including Indian GST:
      CGST/SGST/IGST, HSN/SAC), currency, notes; saved clients and items in IndexedDB; export PDF; optional UPI QR on the
      invoice. Landing pages: invoice-generator, gst-invoice-generator, quotation-maker.

## Round 7 — Local document AI (optional; WebGPU required, hide when unsupported)

- [ ] **local-doc-ai**: Summarise, ask questions about, and generate quiz questions from a PDF/DOCX/TXT with a small local
      LLM (WebLLM or transformers.js). Show model size; warn that it is slow on weak devices; cite page numbers in answers.
      Landing pages: summarize-pdf, chat-with-pdf.
- [ ] **translate-documents**: Offline translation of text, DOCX and PDF (text layer) using Opus-MT models via
      transformers.js (CC-BY 4.0 — attribute; NOT NLLB, which is non-commercial). Language packs downloaded on demand;
      output DOCX/TXT, PDF best-effort. Landing pages: translate-pdf, translate-document.

## Round 8 — Polish & verification

- [ ] **primary-perf-audit**: Run every primary tool against its large-file fixture; record peak memory and time; fix any
      tool that blocks the main thread for > 200 ms.
- [ ] **primary-offline-check**: After first load + model download, every primary tool works in airplane mode
      (Playwright offline test).
- [ ] **landing-pages-audit**: Every landing page listed above exists, opens the correct workspace mode, has a unique
      title/description/H1 and FAQ, and is in the sitemap. Report any landing page whose job the tool can't actually do.

---

## Deliberately excluded (do not build)

- **Social/YouTube video downloaders** (TinyWow lists several): need a server to fetch from those sites, and conflict
  with their terms and copyright.
- **AI writers and AI image generators** (TinyWow): need large server models; not a file-privacy job.
- **Webpage URL → PDF/image**: fetching arbitrary URLs needs a server (CORS). Only uploaded/pasted HTML is supported.
- **PDF/A conversion and validation, verifying digital PDF signatures, e-invoice (XRechnung/ZUGFeRD) validation**:
  no permissively licensed browser engine does them reliably today (the usual engines are AGPL). Revisit later.
- **Photo restoration / colourisation / unblur, video stabilisation**: possible later with suitable models or ffmpeg
  filters, but heavy and low demand compared with the items above.
- **Publisher (.pub), HWP, UDF, OFD → PDF**: niche formats; covered only if the LibreOffice WASM build handles them
  for free.
