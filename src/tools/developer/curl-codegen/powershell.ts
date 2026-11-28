import type { Request } from './types';
import { multipartFields, psStr } from './shared';

export function genPowerShell(request: Request): string {
  const lines: string[] = [];
  if (request.headers.length) {
    lines.push('$headers = @{');
    for (const header of request.headers) {
      lines.push(`    ${psStr(header.name)} = ${psStr(header.value)}`);
    }
    lines.push('}');
    lines.push('');
  }

  const fields = multipartFields(request);
  const args: string[] = [`-Uri ${psStr(request.url)}`, `-Method ${psStr(request.method)}`];
  if (request.headers.length) args.push('-Headers $headers');

  if (fields.length) {
    lines.push('$form = @{');
    for (const field of fields) {
      if (field.file === undefined)
        lines.push(`    ${psStr(field.name)} = ${psStr(field.value ?? '')}`);
      else lines.push(`    ${psStr(field.name)} = Get-Item ${psStr(field.file)} -ErrorAction Stop`);
    }
    lines.push('}');
    lines.push('');
    args.push('-Form $form');
  } else if (request.body.kind === 'text') {
    args.push(`-Body ${psStr(request.body.content)}`);
  } else if (request.body.kind === 'binary') {
    args.push(`-InFile ${psStr(request.body.file)}`);
  }

  if (!request.followRedirects) args.push('-MaximumRedirection 0');
  if (request.insecure) args.push('-SkipCertificateCheck');
  if (request.proxy) args.push(`-Proxy ${psStr(request.proxy)}`);
  if (request.timeoutMs !== undefined)
    args.push(`-TimeoutSec ${Math.round(request.timeoutMs / 1000)}`);

  lines.push(`$response = Invoke-RestMethod ${args.join(' `\n    ')}`);
  lines.push('$response');
  return lines.join('\n');
}
