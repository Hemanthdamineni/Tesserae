import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('tool-request-link', () => {
  it('includes prefilled GitHub and mailto request links in SearchDialog.astro', () => {
    const dialogPath = resolve(process.cwd(), 'src/components/SearchDialog.astro');
    const content = readFileSync(dialogPath, 'utf-8');
    expect(content).toContain("Can't find the tool you need?");
    expect(content).toContain('https://github.com/hemanthdamineni/Tesserae/issues/new');
    expect(content).toContain('mailto:hemanthdamineni@gmail.com');
    expect(content).toContain('search-request-github');
    expect(content).toContain('search-request-mail');
  });

  it('includes prefilled GitHub and mailto request links in ToolPage.astro', () => {
    const pagePath = resolve(process.cwd(), 'src/components/ToolPage.astro');
    const content = readFileSync(pagePath, 'utf-8');
    expect(content).toContain("Can't find the tool you need?");
    expect(content).toContain('https://github.com/hemanthdamineni/Tesserae/issues/new');
    expect(content).toContain('mailto:hemanthdamineni@gmail.com');
  });

  it('contains zero telemetry or external tracking in request links', () => {
    const dialogPath = resolve(process.cwd(), 'src/components/SearchDialog.astro');
    const content = readFileSync(dialogPath, 'utf-8');
    expect(content).not.toContain('google-analytics');
    expect(content).not.toContain('mixpanel');
    expect(content).not.toContain('segment');
  });
});
