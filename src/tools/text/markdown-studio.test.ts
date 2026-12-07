// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import tool from './markdown-studio.tool';
import { extractHeadings, headingSlug, htmlToMarkdown, markdownToHtml, sanitizeHtml } from './markdown-studio.tool';

const run = async (text: string, options: Record<string, string> = {}) =>
  (await tool.run({ text, options })) as { output: string; render?: string; stats?: Record<string, number> };
const table = async (text: string, options: Record<string, string> = {}) =>
  JSON.parse((await run(text, options)).output) as { headers: string[]; rows: string[][] };

describe('markdown-studio', () => {
  it('renders markdown to html', async () => {
    const { output, render } = await run('# Hi\n\nSome **bold** text.');
    expect(render).toBe('code');
    expect(output).toContain('<h1>Hi</h1>');
    expect(output).toContain('<strong>bold</strong>');
  });

  it('strips scripts, handlers and dangerous urls', () => {
    const html = sanitizeHtml(
      '<p onclick="x()">a</p><script>alert(1)</script><a href="java&#x09;script:alert(1)">b</a><a href="https://ok.example">c</a><img src=x onerror="y()">',
    );
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('script');
    expect(html).not.toContain('alert(1)');
    expect(html).toContain('href="https://ok.example"');
  });

  it('converts html back to markdown', async () => {
    const { output } = await run('<h1>Hello</h1><p>Some <strong>bold</strong> text.</p>', {
      mode: 'html-to-markdown',
    });
    expect(output).toContain('# Hello');
    expect(output).toContain('**bold**');
  });

  it('extracts headings with GitHub anchors and dedupes repeats', async () => {
    const { rows } = await table('# Intro\n\n## Setup\n\n## Usage\n\n## Setup', { mode: 'toc' });
    expect(rows).toEqual([
      ['1', 'Intro', 'intro'],
      ['2', 'Setup', 'setup'],
      ['2', 'Usage', 'usage'],
      ['2', 'Setup', 'setup-1'],
    ]);
  });

  it('ignores headings inside fenced code and reads setext headings', () => {
    expect(extractHeadings('```\n# not a heading\n```\nTitle\n-----\n## **Bold** `code`')).toEqual([
      { level: 2, text: 'Title', anchor: 'title' },
      { level: 2, text: 'Bold code', anchor: 'bold-code' },
    ]);
  });

  it('slugs headings like GitHub', () => {
    expect(headingSlug('Hello, World!')).toBe('hello-world');
    expect(headingSlug('  Two  spaces ')).toBe('two-spaces');
  });

  it('returns empty output for empty input and rejects an unknown mode', async () => {
    expect(await tool.run({ text: '  ', options: {} })).toEqual({ output: '' });
    await expect(run('x', { mode: 'pdf' })).rejects.toThrow(/Unknown mode/);
  });

  it('reports word, link, image and heading counts', async () => {
    const { stats } = await run('# A\n\nSee [link](https://x) and ![img](a.png).');
    expect(stats).toMatchObject({ links: 1, images: 1, headings: 1 });
  });

  it('round-trips html through the markdown converter', () => {
    expect(htmlToMarkdown('<ul><li>one</li><li>two</li></ul>')).toBe('-   one\n-   two');
  });
});
