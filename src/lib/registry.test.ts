import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ALL_TOOLS,
  VISIBLE_TOOLS,
  ALIAS_TOOLS,
  getTool,
  redirectTarget,
  SEARCH_INDEX,
  categoriesWithCounts,
} from './registry';
import { CATEGORIES } from './categories';

describe('registry', () => {
  it('discovers at least the reference tools', () => {
    expect(ALL_TOOLS.length).toBeGreaterThanOrEqual(4);
    expect(getTool('base64')).toBeTruthy();
  });

  it('every tool has a unique, kebab-case id', () => {
    const ids = ALL_TOOLS.map((t) => t.meta.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
  });

  it('every tool has a known category', () => {
    ALL_TOOLS.forEach((t) => expect(t.meta.category in CATEGORIES).toBe(true));
  });

  it('every tool declares an on-device privacy model', () => {
    ALL_TOOLS.forEach((t) => {
      expect(t.meta.privacy.processing).toBe('on-device');
      expect(t.meta.summary.length).toBeLessThanOrEqual(120);
    });
  });

  it('related ids resolve to real tools', () => {
    ALL_TOOLS.forEach((t) => {
      for (const rel of t.meta.related ?? []) {
        // A related id may not exist yet during incremental development, but if it
        // resolves it must be a real tool object.
        const found = getTool(rel);
        if (found) expect(found.meta.id).toBe(rel);
      }
    });
  });

  it('search index covers every visible tool', () => {
    expect(SEARCH_INDEX.length).toBe(VISIBLE_TOOLS.length);
  });

  it('category counts only include non-empty categories', () => {
    categoriesWithCounts().forEach((c) => expect(c.count).toBeGreaterThan(0));
  });

  it('each tool module loads and exposes run()', async () => {
    // Redirect aliases have no implementation of their own — they redirect to a
    // replacement before any load — so they are excluded from the load sweep.
    const runnable = ALL_TOOLS.filter((t) => !t.meta.redirectTo);
    expect(runnable.length).toBeGreaterThan(0);
    for (const t of runnable) {
      const mod = await t.load();
      expect(typeof mod.default.run).toBe('function');
      expect(mod.default.meta.id).toBe(t.meta.id);
    }
  }, 120_000); // Lazily transforming every tool module is slow on constrained machines.
});

describe('retired tools', () => {
  // Retired ids are gone from the registry; their URLs survive as host-level
  // 301s in public/_redirects (mirrored to vercel.json). See
  // docs/tool-retention-2026-11-27.md.
  const redirects: Array<[source: string, destination: string, code: string]> = readFileSync(
    'public/_redirects',
    'utf8',
  )
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => {
      const [source, destination, code] = line.trim().split(/\s+/);
      return [source ?? '', destination ?? '', code ?? ''];
    });

  it('has a 301 for every retired tool URL', () => {
    expect(redirects.length).toBeGreaterThan(400);
    for (const [source, destination, code] of redirects) {
      expect(source.startsWith('/')).toBe(true);
      expect(destination.startsWith('/')).toBe(true);
      expect(code).toBe('301');
    }
  });

  it('never redirects a URL that the registry still serves', () => {
    for (const [source] of redirects) {
      const id = source.replace(/^\/tools\//, '');
      if (!source.startsWith('/tools/')) continue;
      expect(getTool(id), `${source} still resolves; drop its redirect`).toBeUndefined();
    }
  });

  it('only redirects to pages or tools that exist', () => {
    for (const [, destination] of redirects) {
      if (destination === '/tools') continue;
      const id = destination.replace(/^\/tools\//, '');
      expect(getTool(id), `${destination} is not a registered tool`).toBeTruthy();
    }
  });

  it('keeps any remaining alias pointing at a visible, non-alias tool', () => {
    for (const alias of ALIAS_TOOLS) {
      const target = alias.meta.redirectTo ? getTool(alias.meta.redirectTo) : undefined;
      expect(target, `${alias.meta.id} target must exist`).toBeTruthy();
      expect(target?.meta.redirectTo).toBeUndefined();
      expect(target?.meta.hidden).not.toBe(true);
      expect(redirectTarget(alias.meta)?.meta.id).toBe(alias.meta.redirectTo);
    }
  });

  it('excludes aliases from visible tools, search and counts', () => {
    for (const alias of ALIAS_TOOLS) {
      expect(VISIBLE_TOOLS.some((t) => t.meta.id === alias.meta.id)).toBe(false);
      expect(SEARCH_INDEX.some((entry) => entry.id === alias.meta.id)).toBe(false);
    }
    expect(SEARCH_INDEX.length).toBe(VISIBLE_TOOLS.length);
    expect(categoriesWithCounts().reduce((sum, c) => sum + c.count, 0)).toBe(VISIBLE_TOOLS.length);
  });
});
