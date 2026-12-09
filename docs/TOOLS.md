# Complete Tool List

Total: **132** tools across **19** categories.

Generated from `src/tools/**/*.meta.ts` (source of truth).

## archive (3)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `zip-extract` | Archive Extractor | file | stable | Open ZIP, RAR, 7z, TAR, TAR.GZ, TAR.BZ2, TAR.XZ and GZ archives locally, including password-protected ZIPs. |
| `zip-create` | Create Archive | file | stable | Create a ZIP, TAR or TAR.GZ archive from one or more files, optionally AES-256 encrypted. |
| `gzip` | Gzip Compress / Decompress | file | stable | Compress a file to .gz or decompress a .gz file back to its original bytes. |

## audio (7)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `audio-convert` | Convert Audio | file | stable | Convert audio to WAV, MP3 or Opus/OGG — locally in your browser, no uploads. |
| `audio-merge` | Merge / Concatenate Audio | file | stable | Join audio files end-to-end or mix them together into one WAV. |
| `noise-reduction` | Noise Reduction | file | beta | Remove background noise from speech with RNNoise, then blend the result back into the original. |
| `text-to-speech` | Text to Speech | text | stable | Read text, PDFs, Word files or Markdown aloud — browser voices or an on-device neural voice, exportable as WAV or MP3. |
| `speech-to-text` | Transcribe Speech to Text | file | beta | Transcribe speech from an audio file or the microphone, on-device, and export TXT, SRT or VTT subtitles. |
| `audio-trim` | Trim / Clip Audio | file | stable | Cut an audio file to a range and apply click-free fade in/out edges. |
| `voice-recorder` | Voice Recorder | file | stable | Record your microphone as WAV or WebM with a live level meter, pause/resume and a take you can play back. |

## color (3)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `color-contrast` | Color Contrast Checker | text | stable | Check WCAG 2.1 contrast ratios for foreground/background colour pairs. |
| `color-palette` | Color Palette Generator | file | stable | Build harmonious palettes from a colour, or pull the dominant colours out of an image. |
| `color-convert` | Colour Converter | text | stable | Convert a colour between HEX, RGB, HSL, HSV, CMYK and OKLCH. |

## converters (7)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `document-scanner` | Document Scanner | file | beta | Turn page photos into a flattened, contrast-normalised PDF by dragging four corners per page. |
| `translate-documents` | Document Translator | file | beta | Translate PDF, Word and text on-device with Opus-MT. First run downloads ~120 MB; afterwards it works offline. |
| `docx-to-markdown` | DOCX to Markdown | file | beta | Convert Word .docx, ODT, and HTML files to Markdown in your browser — headings, lists, and tables. |
| `epub-converter` | EPUB Converter & Reader | file | stable | Read EPUB ebooks, convert EPUB to PDF, and package documents into EPUB format on-device. |
| `office-to-pdf` | Office to PDF | file | stable | Convert Word (DOCX), Excel (XLSX/XLS/ODS), PowerPoint (PPTX), ODT, RTF, Markdown, and HTML files to PDF on-device. |
| `pdf-to-office` | PDF to Office Converter | file | stable | Convert PDF documents into editable Word DOCX, Excel XLSX, PowerPoint PPTX, Markdown, HTML, and plain text. |
| `subtitle-converter` | Subtitle Converter | text | stable | Convert subtitle files between SRT and WebVTT, and shift cue timings, entirely on-device. |

## crypto (3)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `crc32` | CRC-32 / Adler-32 Checksum | text | stable | Compute CRC-32, CRC-32C or Adler-32 checksums of text, as hex or decimal. |
| `hmac` | HMAC Generator | text | stable | Compute an HMAC of text with a secret key using SHA-1, SHA-256, SHA-384 or SHA-512. |
| `hash` | Text Hash Generator | text | stable | Hash text with MD5, SHA-1, SHA-256, SHA-384 or SHA-512 and output hex, Base64 or base64url. |

