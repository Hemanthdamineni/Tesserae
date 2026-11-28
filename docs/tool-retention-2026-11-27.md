# Tool retention decision — 2026-11-27

> **Superseded by the 2026-11-28 consolidation.** The catalogue is now 122 visible tools;
> see `docs/TOOLS.md` for the current list and `docs/TOOL-POLICY.md` for the budget rule.
> This file is kept as the record of the Tier C decision, not as current policy.

Product decision: **Tier C** (radical cut). Visible catalogue goes from 496 to
133 tools. Every retained tool has a named job; removed ids keep a host-level
301 to the closest survivor.

Rationale: no analytics exist, so "demand" cannot be measured. The cut is a
product choice, not a code finding: keep the primary set, the PDF/media
workspaces, core encoders/hashers/formatters, and a small commodity tail.
Everything else is retired rather than maintained. The audit that produced the
candidate list is `reports/tool-catalogue-audit-2026-11-27.md`.

## Retained (133)

- **archive** (5): `gzip`, `tar-create`, `tar-extract`, `zip-create`, `zip-extract`
- **audio** (8): `audio-convert`, `audio-merge`, `audio-normalize`, `audio-trim`, `noise-reduction`, `speech-to-text`, `text-to-speech`, `voice-recorder`
- **color** (2): `color-contrast`, `color-convert`
- **converters** (5): `epub-converter`, `office-to-pdf`, `pdf-to-office`, `subtitle-converter`, `translate-documents`
- **crypto** (3): `crc32`, `hash`, `hmac`
- **data** (10): `csv-dedupe`, `csv-diff`, `csv-to-json`, `csv-to-sql`, `json-diff`, `json-format`, `json-to-csv`, `spreadsheet-viewer`, `xml-format`, `yaml-format`
- **datetime** (3): `date-diff`, `timestamp`, `timezone-convert`
- **developer** (6): `code-beautify`, `code-minify`, `curl-to-code`, `diff-text`, `regex-tester`, `string-escape`
- **encoding** (6): `base64`, `hex`, `html-entities`, `jwt-decode`, `jwt-sign`, `url-encode`
- **generators** (5): `barcode`, `invoice-generator`, `qr-code`, `qr-scanner`, `uuid`
- **image** (19): `background-remover`, `exam-photo-resizer`, `heic-to-jpg`, `image-add-text`, `image-blur-redact`, `image-collage`, `image-compress`, `image-convert`, `image-crop`, `image-diff`, `image-filters`, `image-ocr`, `image-resize`, `image-rotate`, `image-splitter`, `image-studio-batch`, `image-upscale`, `image-watermark`, `svg-to-png`
- **misc** (3): `calculator`, `percentage-calculator`, `programmer-calculator`
- **network** (1): `cidr-calculator`
- **numbers** (2): `number-to-words`, `unit-convert`
- **pdf** (23): `images-to-pdf`, `pdf-compress`, `pdf-delete-pages`, `pdf-editor`, `pdf-extract-pages`, `pdf-extract-text`, `pdf-fill-form`, `pdf-image-convert`, `pdf-merge`, `pdf-metadata`, `pdf-ocr`, `pdf-organize`, `pdf-page-numbers`, `pdf-protect`, `pdf-redact`, `pdf-repair`, `pdf-rotate`, `pdf-sign`, `pdf-split`, `pdf-studio`, `pdf-to-images`, `pdf-unlock`, `pdf-watermark`
- **security** (7): `checksum-validator`, `email-validator`, `file-encrypt`, `metadata-scrubber`, `password`, `password-strength`, `totp-authenticator`
- **text** (6): `case-convert`, `dedupe-lines`, `find-replace`, `local-doc-ai`, `slugify`, `sort-lines`
- **video** (9): `screen-recorder`, `video-compress`, `video-convert`, `video-editor`, `video-extract-audio`, `video-info`, `video-to-gif`, `video-trim`, `webcam-recorder`
- **web** (10): `cache-headers`, `conditional-request-headers`, `content-security-policy`, `cors-headers`, `data-uri`, `http-header-analyzer`, `set-cookie`, `strict-transport-security`, `url-parse`, `user-agent`

## Removed (419 visible)

Whole families retire:

- ~55 single-header analyzers/builders in `web` (`accept-*`, `access-control-*`,
  `proxy-*`, `if-*`, `content-md5`, `via`, `warning`, `trailer`, …).
  `http-header-analyzer` already parses every one of them; its header picker
  covers the analysis job.
- ~55 binary/format inspectors (`bmp`, `psd`, `dex`, `elf`, `pe`, `macho`,
  `pcap`, `whois`, `midi`, `flac`, `avi`, `asar`, `warc`, `avro`, `xcf`, …).
- ~45 single-format data converters and validators (`bibtex`, `iif`, `kml`,
  `ldif`, `vcf`, `x12`, `plist`, `geojson`, `gpx`, `tcx`, `mbox`, …).
- ~30 text toys and one-job text tools (`fancy-text`, `morse-code`, `rot13`,
  `typing-test`, `text-repeat`, `char-frequency`, …).
- ~30 developer helpers (`dockerfile-generator`, `gitignore`, `css-*`,
  `html-to-pug`, `jsdoc-generator`, `chmod-calculator`, …).
- Calculators beyond the three kept, device tests, and the remaining
  date/number/color/generator tail.

## Redirect policy

Every removed tool id and every deleted landing-page slug gets a 301:

1. exact replacement, when one exists (`css-minifier` → `code-minify`,
   `ua-parser` → `user-agent`, `nato-phonetic` → `nato-alphabet` if kept, …);
2. family survivor (`accept-patch` → `http-header-analyzer`, `png-chunk-inspector`
   → `image-convert`, `pdf-structure-inspector` → `pdf-metadata`);
3. otherwise `/tools` (catalogue index).

Redirects live in `public/_redirects` (Netlify/Cloudflare) and `vercel.json`
(Vercel). The registry no longer carries hidden alias metas for them.

## What is lost

Real functionality, deliberately: header building for retired headers (CSP,
HSTS, CORS, cache, conditional, Set-Cookie remain), binary-format inspection,
niche data-format conversion, and the calculator/toy tail. None of it is a
primary tool; all of it remains in git history.

## Guardrail

`docs/TOOL-POLICY.md` + `scripts/check-tool-budget.mjs`: the visible set is
frozen at 133 ids in `src/lib/tool-budget.json`. Adding a tool fails the check
until a `docs/tool-proposals/<id>.md` states the job, the demand evidence, the
overlap check and the test, and the baseline is updated in the same commit.
