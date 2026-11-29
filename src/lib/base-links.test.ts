import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const PAGES_DIR = join(process.cwd(), 'src/pages');

function astroFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return astroFiles(path);
    return entry.name.endsWith('.astro') ? [path] : [];
  });
}

// Astro does not rewrite literal hrefs, so a hardcoded `href="/x"` 404s under
// the GitHub Pages base (/Tesserae). Internal links must go through link().
// (`ctaHref="/x"` props are site-relative by contract; LandingPage applies link.)
const LITERAL_ROOT_HREF = /\bhref="\//;

describe('base-path aware internal links', () => {
  it('no page hardcodes a root-absolute href', () => {
    const offenders = astroFiles(PAGES_DIR)
      .filter((path) => LITERAL_ROOT_HREF.test(readFileSync(path, 'utf8')))
      .map((path) => relative(process.cwd(), path));
    expect(offenders).toEqual([]);
  });
});
