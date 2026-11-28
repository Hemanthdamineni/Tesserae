import type { Request } from './types';
import { multipartFields, pyStr, secondsText } from './shared';

export function genPython(request: Request): string {
  const lines: string[] = ['import requests', ''];
  const args: string[] = [pyStr(request.method), pyStr(request.url)];
  const fields = multipartFields(request);

  if (request.headers.length) {
    lines.push('headers = {');
    for (const header of request.headers)
      lines.push(`    ${pyStr(header.name)}: ${pyStr(header.value)},`);
    lines.push('}');
    lines.push('');
    args.push('headers=headers');
  }

  if (fields.length) {
    const files = fields.filter((f) => f.file !== undefined);
    const data = fields.filter((f) => f.file === undefined);
    if (data.length) {
      lines.push('data = {');
      for (const field of data)
        lines.push(`    ${pyStr(field.name)}: ${pyStr(field.value ?? '')},`);
      lines.push('}');
      lines.push('');
      args.push('data=data');
    }
    lines.push('files = {');
    for (const field of files) {
      lines.push(`    ${pyStr(field.name)}: open(${pyStr(field.file ?? '')}, "rb"),`);
    }
    lines.push('}');
    lines.push('');
    if (files.length) args.push('files=files');
  } else if (request.body.kind === 'text') {
    lines.push(`data = ${pyStr(request.body.content)}`);
    lines.push('');
    args.push('data=data');
  } else if (request.body.kind === 'binary') {
    args.push(`data=open(${pyStr(request.body.file)}, "rb")`);
  }

  if (!request.followRedirects) args.push('allow_redirects=False');
  if (request.insecure) args.push('verify=False');
  if (request.proxy) {
    args.push(`proxies={"http": ${pyStr(request.proxy)}, "https": ${pyStr(request.proxy)}}`);
  }
  if (request.timeoutMs !== undefined) {
    args.push(`timeout=${secondsText(request.timeoutMs)}`);
  }

  lines.push(`response = requests.request(${args.join(', ')})`);
  lines.push('print(response.text)');
  return lines.join('\n');
}
