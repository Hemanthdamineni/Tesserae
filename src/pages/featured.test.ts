import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { getFeaturedTools, PRIMARY_TOOLS, getTool } from '@/lib/registry';

describe('featured-home', () => {
  it('identifies primary flagship tools in the registry', () => {
    const qr = getTool('qr-code');
    const resize = getTool('image-resize');
    const merge = getTool('pdf-merge');
    const split = getTool('pdf-split');
    const b64 = getTool('base64');
    const json = getTool('json-format');

    expect(qr?.meta.primary).toBe(true);
    expect(resize?.meta.primary).toBe(true);
    expect(merge?.meta.primary).toBe(true);
    expect(split?.meta.primary).toBe(true);
    expect(b64?.meta.primary).toBe(true);
    expect(json?.meta.primary).toBe(true);
  });

  it('getFeaturedTools returns between 8 and 12 tools', () => {
    const featured = getFeaturedTools(12);
    expect(featured.length).toBeGreaterThanOrEqual(8);
    expect(featured.length).toBeLessThanOrEqual(12);
  });

  it('provides the /featured route with valid template markup', () => {
    const featuredPagePath = resolve(process.cwd(), 'src/pages/featured.astro');
    expect(existsSync(featuredPagePath)).toBe(true);
    const content = readFileSync(featuredPagePath, 'utf-8');
    expect(content).toContain('getFeaturedTools');
    expect(content).toContain('Featured tools');
  });

  it('links to /featured from the homepage', () => {
    const indexPath = resolve(process.cwd(), 'src/pages/index.astro');
    const content = readFileSync(indexPath, 'utf-8');
    expect(content).toContain('/featured');
    expect(content).toContain('Featured tools');
  });
});
