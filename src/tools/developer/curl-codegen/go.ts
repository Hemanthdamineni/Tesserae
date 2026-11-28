import type { Request } from './types';
import { basename, goStr, multipartFields, secondsText } from './shared';

export function genGo(request: Request): string {
  const imports = new Set(['fmt', 'io', 'net/http']);
  const fields = multipartFields(request);

  if (fields.length) {
    imports.add('bytes');
    imports.add('mime/multipart');
    if (fields.some((f) => f.file !== undefined)) imports.add('os');
  } else if (request.body.kind === 'text') {
    imports.add('strings');
  } else if (request.body.kind === 'binary') {
    imports.add('os');
  }
  if (request.insecure) imports.add('crypto/tls');
  if (request.proxy) imports.add('net/url');
  if (request.timeoutMs !== undefined) imports.add('time');

  const lines: string[] = ['package main', '', 'import ('];
  for (const imp of [...imports].sort()) lines.push(`\t"${imp}"`);
  lines.push(')', '');
  lines.push('func main() {');

  if (fields.length) {
    lines.push('\tvar body bytes.Buffer');
    lines.push('\twriter := multipart.NewWriter(&body)');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(
          `\tif err := writer.WriteField(${goStr(field.name)}, ${goStr(field.value ?? '')}); err != nil {`,
        );
        lines.push('\t\tpanic(err)');
        lines.push('\t}');
      } else {
        const name = field.filename ?? basename(field.file);
        lines.push(`\tfile, err := os.Open(${goStr(field.file)})`);
        lines.push('\tif err != nil {');
        lines.push('\t\tpanic(err)');
        lines.push('\t}');
        lines.push('\tdefer file.Close()');
        lines.push(`\tpart, err := writer.CreateFormFile(${goStr(field.name)}, ${goStr(name)})`);
        lines.push('\tif err != nil {');
        lines.push('\t\tpanic(err)');
        lines.push('\t}');
        lines.push('\tif _, err := io.Copy(part, file); err != nil {');
        lines.push('\t\tpanic(err)');
        lines.push('\t}');
      }
    }
    lines.push('\tif err := writer.Close(); err != nil {');
    lines.push('\t\tpanic(err)');
    lines.push('\t}');
  }

  const bodyExpr =
    fields.length || request.body.kind === 'none'
      ? 'nil'
      : request.body.kind === 'text'
        ? 'strings.NewReader(body)'
        : 'file';

  if (request.body.kind === 'text' && !fields.length) {
    lines.push(`\tbody := ${goStr(request.body.content)}`);
  }
  if (request.body.kind === 'binary') {
    lines.push(`\tfile, err := os.Open(${goStr(request.body.file)})`);
    lines.push('\tif err != nil {');
    lines.push('\t\tpanic(err)');
    lines.push('\t}');
    lines.push('\tdefer file.Close()');
  }

  const reader = fields.length ? '&body' : bodyExpr;
  lines.push(
    `\treq, err := http.NewRequest(${goStr(request.method)}, ${goStr(request.url)}, ${reader})`,
  );
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  for (const header of request.headers) {
    lines.push(`\treq.Header.Set(${goStr(header.name)}, ${goStr(header.value)})`);
  }
  if (fields.length) lines.push('\treq.Header.Set("Content-Type", writer.FormDataContentType())');

  const clientBodies: string[] = [];
  if (request.timeoutMs !== undefined)
    clientBodies.push(`\t\tTimeout: ${secondsText(request.timeoutMs)} * time.Second,`);
  const transport: string[] = [];
  if (request.insecure)
    transport.push('\t\t\tTLSClientConfig: &tls.Config{InsecureSkipVerify: true},');
  if (request.proxy) {
    transport.push('\t\t\tProxy: http.ProxyURL(proxyURL),');
  }
  if (transport.length) {
    clientBodies.push('\t\tTransport: &http.Transport{');
    if (request.proxy) {
      lines.push('');
      lines.push(`\tproxyURL, err := url.Parse(${goStr(request.proxy)})`);
      lines.push('\tif err != nil {');
      lines.push('\t\tpanic(err)');
      lines.push('\t}');
    }
    for (const line of transport) clientBodies.push(line);
    clientBodies.push('\t\t},');
  }

  lines.push('');
  if (clientBodies.length) {
    lines.push('\tclient := &http.Client{');
    for (const line of clientBodies) lines.push(line);
    lines.push('\t}');
  } else {
    lines.push('\tclient := http.DefaultClient');
  }
  lines.push('');
  lines.push('\tresp, err := client.Do(req)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('\tdefer resp.Body.Close()');
  lines.push('');
  lines.push('\trespBody, err := io.ReadAll(resp.Body)');
  lines.push('\tif err != nil {');
  lines.push('\t\tpanic(err)');
  lines.push('\t}');
  lines.push('');
  lines.push('\tfmt.Println(string(respBody))');
  lines.push('}');
  return lines.join('\n');
}
