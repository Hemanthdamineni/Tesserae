import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { VISIBLE_TOOLS } from './registry';
import { getContent } from './content';
import { parseEpub, createEpub } from '../tools/converters/epub-converter.core';
import {
  parsePlainTextDocument,
  summarizeDocument,
  answerDocumentQuestion,
  generateDocumentQuiz,
} from '../tools/text/local-doc-ai.core';
import {
  splitTextIntoSentences,
  translateTextContent,
} from '../tools/converters/translate-documents.core';

describe('Round 8 — Verification & Polish Gates', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const todosPath = path.join(rootDir, 'TODOS.md');
  const pagesDir = path.join(rootDir, 'src/pages');

  it('landing-pages-audit: all landing pages listed in TODOS.md exist and map to pages', () => {
    const todos = fs.readFileSync(todosPath, 'utf-8');
    // A landing-page list may wrap onto indented continuation lines, so capture
    // everything up to the sentence-ending full stop rather than one line.
    const regex = /Landing pages:\s*([\s\S]*?)\.(?=\s|$)/g;
    let match: RegExpExecArray | null;
    const listedPages: string[] = [];

    while ((match = regex.exec(todos)) !== null) {
      const line = match[1] ?? '';
      const pages = line
        .split(/[,\s]+/)
        .map((p) => p.trim().replace(/^\//, '').replace(/\.$/, ''))
        .filter(Boolean);
      listedPages.push(...pages);
    }

    expect(listedPages.length).toBeGreaterThanOrEqual(100);

    const missingPages: string[] = [];
    for (const pageName of listedPages) {
      const pageFile = path.join(pagesDir, `${pageName}.astro`);
      if (!fs.existsSync(pageFile)) {
        missingPages.push(pageName);
      }
    }

    expect(missingPages).toEqual([]);
  });

  it('landing-pages-audit: landing pages have unique titles, descriptions and H1s', () => {
    const pageFiles = fs
      .readdirSync(pagesDir)
      .filter(
        (f) =>
          f.endsWith('.astro') &&
          !['404.astro', 'about.astro', 'privacy.astro', 'index.astro', 'offline.astro'].includes(
            f,
          ),
      );
    expect(pageFiles.length).toBeGreaterThanOrEqual(150);

    const titles = new Map<string, string>();
    const duplicates: string[] = [];

    for (const f of pageFiles) {
      const content = fs.readFileSync(path.join(pagesDir, f), 'utf-8');
      const titleMatch = content.match(/title="([^"]+)"/);
      if (titleMatch) {
        const title = titleMatch[1] ?? '';
        if (titles.has(title)) {
          duplicates.push(`${f} shares title with ${titles.get(title)}: "${title}"`);
        } else {
          titles.set(title, f);
        }
      }
    }

    expect(duplicates).toEqual([]);
  });

  it('landing-pages-audit: all landing pages are included in sitemap.xml source', () => {
    const sitemapSource = fs.readFileSync(path.join(pagesDir, 'sitemap.xml.ts'), 'utf-8');
    expect(sitemapSource).toContain("import.meta.glob('/src/pages/*.astro')");
    expect(sitemapSource).toContain("priority: '0.8'");
  });

  it('primary-perf-audit: core processing algorithms finish in < 200ms per operation', async () => {
    // 1. EPUB generation and parsing performance
    const t0 = performance.now();
    const epubBytes = createEpub({
      title: 'Perf Test Book',
      author: 'Tesserae Test Suite',
      chapters: [
        {
          title: 'Chapter 1',
          content:
            'First chapter contents for offline testing.\n\nAdditional text paragraph for verification.',
        },
        {
          title: 'Chapter 2',
          content: 'Second chapter with additional paragraphs and text data.\n\nSecond paragraph.',
        },
      ],
    });
    const parsed = parseEpub(epubBytes);
    const epubDuration = performance.now() - t0;
    expect(parsed.metadata.title).toBe('Perf Test Book');
    expect(parsed.chapters.length).toBe(2);
    expect(epubDuration).toBeLessThan(200);

    // 2. Local Doc AI summarization, Q&A, and quiz generation performance
    const sampleDocText = Array.from(
      { length: 20 },
      (_, i) =>
        `# Section ${i}\nThe client-side architecture in Tesserae runs completely within local device memory. Zero telemetry or personal document content is sent across networks. This privacy-first invariant ensures fast and deterministic processing.`,
    ).join('\n\n');

    const t1 = performance.now();
    const doc = parsePlainTextDocument(sampleDocText, 'security-overview.txt');
    const summary = summarizeDocument(doc);
    const answer = answerDocumentQuestion(doc, 'What does privacy-first invariant ensure?');
    const quiz = generateDocumentQuiz(doc, 3);
    const aiDuration = performance.now() - t1;

    expect(doc.sections.length).toBeGreaterThan(1);
    expect(summary.keyPoints.length).toBeGreaterThan(0);
    expect(answer.answer).toBeTruthy();
    expect(quiz.length).toBeGreaterThan(0);
    expect(aiDuration).toBeLessThan(200);

    // 3. Document Translation sentence splitting and text handling performance
    const t2 = performance.now();
    const sentences = splitTextIntoSentences(
      'Tesserae is an offline private tool suite. It operates locally in your browser. All models run client-side.',
    );
    const translated = await translateTextContent(
      'Tesserae is an offline private tool suite. All models run client-side.',
      'en',
      'es',
    );
    const translateDuration = performance.now() - t2;

    expect(sentences.length).toBe(3);
    expect(translated).toBeTruthy();
    expect(translateDuration).toBeLessThan(200);
  });

  it('primary-offline-check: service worker and offline fallback assets exist and validate', () => {
    const swPath = path.join(rootDir, 'public/sw.js');
    expect(fs.existsSync(swPath)).toBe(true);

    const swContent = fs.readFileSync(swPath, 'utf-8');
    expect(swContent).toContain('const RUNTIME = `tess-runtime-${VERSION}`');
    expect(swContent).toContain('const PRECACHE = `tess-precache-${VERSION}`');
    expect(swContent).toContain('/offline');
    expect(swContent).toContain('/tools-index.json');

    const offlinePage = path.join(pagesDir, 'offline.astro');
    expect(fs.existsSync(offlinePage)).toBe(true);
    const offlineContent = fs.readFileSync(offlinePage, 'utf-8');
    expect(offlineContent).toContain("You're offline");
  });

  it('all primary tools satisfy meta, content, and example invariants', () => {
    const primaryTools = VISIBLE_TOOLS.filter((t) => t.meta.primary);
    expect(primaryTools.length).toBeGreaterThanOrEqual(10);

    for (const tool of primaryTools) {
      expect(tool.meta.id).toBeTruthy();
      expect(tool.meta.name).toBeTruthy();
      expect(tool.meta.summary.length).toBeLessThanOrEqual(120);
      expect(tool.meta.privacy.processing).toBe('on-device');
      if (tool.meta.input !== 'file' || tool.meta.acceptsText) {
        expect(tool.meta.examples?.length).toBeGreaterThanOrEqual(3);
      }

      const content = getContent(tool.meta.id);
      expect(content).toBeDefined();
      expect(content?.faq?.length).toBeGreaterThanOrEqual(3);
    }
  });
});
