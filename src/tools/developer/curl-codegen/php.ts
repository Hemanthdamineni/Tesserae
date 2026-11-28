import type { Request } from './types';
import { basename, multipartFields, phpStr } from './shared';

export function genPhp(request: Request): string {
  const lines: string[] = ['<?php', '$ch = curl_init();'];
  lines.push(`curl_setopt($ch, CURLOPT_URL, ${phpStr(request.url)});`);
  lines.push('curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);');
  lines.push(`curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${phpStr(request.method)});`);

  const fields = multipartFields(request);
  if (request.headers.length) {
    lines.push('curl_setopt($ch, CURLOPT_HTTPHEADER, [');
    for (const header of request.headers) {
      lines.push(`    ${phpStr(`${header.name}: ${header.value}`)},`);
    }
    lines.push(']);');
  }

  if (fields.length) {
    lines.push('curl_setopt($ch, CURLOPT_POSTFIELDS, [');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(`    ${phpStr(field.name)} => ${phpStr(field.value ?? '')},`);
      } else {
        const name = field.filename ?? basename(field.file);
        lines.push(
          `    ${phpStr(field.name)} => new CURLFile(${phpStr(field.file)}, '', ${phpStr(name)}),`,
        );
      }
    }
    lines.push(']);');
  } else if (request.body.kind === 'text') {
    lines.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, ${phpStr(request.body.content)});`);
  } else if (request.body.kind === 'binary') {
    lines.push(
      `curl_setopt($ch, CURLOPT_POSTFIELDS, file_get_contents(${phpStr(request.body.file)}));`,
    );
  }

  if (request.followRedirects) lines.push('curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);');
  if (request.insecure) {
    lines.push('curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);');
    lines.push('curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);');
  }
  if (request.proxy) lines.push(`curl_setopt($ch, CURLOPT_PROXY, ${phpStr(request.proxy)});`);
  if (request.timeoutMs !== undefined) {
    lines.push(`curl_setopt($ch, CURLOPT_TIMEOUT, ${Math.round(request.timeoutMs / 1000)});`);
  }

  lines.push('$response = curl_exec($ch);');
  lines.push('curl_close($ch);');
  lines.push('echo $response;');
  return lines.join('\n');
}
