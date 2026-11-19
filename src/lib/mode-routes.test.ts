import { describe, it, expect } from 'vitest';
import { MODE_ROUTES, resolveModeRoute, modeRouteToolIds } from './mode-routes';
import { ALL_TOOLS } from './registry';

describe('mode-routes', () => {
  it('maps every landing-page mode to a registered tool', () => {
    const registered = new Set(ALL_TOOLS.map((t) => t.meta.id));
    const missing = modeRouteToolIds().filter((id) => !registered.has(id));
    expect(missing).toEqual([]);
  });

  it('resolves the pdf merge mode to pdf-studio with merge option', () => {
    const route = resolveModeRoute('merge');
    expect(route).toBeDefined();
    expect(route!.toolId).toBe('pdf-studio');
    expect(route!.options).toMatchObject({ mode: 'merge' });
  });

  it('returns undefined for unknown modes so callers can fall back', () => {
    expect(resolveModeRoute('not-a-real-mode')).toBeUndefined();
  });

  it('covers the modes used by real landing pages', () => {
    // Spot-check one mode per landing-page family.
    for (const mode of [
      'merge',
      'compress-pdf',
      'background-remover',
      'video-trim',
      'audio-trim',
      'csv-to-json',
      'zip-extract',
    ]) {
      expect(MODE_ROUTES[mode], `mode ${mode} should be routed`).toBeDefined();
    }
  });

  it('uses only real option keys that exist on the target tool metas', async () => {
    for (const [mode, route] of Object.entries(MODE_ROUTES)) {
      if (!route.options) continue;
      const registered = ALL_TOOLS.find((t) => t.meta.id === route.toolId);
      expect(registered, `route "${mode}" targets unregistered tool`).toBeDefined();
      const mod = (await registered!.load()).default;
      const optionKeys = new Set((mod.meta.options ?? []).map((o) => o.key));
      for (const key of Object.keys(route.options)) {
        expect(
          optionKeys.has(key),
          `mode "${mode}" passes option "${key}" but ${route.toolId} has no such option`,
        ).toBe(true);
        // If the option is a select, the value must be one of its choices.
        const opt = (mod.meta.options ?? []).find((o) => o.key === key);
        if (opt && 'choices' in opt && Array.isArray(opt.choices)) {
          const values = opt.choices.map((c: { value: string }) => c.value);
          expect(
            values.includes(String(route.options![key])),
            `mode "${mode}" passes ${key}=${route.options![key]} but choices are ${values.join(',')}`,
          ).toBe(true);
        }
      }
    }
  });
});
