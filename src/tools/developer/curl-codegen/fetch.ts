import type { Request } from './types';
import { basename, jsStr, multipartFields } from './shared';

export function genFetch(request: Request): string {
  const lines: string[] = ['async function main() {'];
  const args: string[] = [`    method: ${jsStr(request.method)},`];

  if (request.headers.length) {
    lines.push('  const headers = {');
    for (const header of request.headers) {
      lines.push(`    ${jsStr(header.name)}: ${jsStr(header.value)},`);
    }
    lines.push('  };');
    args.push('    headers,');
  }

  const fields = multipartFields(request);
  if (fields.length) {
    lines.push('  const form = new FormData();');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(`  form.append(${jsStr(field.name)}, ${jsStr(field.value ?? '')});`);
      } else {
        lines.push(`  // TODO: provide a File/Blob for ${jsStr(field.file)}`);
        lines.push(
          `  form.append(${jsStr(field.name)}, new Blob([]), ${jsStr(field.filename ?? basename(field.file))});`,
        );
      }
    }
    args.push('    body: form,');
  } else if (request.body.kind === 'text') {
    args.push(`    body: ${jsStr(request.body.content)},`);
  } else if (request.body.kind === 'binary') {
    lines.push(`  // TODO: build the body from ${jsStr(request.body.file)}`);
    args.push('    body: new Blob([]),');
  }

  if (!request.followRedirects) args.push('    redirect: "manual",');

  lines.push(`  const res = await fetch(${jsStr(request.url)}, {`);
  for (const arg of args) lines.push(arg);
  lines.push('  });');
  lines.push('  if (!res.ok) throw new Error(`HTTP ${res.status}`);');
  lines.push('  console.log(await res.text());');
  lines.push('}');
  lines.push('');
  lines.push('main().catch(console.error);');
  return lines.join('\n');
}
