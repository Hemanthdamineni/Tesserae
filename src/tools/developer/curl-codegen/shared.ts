import type { FormField, Request } from './types';

export function basename(path: string): string {
  const clean = path.replace(/\\/g, '/');
  const idx = clean.lastIndexOf('/');
  return idx === -1 ? clean : clean.slice(idx + 1);
}

export function jsStr(value: string): string {
  if (
    value.includes('\n') &&
    !value.includes('`') &&
    !value.includes('${') &&
    !value.includes('\\')
  ) {
    return `\`${value}\``;
  }
  return JSON.stringify(value);
}

const BACKSLASH_ESCAPES: Record<string, string> = {
  '\\': '\\\\',
  '"': '\\"',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
};

export function cLikeStr(value: string): string {
  return `"${value.replace(/[\\"\n\r\t]/g, (ch) => BACKSLASH_ESCAPES[ch] ?? ch)}"`;
}

export function pyStr(value: string): string {
  return `'${value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')}'`;
}

export function rubyStr(value: string): string {
  return `"${value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/#\{/g, '\\#{')}"`;
}

export function phpStr(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function goStr(value: string): string {
  if (!value.includes('`') && !value.includes('\r')) return `\`${value}\``;
  return cLikeStr(value);
}

export function psStr(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** Render milliseconds as a compact decimal-seconds string (e.g. 30000 -> "30"). */
export function secondsText(ms: number): string {
  return (ms / 1000).toFixed(3).replace(/\.?0+$/, '');
}

/* --------------------------- shared derivations -------------------------- */

export function getHeader(request: Request, name: string): string | undefined {
  const target = name.toLowerCase();
  return request.headers.find((h) => h.name.toLowerCase() === target)?.value;
}

export function textBody(request: Request): string {
  return request.body.kind === 'text' ? request.body.content : '';
}

export const MULTIPART_BOUNDARY = '----TesseraeBoundary7d31a4f2c9e0';

/** Build a multipart body string; file parts carry a placeholder payload. */
export function buildMultipart(boundary: string, fields: FormField[]): string {
  const lines: string[] = [];
  for (const field of fields) {
    lines.push(`--${boundary}`);
    if (field.file !== undefined) {
      const filename = field.filename ?? basename(field.file);
      lines.push(`Content-Disposition: form-data; name="${field.name}"; filename="${filename}"`);
      lines.push(`Content-Type: ${field.contentType ?? 'application/octet-stream'}`);
      lines.push('');
      lines.push(`<contents of ${field.file}>`);
    } else {
      lines.push(`Content-Disposition: form-data; name="${field.name}"`);
      lines.push('');
      lines.push(field.value ?? '');
    }
  }
  lines.push(`--${boundary}--`);
  return `${lines.join('\r\n')}\r\n`;
}

export function multipartFields(request: Request): FormField[] {
  return request.body.kind === 'multipart' ? request.body.fields : [];
}

/* ------------------------------ generators ------------------------------- */