## data (12)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `csv-diff` | CSV Diff | text | stable | Compare two CSV files keyed by a column: added, removed and changed cells. |
| `csv-dedupe` | CSV Duplicate Remover | text | stable | Remove duplicate rows from a CSV on-device, respecting quotes and embedded delimiters. |
| `csv-split` | CSV Splitter | file | beta | Split a CSV or TSV into a ZIP of parts by row count or by a column's distinct values. |
| `csv-to-json` | CSV to JSON | text | stable | Parse CSV (RFC 4180) into a JSON array, with delimiter sniffing and type inference. |
| `spreadsheet-viewer` | Data Studio | file | stable | Open spreadsheets and Parquet on-device — browse rows, run SQL joins, chart results, convert to CSV, JSON or XLSX. |
| `json-diff` | JSON Diff | text | stable | Structural diff of two JSON documents, showing added, removed and changed values by path. |
| `json-format` | JSON Formatter & Validator | text | stable | Pretty-print, minify, recursively sort keys or validate JSON, with line/column errors. |
| `json-to-csv` | JSON to CSV | text | stable | Turn a JSON array of objects into CSV, with delimiter, header, and flatten options. |
| `spreadsheet-diff` | Spreadsheet Diff | file | beta | Compare two workbooks cell by cell: changed, added and removed cells with old and new values. |
| `xml-format` | XML Formatter | text | stable | Pretty-print or minify XML with a pure-JS tokenizer — comments, CDATA and PIs kept intact. |
| `xml-to-csv` | XML to CSV | text | beta | Flatten a repeated XML element into CSV rows, with attributes as optional columns. |
| `yaml-json` | YAML ⇄ JSON Converter | text | stable | Convert YAML to JSON or JSON to YAML, with 2/4-space indent, key sorting and line errors. |

## datetime (4)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `cron-parser` | Cron Expression Parser | text | stable | Explain a 5-field cron expression and list its next run times in local time. |
| `date-diff` | Date Difference Calculator | text | stable | Measure the exact gap between two dates in every unit, including business days. |
| `timezone-convert` | Timezone Converter | text | stable | Convert a date and time across world timezones in one table. |
| `timestamp` | Unix Timestamp Converter | text | stable | Convert Unix timestamps to dates and dates to every common timestamp format. |

## developer (6)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `code-beautify` | Code Beautifier | text | beta | Beautify JS, TS, CSS, SCSS, Less, HTML, Vue, JSON, Markdown and YAML with Prettier, in your browser. |
| `code-minify` | Code Minifier | text | beta | Minify JavaScript, TypeScript, CSS, HTML and JSON in your browser, and see exactly how many bytes you saved. |
| `curl-to-code` | cURL to Code | text | stable | Turn a curl command into ready-to-run code for 12 languages and frameworks. |
| `regex-tester` | Regex Tester | text | stable | Test a JavaScript regular expression against text — highlight, list matches, replace or split. |
| `string-escape` | String Escaper | text | stable | Escape or unescape text for JS, JSON, C, Java, Python, shell, SQL, CSV, HTML, XML, URL, backslash or Unicode. |
| `diff-text` | Text Diff | text | stable | Compare two blocks of text and see the differences as a unified diff or an inline word/character diff. |

## encoding (6)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `base64` | Base64 Encode / Decode | file | stable | Convert text or a file to and from Base64, with URL-safe and MIME line-wrap options. |
| `hex` | Hex Encode / Decode | text | stable | Convert text to and from hexadecimal (UTF-8), with configurable separators. |
| `html-entities` | HTML Entity Encode / Decode | text | stable | Escape text for safe insertion into HTML, or decode named and numeric entities. |
| `jwt-decode` | JWT Decoder | text | stable | Decode a JSON Web Token and pretty-print its header and payload. Does not verify the signature. |
| `jwt-sign` | JWT Signer | text | stable | Create and sign JSON Web Tokens with HMAC, or verify an existing token’s signature. |
| `url-encode` | URL Encode / Decode | text | stable | Percent-encode or decode text for use in URLs — component or whole-URL mode. |

