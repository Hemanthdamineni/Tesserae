import type { Request } from './types';
import { multipartFields, rubyStr } from './shared';

const RUBY_METHODS: Record<string, string> = {
  GET: 'Get',
  POST: 'Post',
  PUT: 'Put',
  PATCH: 'Patch',
  DELETE: 'Delete',
  HEAD: 'Head',
  OPTIONS: 'Options',
};

export function genRuby(request: Request): string {
  const lines: string[] = ['require "net/http"', 'require "uri"'];
  if (request.insecure) lines.push('require "openssl"');
  lines.push('');
  lines.push(`uri = URI.parse(${rubyStr(request.url)})`);

  const proxy = request.proxy
    ? (() => {
        try {
          const parsed = new URL(request.proxy);
          return `, ${rubyStr(parsed.hostname)}, ${parsed.port || (parsed.protocol === 'https:' ? 443 : 80)}`;
        } catch {
          return '';
        }
      })()
    : '';
  lines.push(`http = Net::HTTP.new(uri.host, uri.port${proxy})`);
  lines.push('http.use_ssl = (uri.scheme == "https")');
  if (request.insecure) lines.push('http.verify_mode = OpenSSL::SSL::VERIFY_NONE');
  if (request.timeoutMs !== undefined) {
    lines.push(`http.read_timeout = ${Math.round(request.timeoutMs / 1000)}`);
  }
  lines.push('');

  const methodClass = RUBY_METHODS[request.method];
  if (methodClass) {
    lines.push(`request = Net::HTTP::${methodClass}.new(uri)`);
  } else {
    lines.push(
      `request = Net::HTTPGenericRequest.new(${rubyStr(request.method)}, true, true, uri)`,
    );
  }

  for (const header of request.headers) {
    lines.push(`request[${rubyStr(header.name)}] = ${rubyStr(header.value)}`);
  }

  const fields = multipartFields(request);
  if (fields.length) {
    lines.push('request.set_form([');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(`  [${rubyStr(field.name)}, ${rubyStr(field.value ?? '')}],`);
      } else {
        lines.push(`  [${rubyStr(field.name)}, File.open(${rubyStr(field.file)})],`);
      }
    }
    lines.push("], 'multipart/form-data')");
  } else if (request.body.kind === 'text') {
    lines.push(`request.body = ${rubyStr(request.body.content)}`);
  } else if (request.body.kind === 'binary') {
    lines.push(`request.body = File.read(${rubyStr(request.body.file)})`);
  }

  lines.push('');
  lines.push('response = http.request(request)');
  lines.push('puts response.body');
  return lines.join('\n');
}
