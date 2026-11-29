import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getTool } from './registry';

const PAGES_DIR = join(process.cwd(), 'src/pages');

function astroFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return astroFiles(path);
    return entry.name.endsWith('.astro') ? [path] : [];
  });
}

function relatedToolIds(source: string): string[] {
  const block = source.match(/relatedToolIds\s*=\s*\{?\s*\[([^\]]*)\]/);
  if (!block) return [];
  return [...(block[1] ?? '').matchAll(/['"]([^'"]+)['"]/g)]
    .map((match) => match[1])
    .filter((id): id is string => Boolean(id));
}

describe('landing page related links', () => {
  const pages = astroFiles(PAGES_DIR).map((path) => ({
    path,
    ids: relatedToolIds(readFileSync(path, 'utf8')),
  }));
  const declared = pages.filter((page) => page.ids.length > 0);

  it('finds pages that declare related tools', () => {
    expect(declared.length).toBeGreaterThan(0);
  });

  it('every related tool id resolves through getTool', () => {
    const broken = declared.flatMap((page) =>
      page.ids.filter((id) => !getTool(id)).map((id) => `${page.path}: ${id}`),
    );
    expect(broken).toEqual([]);
  });
});
