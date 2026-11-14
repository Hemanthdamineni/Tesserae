import { formatBytes } from '@/lib/format';
import { ToolError } from '@/lib/types';

export const MAX_INPUT_BYTES = 100 * 1024 * 1024;
export const INPUT_PATH = '/input.pdf';
export const OUTPUT_PATH = '/repaired.pdf';

export function assertWithinLimit(size: number, limit = MAX_INPUT_BYTES): void {
  if (size > limit) {
    throw new ToolError(
      `This PDF is ${formatBytes(size)} — too large to repair in a browser tab.`,
      `Files up to ${formatBytes(limit)} are supported.`,
    );
  }
}

export function buildRepairArgs(
  options: { password?: string },
  input = INPUT_PATH,
  output = OUTPUT_PATH,
): string[] {
  const args = ['--warning-exit-0'];
  if (options.password && options.password.trim()) {
    args.push(`--password=${options.password}`);
  }
  args.push(input, output);
  return args;
}

export function describeRepairFailure(
  stderr: string[],
  exitCode: number,
): { message: string; hint?: string } {
  const lines = stderr
    .map((line) =>
      line
        .replace(/^(this\.program|qpdf):\s*/i, '')
        .replace(/^WARNING:\s*/i, '')
        .trim(),
    )
    .filter(Boolean);
  const first = lines[0] ?? '';

  if (/invalid password/i.test(first)) {
    return {
      message: 'This PDF is password-protected.',
      hint: 'Please provide the document password to decrypt and repair the file.',
    };
  }
  if (/can't find pdf header|does not start with|not a pdf/i.test(first)) {
    return {
      message: 'This file does not appear to be a PDF.',
      hint: 'The repair engine could not find any recognizable PDF structure or header.',
    };
  }
  return {
    message: `The repair engine could not recover this PDF (exit code ${exitCode}).`,
    hint: first || 'The file structure is too severely damaged or truncated to rebuild.',
  };
}

export interface QpdfModule {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array<ArrayBuffer>;
  };
  callMain(args: string[]): number;
}

export interface QpdfLog {
  stderr: string[];
}

export async function withStderrCapture<T>(log: QpdfLog, start: () => Promise<T>): Promise<T> {
  const realWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    log.stderr.push(args.map((arg) => String(arg)).join(' '));
  };
  try {
    return await start();
  } finally {
    console.warn = realWarn;
  }
}

export interface RepairEngine {
  repair(bytes: Uint8Array, options: { password?: string }): Uint8Array<ArrayBuffer>;
}

export function createRepairEngine(module: QpdfModule, log: QpdfLog): RepairEngine {
  return {
    repair(bytes: Uint8Array, options: { password?: string }): Uint8Array<ArrayBuffer> {
      log.stderr.length = 0;
      try {
        module.FS.writeFile(INPUT_PATH, bytes);
        const code = module.callMain(buildRepairArgs(options, INPUT_PATH, OUTPUT_PATH));
        if (code !== 0 && code !== 3) {
          const { message, hint } = describeRepairFailure(log.stderr, code);
          throw new ToolError(message, hint);
        }
        return module.FS.readFile(OUTPUT_PATH);
      } catch (error) {
        if (error instanceof ToolError) throw error;
        const { message, hint } = describeRepairFailure(log.stderr, -1);
        throw new ToolError(message, hint);
      }
    },
  };
}