## generators (6)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `barcode` | Barcode Generator | text | stable | Create Code 128, Code 39, EAN-13/8, UPC-A, ITF-14 and DataMatrix barcodes as crisp, scannable SVG. |
| `invoice-generator` | Invoice Generator | text | stable | Build a printable PDF invoice with line items, tax, an optional GST split and a UPI payment QR. |
| `lorem-ipsum` | Lorem Ipsum Generator | text | stable | Generate lorem ipsum placeholder text as paragraphs, sentences, words or bullets. |
| `qr-scanner` | QR & Barcode Scanner | file | beta | Scan QR codes and barcodes from your camera or an image — decoded on-device with actions. |
| `qr-code` | QR Code Generator | text | stable | Generate QR codes for text, URLs, Wi-Fi, email, SMS and locations as crisp SVG. |
| `uuid` | UUID Generator | text | stable | Generate RFC 4122 UUIDs (v4 random or v7 time-ordered) in bulk. |

## image (21)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `image-add-text` | Add Text to Image | file | beta | Write captions and meme text on an image: fonts, outline, shadow, drag to place. |
| `image-blur-redact` | Blur & Redact Image | file | beta | Blur, pixelate or black out parts of an image and export a clean copy with no metadata. |
| `face-blur` | Blur Faces | file | beta | Find faces with an on-device detector and blur or pixelate them before you share the photo. |
| `image-convert` | Convert Image Format | file | stable | Convert images between PNG, JPEG, WebP, AVIF and BMP in your browser. |
| `image-crop` | Crop Image | file | stable | Crop an image to an aspect ratio or explicit pixel rectangle. |
| `exam-photo-resizer` | Exam Photo & Signature Resizer | file | stable | Resize photos and signatures to exact government exam and passport specifications with guaranteed KB size limits. |
| `favicon-generator` | Favicon Generator | file | stable | One image, emoji or monogram into PNG icons, a multi-size ICO, an SVG and a web manifest — zipped. |
| `image-collage` | Image Collage Maker | file | stable | Arrange photos in a grid: layouts, spacing, background, corners, drag to reorder. |
| `image-diff` | Image Difference | file | stable | Compare two images and visualize their pixel differences. |
| `image-filters` | Image Filters | file | stable | Brightness, contrast, saturation, invert, posterize, pixelate, vignette and more, with a live preview. |
| `image-ocr` | Image OCR | file | beta | Read text out of images with on-device OCR — nothing is uploaded, nothing leaves your browser. |
| `image-studio-batch` | Image Studio | file | stable | Batch convert, compress, and resize images with exact target file sizes or quality levels. |
| `object-removal` | Object Removal | file | beta | Fill a selected area from surrounding pixels — approximate classical inpainting, not AI. |
| `background-remover` | Remove Background | file | beta | Cut a subject out of a photo with an on-device AI matting model (MODNet). |
| `image-resize` | Resize Image | file | stable | Resize images by percentage or to exact dimensions, entirely in your browser. |
| `image-rotate` | Rotate / Flip Image | file | stable | Rotate images by 90-degree steps or flip them horizontally and vertically. |
| `screenshot-mockup` | Screenshot Mockup | file | stable | Frame a screenshot, text or code in a macOS or browser window on a gradient, as PNG or WebP. |
| `image-splitter` | Split Image into a Grid | file | stable | Slice one image into a grid of square tiles for Instagram carousels and puzzles. |
| `svg-to-png` | SVG to PNG | file | stable | Rasterize an SVG image to a downloadable PNG. |
| `image-upscale` | Upscale Image | file | stable | Enlarge photos 2× or 4× with sharp Lanczos resampling and edge-preserving sharpening, on-device. |
| `image-watermark` | Watermark Image | file | beta | Stamp text or a logo onto one or many images — opacity, position or tiled. |

