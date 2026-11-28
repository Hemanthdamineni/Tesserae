import type { Request } from './types';
import { cLikeStr, multipartFields } from './shared';

function rustMethod(method: string): string {
  const known = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
  return known.includes(method)
    ? `reqwest::Method::${method}`
    : `reqwest::Method::from_bytes(b"${method}")?`;
}

export function genRust(request: Request): string {
  const lines: string[] = [
    '#[tokio::main]',
    'async fn main() -> Result<(), Box<dyn std::error::Error>> {',
  ];
  const clientBodies: string[] = [];
  if (request.insecure) clientBodies.push('        .danger_accept_invalid_certs(true)');
  if (request.proxy) {
    lines.push(`    let proxy = reqwest::Proxy::all(${cLikeStr(request.proxy)})?;`);
    clientBodies.push('        .proxy(proxy)');
  }
  if (request.timeoutMs !== undefined) {
    lines.push('    use std::time::Duration;');
    clientBodies.push(`        .timeout(Duration::from_millis(${request.timeoutMs}))`);
  }

  if (clientBodies.length) {
    lines.push('    let client = reqwest::Client::builder()');
    for (const body of clientBodies) lines.push(body);
    lines.push('        .build()?;');
  } else {
    lines.push('    let client = reqwest::Client::new();');
  }

  lines.push('    let res = client');
  lines.push(`        .request(${rustMethod(request.method)}, ${cLikeStr(request.url)})`);
  for (const header of request.headers) {
    lines.push(`        .header(${cLikeStr(header.name)}, ${cLikeStr(header.value)})`);
  }

  const fields = multipartFields(request);
  if (fields.length) {
    lines.push('        .multipart(');
    lines.push('            reqwest::multipart::Form::new()');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(
          `                .text(${cLikeStr(field.name)}, ${cLikeStr(field.value ?? '')})`,
        );
      } else {
        lines.push(`                .file(${cLikeStr(field.name)}, ${cLikeStr(field.file)})`);
      }
    }
    lines.push('        )');
  } else if (request.body.kind === 'text') {
    lines.push(`        .body(${cLikeStr(request.body.content)})`);
  } else if (request.body.kind === 'binary') {
    lines.push('        // TODO: stream the file body, e.g. tokio::fs::read');
  }

  lines.push('        .send()');
  lines.push('        .await?;');
  lines.push('    println!("{}", res.text().await?);');
  lines.push('    Ok(())');
  lines.push('}');
  return lines.join('\n');
}
