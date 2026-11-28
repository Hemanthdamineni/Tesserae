# Tool catalogue audit — 2026-11-27

Scope: every `src/tools/**/*.meta.ts` in the working tree (552 metas), plus the
registry, landing-page wiring and tests. Goal: decide what is justified, what
overlaps, and what should go before more tools are added.

## Numbers

| Measure | Value |
| --- | --- |
| Meta files | 552 |
| Hidden redirect aliases (`hidden: true` + `redirectTo`) | 56 |
| Visible tools | 496 |
| Primary tools | 56 |
| Tool modules (`*.tool.ts` + `*.core.ts` etc.) | 2,212 files, 14 MB |
| Visible tools with no unit test | 4 (`font-inspector`, `pdf-to-images`, `pgp-tool`, `webcam-recorder`) |
| Landing pages (`src/pages/*.astro`) | 163 |
| Visible tools with a dedicated landing page | 62 |
| Visible tools with zero landing page and zero inbound `related` link | 108 |
| Duplicate implementations (8-word shingle Jaccard > 0.6) | 0 |
| Near-duplicate descriptions (keyword Jaccard > 0.42, same category) | 24 pairs |

## Findings

1. **There is no mass of duplicated code.** A source-similarity scan across
   every `tool.ts`/`core.ts` pair found zero pairs above 0.6. The catalogue is
   496 distinct implementations, not copies of a template.

2. **The 56 "extra" metas are aliases, not tools.** All hidden metas redirect:
   30 → `http-header-analyzer`, 7 → `cache-headers`, 7 →
   `conditional-request-headers`, 5 → `cors-headers`, 3 → `string-escape`,
   2 → `data-uri`, 1 each → `base64`, `audio-convert`. They preserve indexed
   URLs after merges. Deleting them saves 56 tiny files but creates 404s for
   URLs that may already be indexed. They should be excluded from any "tool
   count" claim, not deleted.

3. **Breadth is concentrated in three families.**
   - HTTP/CORS/cache header tools: ~65 visible in `web` (builders and
     analyzers, most 60–150 lines, tested). `http-header-analyzer` already
     parses every header, but does not build them; the single-header builders
     are not pure duplicates.
   - Binary/format inspectors: ~60 across `image`, `audio`, `video`,
     `developer`, `archive`, `network` (bmp, dds, exr, psd, qoi, tga, xcf,
     icns, netpbm, dicom, asar, warc, avro, axml, cpio, crx, dex, elf, mach-o,
     pe, wasm, pcap/pcapng, whois, torrent, midi, ogg, flac, aiff, …). Each is
     a real parser with a test; demand is niche.
   - Commodity utilities (encoders, hashers, formatters, converters, date and
     number helpers, calculators): the long tail of a utility site. Distinct
     jobs, trivial maintenance, real search demand.

4. **The genuine quality problem is claims, not count.** The 2026-11-16
   ground-truth audit and the current verification round found false
   capabilities on landing pages (`blur-background` bokeh, `remove-watermark`
   inpainting, `doc-scanner`, AI upscaling, OCR language counts, TTS chunking,
   translate). Fix batch in progress. A tool with honest copy is not junk; a
   false page is.

5. **Semantic overlaps worth merging** (survivor ← removed):
   - `nato-alphabet` ← `nato-phonetic`
   - `slugify` ← `text-to-slug`
   - `html-entities` ← `html-entity`
   - `file-signature` ← `binary-file-signature`
   - `user-agent` ← `ua-parser`
   - `curl-to-code` ← `curl-to-fetch`
   - `code-minify` ← `css-minifier`
   - `markdown-table` ← `markdown-table-format`
   - `yaml-format` ← `yaml-lint`
   - one of `fancy-text` / `unicode-styles` (same styled-Unicode job)
   - `pdf-image-convert` ← `images-to-pdf` (subset; keep the landing page via
     mode mapping)
   Each removed id keeps a hidden redirect meta, so URLs survive.

6. **No evidence supports "only ~100 are valuable".** Value is not measurable
   here: there is no analytics, no cookie, no server log (by design). The
   defensible signals are (a) a distinct job, (b) a real implementation, (c) a
   test, (d) plausible search demand. On those, ~430 tools qualify; ~60 niche
   inspectors are the weakest tier. Cutting to 100 would delete working,
   tested jobs on taste, not evidence.

## Tiers

**Tier A — evidence-backed cleanup (recommended baseline)**
- Merge the 11 overlaps above (delete implementation, keep redirect meta).
- Fix the false landing-page claims flagged by the verification round.
- Governance: `docs/TOOL-POLICY.md` + a CI budget gate that requires a written
  proposal for every new tool id (baseline list committed; `npm run
  tools:budget` fails on unreviewed growth).
- Result: 496 → 485 visible tools; no capability lost.

**Tier B — focused product cut**
- Tier A, plus delete the ~60 niche binary/format inspectors (no landing page,
  no inbound links, negligible search demand). Redirects optional.
- Result: ~425 visible tools.

**Tier C — radical cut**
- Keep primary tools, media/PDF workspaces, core encoders/hashers/formatters,
  and the top commodity utilities; remove the header-tool family (consolidate
  into `http-header-analyzer` + `cache-headers`/`cors-headers`), all inspectors,
  and the calculator/toy tail.
- Result: ~120 visible tools. Requires new consolidation work, not just
  deletion; loses real functionality and search surface.

## Guardrail proposal (all tiers)

1. `docs/TOOL-POLICY.md`: a new tool needs a named user job, a demand or
   duplication check against the registry, a test, honest `meta` claims, and a
   licence row if it adds a dependency/model.
2. `scripts/check-tool-budget.mjs` + committed baseline of visible ids:
   - fails when a visible id is absent from the baseline and has no
     `docs/tool-proposals/<id>.md`;
   - fails when a proposal lacks the required headings (job, demand evidence,
     overlap check, test);
   - `npm run tools:budget -- --update` rewrites the baseline, so growth is an
     explicit, reviewable commit.
3. Wire the script into `npm run verify` (and CI) next to `bundle:check`.
4. Keep redirect aliases out of `VISIBLE_TOOLS` counts and docs.

## Recommendation

Do Tier A now. It removes the only provable redundancy and fixes the claims
that make the catalogue look unreliable. Treat B/C as a product decision:
they trade breadth for a smaller surface, and that trade is not supported by
code evidence alone.