## misc (2)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `calculator` | Expression Calculator | text | stable | Evaluate a mathematical expression with a safe parser — no eval, ever. |
| `programmer-calculator` | Programmer Calculator | text | stable | Calculate integer expressions with bitwise operators in multiple bases. |

## network (1)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `cidr-calculator` | CIDR Calculator | text | stable | Network, broadcast, host range, mask and class for any IPv4 CIDR block, plus subnet splitting. |

## numbers (1)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `unit-convert` | Unit Converter | text | stable | Convert between units of length, mass, temperature, data and more. |

## pdf (17)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `pdf-page-numbers` | Add Page Numbers | file | stable | Stamp page numbers onto a PDF in the position and format you choose. |
| `pdf-compress` | Compress PDF | file | beta | Shrink a PDF by re-encoding its images and rebuilding the file, with before/after size. |
| `pdf-extract-text` | Extract PDF Text | file | stable | Extract selectable text from every page of a PDF. |
| `pdf-fill-form` | Fill PDF Form | file | beta | Fill an AcroForm in a PDF — text, checkboxes, radio and dropdowns — then flatten it. |
| `pdf-organize` | Organize PDF Pages | file | beta | Reorder, rotate, delete and add blank pages to a PDF, then save the new order as a PDF. |
| `pdf-image-convert` | PDF & Image Converter | file | stable | Convert Images (JPG, PNG, WebP, HEIC, SVG) to PDF, or export PDF pages to crisp images at chosen DPI. |
| `pdf-diff` | PDF Diff | file | beta | Compare two PDFs page by page and see which text lines were added or removed. |
| `pdf-editor` | PDF Editor & Annotator | file | beta | Add text boxes, white-out corrections, shapes, signatures, AcroForm fields, and annotations. |
| `pdf-ocr` | PDF OCR | file | beta | Make a scanned PDF searchable — read the text on every page and hide a selectable text layer inside. |
| `pdf-studio` | PDF Studio | file | stable | Organize, merge, split, rotate, crop, resize, impose booklets, edit bookmarks and extract embedded images on-device. |
| `pdf-protect` | Protect PDF | file | beta | Add a password to a PDF with AES-256 encryption and optional printing limits. |
| `pdf-redact` | Redact PDF | file | beta | Burn opaque black boxes over selected areas and export a PDF where the hidden content is truly gone. |
| `pdf-repair` | Repair PDF | file | beta | Fix corrupted, damaged, or unreadable PDF files using qpdf on-device. |
| `pdf-sign` | Sign PDF | file | beta | Draw, type or upload a signature, place it on a page and flatten it into the PDF. |
| `pdf-unlock` | Unlock PDF | file | beta | Remove a password you already know from a PDF, on your own device. |
| `pdf-metadata` | View / Edit PDF Metadata | file | stable | Inspect document properties or update PDF title, author, subject, keywords and more. |
| `pdf-watermark` | Watermark PDF | file | stable | Overlay translucent text on selected PDF pages as a centered or tiled watermark. |

## security (8)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `email-validator` | Email Validator | text | stable | Validate an email address: structure, local-part rules, domain labels, TLD and length limits. |
| `file-encrypt` | File Encryption (AES-GCM) | file | stable | Encrypt or decrypt any file with a password using AES-256-GCM — chunked, with a versioned header. |
| `checksum-validator` | Identifier Checksum Validator | text | stable | Check Luhn, IBAN MOD-97, ISBN-10, and ISBN-13 checksums locally. |
| `keypair-generator` | Key Pair Generator | text | stable | Generate an ECDSA, RSA or Ed25519 key pair in the browser and export it as PEM or JWK. |
| `metadata-scrubber` | Metadata Scrubber & Inspector | file | stable | Inspect and permanently scrub hidden EXIF, GPS, author, and revision metadata from photos, PDFs, and Office files. |
| `password` | Password Generator | text | stable | Generate strong random passwords with your browser CSPRNG — no bias, nothing uploaded. |
| `password-strength` | Password Strength Analyzer | text | stable | Estimate password entropy and score strength with feedback. |
| `totp-authenticator` | TOTP Authenticator Code Generator | text | stable | Generate and verify RFC 6238 TOTP codes from a base32 secret. |

