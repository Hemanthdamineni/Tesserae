import { describe, it, expect } from 'vitest';
import tool from './office-to-pdf.tool';

describe('office-to-pdf tool', () => {
  it('runs conversion on uploaded file and returns OutputFile PDF', async () => {
    const mdContent =
      '# Report Title\n\nExecutive summary of results.\n\n- Finding 1\n- Finding 2\n';
    const file = new File([mdContent], 'summary.md', { type: 'text/markdown' });

    const progress: number[] = [];
    const result = await tool.run({
      files: [file],
      options: { pageSize: 'a4', orientation: 'portrait', pageNumbers: true },
      onProgress: (v) => progress.push(v),
    });

    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0]?.filename).toBe('summary.pdf');
    expect(result.outputs[0]?.blob.type).toBe('application/pdf');
    expect(result.outputs[0]?.blob.size).toBeGreaterThan(500);
    expect(result.stats?.filesConverted).toBe(1);
    expect(progress.at(-1)).toBe(1);
  });

  it('rejects empty file inputs', async () => {
    await expect(tool.run({ files: [], options: {} })).rejects.toThrow(/No file provided/i);
  });

  it('rejects unsupported legacy formats instead of producing a text PDF', async () => {
    const oleHeader = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const file = new File([oleHeader], 'old.doc', { type: 'application/msword' });

    await expect(tool.run({ files: [file], options: {} })).rejects.toThrow(
      /Unsupported file type "\.doc"\. Supported: DOCX/,
    );
  });

  it('honors cancellation abort signal', async () => {
    const controller = new AbortController();
    controller.abort();
    const file = new File(['Some text'], 'document.txt', { type: 'text/plain' });

    await expect(
      tool.run({ files: [file], options: {}, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
