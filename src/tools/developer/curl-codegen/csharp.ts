import type { Request } from './types';
import { basename, cLikeStr, getHeader, multipartFields } from './shared';

export function genCsharp(request: Request): string {
  const lines: string[] = ['using System;', 'using System.Net.Http;'];
  if (request.body.kind === 'text') lines.push('using System.Text;');
  const fields = multipartFields(request);
  if (fields.some((f) => f.file !== undefined) || request.body.kind === 'binary') {
    lines.push('using System.IO;');
  }
  lines.push(
    'using System.Threading.Tasks;',
    '',
    'class Program',
    '{',
    '    static async Task Main()',
    '    {',
  );
  lines.push('        using var client = new HttpClient();');
  lines.push(
    `        var request = new HttpRequestMessage(new HttpMethod(${cLikeStr(request.method)}), ${cLikeStr(request.url)});`,
  );

  const contentType = getHeader(request, 'content-type');
  const otherHeaders = request.headers.filter((h) => h.name.toLowerCase() !== 'content-type');
  for (const header of otherHeaders) {
    lines.push(
      `        request.Headers.TryAddWithoutValidation(${cLikeStr(header.name)}, ${cLikeStr(header.value)});`,
    );
  }

  if (fields.length) {
    lines.push('        var content = new MultipartFormDataContent();');
    for (const field of fields) {
      if (field.file === undefined) {
        lines.push(
          `        content.Add(new StringContent(${cLikeStr(field.value ?? '')}), ${cLikeStr(field.name)});`,
        );
      } else {
        const name = field.filename ?? basename(field.file);
        lines.push(
          `        content.Add(new ByteArrayContent(File.ReadAllBytes(${cLikeStr(field.file)})), ${cLikeStr(field.name)}, ${cLikeStr(name)});`,
        );
      }
    }
    lines.push('        request.Content = content;');
  } else if (request.body.kind === 'text') {
    const mediaType = contentType ?? 'text/plain';
    lines.push(
      `        request.Content = new StringContent(${cLikeStr(request.body.content)}, Encoding.UTF8, ${cLikeStr(mediaType)});`,
    );
  } else if (request.body.kind === 'binary') {
    lines.push(
      `        request.Content = new ByteArrayContent(File.ReadAllBytes(${cLikeStr(request.body.file)}));`,
    );
  }

  lines.push('');
  lines.push('        var response = await client.SendAsync(request);');
  lines.push('        Console.WriteLine(await response.Content.ReadAsStringAsync());');
  lines.push('    }');
  lines.push('}');
  return lines.join('\n');
}