## text (8)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `case-convert` | Case Converter | text | stable | Convert between UPPER, lower, Title, Sentence, camelCase, snake_case, kebab-case and more. |
| `find-replace` | Find and Replace | text | stable | Replace text by plain string, whole word, or regular expression, with optional case folding. |
| `local-doc-ai` | Local Document AI | file | stable | Summarize, ask questions, and generate quizzes from PDF, Word, and text documents privately on-device. |
| `markdown-studio` | Markdown Studio | text | stable | Convert Markdown to clean HTML, HTML back to Markdown, or extract a heading table of contents. |
| `dedupe-lines` | Remove Duplicate Lines | text | stable | Delete repeated lines from a list, keeping the first or last occurrence. |
| `slugify` | Slugify | text | stable | Turn a title into a clean URL slug — lowercase, hyphenated, accent-folded. |
| `sort-lines` | Sort Lines | text | stable | Sort lines alphabetically, numerically, by length, naturally, or shuffle them. |
| `word-counter` | Word Counter | text | stable | Count words, characters, sentences and paragraphs, with reading time and top words. |

## video (9)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `video-extract-audio` | Extract Audio from Video | file | beta | Pull the sound track out of a video as WAV, MP3 or AAC — entirely on your device. |
| `screen-recorder` | Screen Recorder | file | beta | Record your screen with an optional microphone and save it as WebM — or MP4 where the browser can record it. |
| `video-trim` | Trim Video | file | beta | Cut a video to a start and end time — stream copy when the container allows it, re-encode when it does not. |
| `video-compress` | Video Compressor | file | beta | Shrink a video in your browser: aim at a target file size or at a quality level. Nothing is uploaded. |
| `video-convert` | Video Converter | file | beta | Convert a video between MP4, WebM, MOV and MKV in your browser. Nothing is uploaded. |
| `video-editor` | Video Editor | file | beta | Edit video in your browser: crop, rotate, flip, resize, adjust speed, mute, and add overlays on-device. |
| `video-info` | Video File Info | file | beta | Inspect a video: container, duration, resolution, codecs, frame rate and bitrate. |
| `video-to-gif` | Video to GIF | file | beta | Turn a clip into an animated GIF: trim it, pick the frame rate, width and palette quality. |
| `webcam-recorder` | Webcam Recorder | file | beta | Record your webcam in the browser and download the clip — the video never leaves your device. |

## web (8)

| id | name | input | status | summary |
| --- | --- | --- | --- | --- |
| `cache-headers` | Cache Headers Builder & Analyzer | text | beta | Build or analyze Cache-Control, CDN-Cache-Control, Surrogate-Control, Expires, Age, Cache-Status, and Vary. |
| `conditional-request-headers` | Conditional Request Headers Builder & Analyzer | text | beta | Build and analyze ETag, Last-Modified and the If-* request conditions. |
| `content-security-policy` | Content-Security-Policy Builder & Analyzer | text | stable | Build or inspect CSP directives and sources. |
| `cors-headers` | CORS Headers Builder & Analyzer | text | beta | Build a full CORS policy or analyze pasted Access-Control-* response headers. |
| `http-header-analyzer` | HTTP Header Analyzer | text | beta | Paste any HTTP headers and auto-detect, parse and check every one of them. |
| `set-cookie` | Set-Cookie Builder & Analyzer | text | stable | Build or review Set-Cookie headers and their security attributes locally. |
| `strict-transport-security` | Strict-Transport-Security (HSTS) Builder & Analyzer | text | stable | Build or inspect HSTS policies. |
| `url-parse` | URL Parser | text | stable | Break a URL into protocol, host, path, query parameters and hash. |
