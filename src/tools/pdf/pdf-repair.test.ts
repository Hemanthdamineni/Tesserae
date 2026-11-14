import { describe, expect, it } from 'vitest';
import { assertWithinLimit, buildRepairArgs, describeRepairFailure } from './pdf-repair.core';
import { ToolError } from '@/lib/types';

describe('pdf-repair core: arguments and limits', () => {
  it('builds arguments with --warning-exit-0', () => {
    const args = buildRepairArgs({});
    expect(args).toContain('--warning-exit-0');
    expect(args).toContain('/input.pdf');
    expect(args).toContain('/repaired.pdf');
  });

  it('includes password when provided', () => {
    const args = buildRepairArgs({ password: 'secret-pass' });
    expect(args).toContain('--password=secret-pass');
  });

  it('asserts size limits correctly', () => {
    expect(() => assertWithinLimit(1024)).not.toThrow();
    expect(() => assertWithinLimit(200 * 1024 * 1024)).toThrow(ToolError);
  });

  it('maps known qpdf error messages into user-friendly hints', () => {
    const res1 = describeRepairFailure(['qpdf: invalid password for input'], 2);
    expect(res1.message).toMatch(/password-protected/i);

    const res2 = describeRepairFailure(['qpdf: can\'t find pdf header'], 2);
    expect(res2.message).toMatch(/not appear to be a PDF/i);

    const res3 = describeRepairFailure(['qpdf: unexpected EOF'], 2);
    expect(res3.message).toMatch(/could not recover/i);
  });
});
