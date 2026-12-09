import { describe, expect, it } from 'vitest';
import { classifyFiles, classifyText, MAX_SUGGESTIONS } from './smart-drop';
const ids = (files: Parameters<typeof classifyFiles>[0]) =>
  classifyFiles(files).suggestions.map((s) => s.id);
const textIds = (text: string) => classifyText(text).suggestions.map((s) => s.id);
describe('classifyFiles', () => {
  it('detects nothing for an empty selection', () => {
    expect(classifyFiles([])).toEqual({ kindLabel: 'Nothing detected', suggestions: [] });
  });
  it.each([
    ['report.pdf', 'application/pdf', 'pdf-studio'],
    ['photo.heic', 'image/heic', 'image-studio-batch'],
    ['logo.svg', 'image/svg+xml', 'svg-to-png'],
    ['shot.png', 'image/png', 'image-studio-batch'],
    ['clip.mp4', 'video/mp4', 'video-compress'],
    ['song.flac', 'audio/flac', 'audio-convert'],
    ['data.xlsx', '', 'spreadsheet-viewer'],
    ['letter.docx', '', 'office-to-pdf'],
    ['book.epub', '', 'epub-converter'],
    ['config.json', 'application/json', 'json-format'],
    ['feed.xml', 'application/xml', 'xml-format'],
    ['values.yaml', '', 'yaml-json'],
    ['notes.md', '', 'markdown-studio'],
    ['bundle.zip', 'application/zip', 'zip-extract'],
    ['mystery.bin', 'application/octet-stream', 'file-encrypt'],
  ])('%s starts with %s', (name, type, first) => {
    expect(ids([{ name, type }])[0]).toBe(first);
  });
  it('names the kind and caps the suggestions', () => {
    const result = classifyFiles([{ name: 'a.pdf', type: 'application/pdf' }]);
    expect(result.kindLabel).toBe('PDF document');
    expect(result.suggestions.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
  });
  it('merges several files and de-duplicates ids', () => {
    const result = classifyFiles([
      { name: 'a.pdf', type: 'application/pdf' },
      { name: 'b.png', type: 'image/png' },
    ]);
    expect(result.kindLabel).toContain('2 files');
    const list = result.suggestions.map((s) => s.id);
    expect(new Set(list).size).toBe(list.length);
  });
});
describe('classifyText', () => {
  it('detects nothing for whitespace', () => {
    expect(classifyText('   ')).toEqual({ kindLabel: 'Nothing detected', suggestions: [] });
  });
  it.each([
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig', 'JWT', 'jwt-decode'],
    ['{"a":1}', 'JSON', 'json-format'],
    ['<?xml version="1.0"?><a/>', 'XML or HTML', 'xml-format'],
    ['<div class="x">hi</div>', 'XML or HTML', 'xml-format'],
    ['curl -X POST https://example.com -d "a=1"', 'cURL command', 'curl-to-code'],
    [
      'Content-Type: application/json\nCache-Control: no-store',
      'HTTP headers',
      'http-header-analyzer',
    ],
    ['https://example.com/a?b=1', 'URL', 'url-parse'],
    ['#586b24', 'Colour', 'color-convert'],
    ['rgb(88, 107, 36)', 'Colour', 'color-convert'],
    ['1700000000', 'Unix timestamp', 'timestamp'],
    ['1700000000000', 'Unix timestamp', 'timestamp'],
    ['*/5 * * * *', 'Cron expression', 'cron-parser'],
    ['123e4567-e89b-12d3-a456-426614174000', 'UUID', 'uuid'],
    ['name: tesserae', 'YAML', 'yaml-json'],
    ['a,b,c\n1,2,3', 'CSV', 'csv-to-json'],
    ['# Title\n\nSome **bold** text', 'Markdown', 'markdown-studio'],
    ['SGVsbG8gd29ybGQhIQ==', 'Base64', 'base64'],
    ['48656c6c6f20776f726c64', 'Hex', 'hex'],
    ['The quick brown fox jumps over the lazy dog.', 'Text', 'word-counter'],
  ])('%s is %s', (text, label, first) => {
    expect(classifyText(text).kindLabel).toBe(label);
    expect(textIds(text)[0]).toBe(first);
  });
  it('caps suggestions and gives every one a reason', () => {
    const result = classifyText('plain words only');
    expect(result.suggestions.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
    expect(result.suggestions.every((s) => s.reason && s.name)).toBe(true);
  });
});
