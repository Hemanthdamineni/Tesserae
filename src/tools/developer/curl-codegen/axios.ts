import type { Request } from './types';
import { basename, jsStr, multipartFields } from './shared';

export function genAxios(request: Request): string {
  const inner: string[] = [];
  const args: string[] = [
    `  method: ${jsStr(request.method.toLowerCase())},`,
    `  url: ${jsStr(request.url)},`,
  ];

  const fields = multipartFields(request);
  if (fields.length) {
    inner.push('const form = new FormData();');
    for (const field of fields) {
      if (field.file === undefined) {
        inner.push(`form.append(${jsStr(field.name)}, ${jsStr(field.value ?? '')});`);
      } else {
        inner.push(`// TODO: provide a File/Blob/stream for ${jsStr(field.file)}`);
        inner.push(
          `form.append(${jsStr(field.name)}, new Blob([]), ${jsStr(field.filename ?? basename(field.file))});`,
        );
      }
    }
    inner.push('');
    args.push('  data: form,');
  } else if (request.body.kind === 'text') {
    args.push(`  data: ${jsStr(request.body.content)},`);
  } else if (request.body.kind === 'binary') {
    inner.push(`// TODO: build the body from ${jsStr(request.body.file)}`);
    args.push('  data: Buffer.alloc(0),');
  }

  if (request.headers.length) {
    inner.push('const headers = {');
    for (const header of request.headers) {
      inner.push(`  ${jsStr(header.name)}: ${jsStr(header.value)},`);
    }
    inner.push('};');
    inner.push('');
    args.push('  headers,');
  }

  if (!request.followRedirects) args.push('  maxRedirects: 0,');

  inner.push('const response = await axios({');
  for (const arg of args) inner.push(arg);
  inner.push('});');
  inner.push('console.log(response.data);');

  const lines: string[] = ['const axios = require("axios");', '', '(async () => {'];
  for (const line of inner) lines.push(line ? `  ${line}` : '');
  lines.push('})();');
  return lines.join('\n');
}
