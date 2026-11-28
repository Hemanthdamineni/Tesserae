import type { Request } from './types';
import { MULTIPART_BOUNDARY, buildMultipart, cLikeStr, multipartFields, textBody } from './shared';

export function genJava(request: Request): string {
  const lines: string[] = [
    'import java.net.URI;',
    'import java.net.http.HttpClient;',
    'import java.net.http.HttpRequest;',
    'import java.net.http.HttpResponse;',
    '',
    'public class Main {',
    '    public static void main(String[] args) throws Exception {',
    '        HttpClient client = HttpClient.newHttpClient();',
  ];

  const fields = multipartFields(request);
  const isText = request.body.kind === 'text';
  const boundary = MULTIPART_BOUNDARY;
  let bodyExpr = 'HttpRequest.BodyPublishers.noBody()';

  if (fields.length) {
    const multipart = buildMultipart(boundary, fields);
    lines.push(`        String multipart = ${cLikeStr(multipart)};`);
    bodyExpr = 'HttpRequest.BodyPublishers.ofString(multipart)';
  } else if (isText) {
    bodyExpr = `HttpRequest.BodyPublishers.ofString(${cLikeStr(textBody(request))})`;
  } else if (request.body.kind === 'binary') {
    lines.push('        // TODO: replace with the real file bytes');
    bodyExpr = `HttpRequest.BodyPublishers.ofByteArray(java.nio.file.Files.readAllBytes(java.nio.file.Path.of(${cLikeStr(request.body.file)})))`;
  }

  lines.push('        HttpRequest request = HttpRequest.newBuilder()');
  lines.push(`            .uri(URI.create(${cLikeStr(request.url)}))`);
  for (const header of request.headers) {
    if (fields.length && header.name.toLowerCase() === 'content-type') continue;
    lines.push(`            .header(${cLikeStr(header.name)}, ${cLikeStr(header.value)})`);
  }
  if (fields.length) {
    lines.push(`            .header("Content-Type", "multipart/form-data; boundary=${boundary}")`);
  }
  lines.push(`            .method(${cLikeStr(request.method)}, ${bodyExpr})`);
  lines.push('            .build();');
  lines.push('');
  lines.push(
    '        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());',
  );
  lines.push('        System.out.println(response.body());');
  lines.push('    }');
  lines.push('}');
  return lines.join('\n');
}
