import type { Request } from './types';
import { basename, jsStr, multipartFields } from './shared';

export function genNode(request: Request): string {
  const mod = request.url.startsWith('https') ? 'https' : 'http';
  const lines: string[] = [`const ${mod} = require("${mod}");`];
  const fields = multipartFields(request);

  if (fields.length) {
    lines.push('const FormData = require("form-data");');
    lines.push('const fs = require("fs");');
  } else if (request.body.kind === 'binary') {
    lines.push('const fs = require("fs");');
  }

  lines.push('');
  lines.push('const options = {');
  lines.push(`  method: ${jsStr(request.method)},`);
  if (request.headers.length && !fields.length) {
    lines.push('  headers: {');
    for (const header of request.headers) {
      lines.push(`    ${jsStr(header.name)}: ${jsStr(header.value)},`);
    }
    lines.push('  },');
  }
  if (!request.followRedirects) {
    lines.push('  // curl does not follow redirects unless you pass -L.');
  }
  lines.push('};');
  lines.push('');

  if (fields.length) {
    lines.push('const form = new FormData();');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(`form.append(${jsStr(field.name)}, ${jsStr(field.value ?? '')});`);
      } else {
        const name = field.filename ?? basename(field.file);
        lines.push(
          `form.append(${jsStr(field.name)}, fs.createReadStream(${jsStr(field.file)}), ${jsStr(name)});`,
        );
      }
    }
    lines.push('options.headers = {');
    lines.push('  ...form.getHeaders(),');
    for (const header of request.headers) {
      lines.push(`  ${jsStr(header.name)}: ${jsStr(header.value)},`);
    }
    lines.push('};');
  } else if (request.body.kind === 'text') {
    lines.push(`const body = ${jsStr(request.body.content)};`);
  } else if (request.body.kind === 'binary') {
    lines.push(`const body = fs.readFileSync(${jsStr(request.body.file)});`);
  }

  lines.push('');
  lines.push(`const req = ${mod}.request(${jsStr(request.url)}, options, (res) => {`);
  lines.push('  let data = "";');
  lines.push('  res.on("data", (chunk) => (data += chunk));');
  lines.push('  res.on("end", () => console.log(data));');
  lines.push('});');
  lines.push('');
  lines.push('req.on("error", console.error);');
  if (fields.length) lines.push('form.pipe(req);');
  else {
    if (request.body.kind === 'text' || request.body.kind === 'binary')
      lines.push('req.write(body);');
    lines.push('req.end();');
  }
  return lines.join('\n');
}
