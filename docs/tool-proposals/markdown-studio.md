# markdown-studio

## Job
Convert Markdown to sanitised HTML, HTML back to Markdown, and extract a heading table of contents with GitHub-style anchors.

## Demand
Writers publishing to a CMS or README need HTML they can paste; people scraping a page need Markdown; anyone writing long docs wants a heading index. Today that means three different sites, one of which silently keeps `<script>`.

## Overlap
docx-to-markdown converts files, not pasted text, and only in the HTML → Markdown direction. html-entities escapes characters rather than converting structure. slugify makes one slug, not a heading index.

## Test
src/tools/text/markdown-studio.test.ts — sanitiser, round trip, TOC slugs and duplicates, every mode, empty input, invalid mode.
