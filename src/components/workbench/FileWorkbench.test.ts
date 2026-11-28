import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The stats strip lives in the inline `<script>` of `FileWorkbench.astro` and
 * is rendered by `renderStats` in `shared.ts` — there is no importable
 * sidecar for the workbench itself, so the *behaviour* is exercised end to end
 * in `e2e/workbench-robustness.spec.ts`. This co-located test pins the
 * structural guarantees the e2e run depends on: the stats host sits above the
 * outputs, the workbench delegates to `renderStats`, and that helper writes
 * keys and values as text, never as interpolated HTML.
 */
const source = readFileSync(
  join(process.cwd(), 'src', 'components', 'workbench', 'FileWorkbench.astro'),
  'utf8',
);
const shared = readFileSync(
  join(process.cwd(), 'src', 'components', 'workbench', 'shared.ts'),
  'utf8',
);

describe('FileWorkbench · result stats', () => {
  it('renders a stats host above the downloadable outputs', () => {
    expect(source).toContain('data-stats');
    // The first `data-stats` occurrence is the host markup, which must precede
    // the outputs list inside the results region.
    expect(source.indexOf('data-stats')).toBeLessThan(source.indexOf('data-outputs'));
  });

  it('renders stats through the shared helper, as text', () => {
    expect(source).toContain('renderStats(statsEl, result.stats)');
    // `renderStats` builds the pairs with textContent, so a hostile tool result
    // can never inject elements.
    const helper = shared.slice(shared.indexOf('export function renderStats'));
    const body = helper.slice(0, helper.indexOf('\n}\n'));
    expect(body).toContain('label.textContent = `${key}:`');
    expect(body).not.toContain('innerHTML = `');
  });

  it('clears the stats host when the workbench is reset', () => {
    expect(source).toContain("statsEl.innerHTML = '';");
  });
});
