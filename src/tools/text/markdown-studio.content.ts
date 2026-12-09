/**
 * Editorial content for the markdown-studio tool page.
 *
 * Kept out of `markdown-studio.meta.ts` so the eager client registry never
 * ships this prose: pages and SEO endpoints import it at build time only.
 */
export const content = {
  article: [
    {
      heading: 'Three jobs in one workbench',
      body: 'Markdown Studio handles the three things people actually do with Markdown: render it to HTML, take HTML back to Markdown, and list its headings. Pick a mode and paste text. Rendering uses the same parser GitHub-style sites use, so tables, task lists and fenced code all come through. The reverse direction is a structural conversion: headings, emphasis, lists, links and code survive, but original classes, layout and styling do not.',
    },
    {
      heading: 'What the sanitiser removes',
      body: 'Markdown lets you drop raw HTML into a document, which means a rendered page can carry script tags and event handlers. Before you copy the HTML out, the tool removes script, style, iframe, object and embed elements entirely, strips every on* attribute such as onerror or onclick, and drops href and src values that start with javascript:, vbscript: or a data:text/html payload. Entities that disguise the scheme, like javascript&#58;, are decoded before the check. This is a best-effort cleaner, not a security boundary — for untrusted HTML use a dedicated sanitiser such as DOMPurify.',
    },
    {
      heading: 'Table of contents with real anchors',
      body: 'Table-of-contents mode reads ATX headings (# through ######) and setext headings underlined with === or ---, ignoring anything inside a fenced code block. Each heading becomes a row with its level, its plain text and a GitHub-style anchor: lowercased, punctuation removed, spaces turned into hyphens. Repeated headings get -1, -2 suffixes in document order, matching what GitHub does, so the links you paste into a page land on the right heading.',
    },
    {
      heading: 'Everything stays in the tab',
      body: 'Both libraries run inside this browser tab. No text is uploaded, no conversion is logged, and nothing is kept between runs, so drafts, internal notes and unpublished documentation can be converted on a machine with no network at all. The stats line under the result counts words, links, images and headings so you can check a document without opening an editor.',
    },
  ],
  faq: [
    {
      q: 'Is the HTML output safe to paste into a page?',
      a: 'It is cleaner than the input, but it is not a certified sanitiser. Scripts, styles, frames, embeds, event handlers and javascript: URLs are removed, yet exotic markup can still slip through. For content from strangers, run the output through a dedicated sanitiser like DOMPurify before rendering it.',
    },
    {
      q: 'Why does HTML → Markdown lose formatting?',
      a: 'Markdown has no way to express most CSS. Turndown keeps structure — headings, emphasis, lists, links, code, tables — and drops classes, inline styles and layout wrappers. That is the point: the result should be readable source, not a pixel copy.',
    },
    {
      q: 'How are duplicate headings numbered?',
      a: 'The first "Setup" becomes setup, the second setup-1, the third setup-2. The count is per slug in document order, which is how GitHub generates anchor ids.',
    },
  ],
} as const;
