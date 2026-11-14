import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('cross-origin-isolation', () => {
  it('enforces COOP and COEP in public/_headers', () => {
    const headersPath = resolve(process.cwd(), 'public/_headers');
    const content = readFileSync(headersPath, 'utf-8');
    expect(content).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(content).toContain('Cross-Origin-Embedder-Policy: require-corp');
    expect(content).toContain('Cross-Origin-Resource-Policy: same-origin');
  });

  it('configures COOP and COEP in astro.config.mjs for dev and preview', () => {
    const configPath = resolve(process.cwd(), 'astro.config.mjs');
    const content = readFileSync(configPath, 'utf-8');
    expect(content).toContain("'Cross-Origin-Opener-Policy': 'same-origin'");
    expect(content).toContain("'Cross-Origin-Embedder-Policy': 'require-corp'");
  });

  it('injects COOP and COEP headers in service worker for static host fallback', () => {
    const swPath = resolve(process.cwd(), 'public/sw.js');
    const content = readFileSync(swPath, 'utf-8');
    expect(content).toContain("headers.set('Cross-Origin-Opener-Policy', 'same-origin')");
    expect(content).toContain("headers.set('Cross-Origin-Embedder-Policy', 'require-corp')");
    expect(content).toContain("headers.set('Cross-Origin-Resource-Policy', 'same-origin')");
  });
});
