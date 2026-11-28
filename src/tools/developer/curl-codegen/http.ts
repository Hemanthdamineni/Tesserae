import type { Request } from './types';
import { MULTIPART_BOUNDARY, buildMultipart, getHeader, multipartFields, textBody } from './shared';

export function genHttp(request: Request): string {
  let host = '';
  let path = '/';
  try {
    const parsed = new URL(request.url);
    host = parsed.host;
    path = `${parsed.pathname || '/'}${parsed.search}`;
  } catch {
    host = '';
  }

  const fields = multipartFields(request);
  const lines: string[] = [`${request.method} ${path} HTTP/1.1`];
  if (host && !getHeader(request, 'host')) lines.push(`Host: ${host}`);
  for (const header of request.headers) {
    if (header.name.toLowerCase() === 'host') continue;
    lines.push(`${header.name}: ${header.value}`);
  }
  if (fields.length && !getHeader(request, 'content-type')) {
    lines.push(`Content-Type: multipart/form-data; boundary=${MULTIPART_BOUNDARY}`);
  }

  let body = '';
  if (fields.length) body = buildMultipart(MULTIPART_BOUNDARY, fields);
  else if (request.body.kind === 'text') body = textBody(request);
  else if (request.body.kind === 'binary') body = `<contents of ${request.body.file}>`;

  lines.push('');
  lines.push(body);
  return lines.join('\n');
}
