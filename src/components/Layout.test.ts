import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// The pre-paint accent script is a plain file so the CSP can allow it via
// `script-src 'self'`; Layout.astro only references it.
const prepaintScript = readFileSync(resolve(process.cwd(), 'public/lab-init.js'), 'utf8');

describe('Layout accent pre-paint', () => {
  it('applies a shared accent link when local storage has no saved choice', () => {
    expect(prepaintScript).toBeTruthy();
    const variables = new Map<string, string>();

    runInNewContext(prepaintScript!, {
      URLSearchParams,
      location: { search: '?accent=%23d4623f' },
      localStorage: { getItem: () => null },
      document: {
        documentElement: {
          style: { setProperty: (name: string, value: string) => variables.set(name, value) },
        },
      },
    });

    expect(variables.get('--lab-accent')).toBe('212 98 63');
  });
});
