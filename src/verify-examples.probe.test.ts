import { describe, it } from 'vitest';
import harTool from './tools/developer/har-inspector.tool';
import kmlTool from './tools/data/kml-inspector.tool';

function tableShape(result: unknown): string {
  const r = result as { kind?: string; table?: { headers?: string[]; rows?: string[][] } };
  if (r?.kind !== 'table') return `non-table result: ${JSON.stringify(result).slice(0, 300)}`;
  return [
    `headers=${JSON.stringify(r.table?.headers ?? [])}`,
    ...((r.table?.rows ?? []) as string[][]).map((row) => `  | ${row.join(' | ')}`),
  ].join('\n');
}

describe('meta examples vs actual tool behavior', () => {
  it('har-inspector examples', () => {
    for (const ex of harTool.meta.examples ?? []) {
      console.log(`\n=== HAR: ${ex.title} ===`);
      try {
        console.log(tableShape(harTool.run({ text: ex.input ?? '', options: {} })));
      } catch (err) {
        console.log(`THREW: ${(err as Error).message}`);
      }
    }
  });

  it('kml-inspector examples', () => {
    for (const ex of kmlTool.meta.examples ?? []) {
      console.log(`\n=== KML: ${ex.title} ===`);
      try {
        console.log(tableShape(kmlTool.run({ text: ex.input ?? '', options: {} })));
      } catch (err) {
        console.log(`THREW: ${(err as Error).message}`);
      }
    }
  });

  it('kml coordinate range checks (claimed by example title)', () => {
    const cases: Array<[string, string]> = [
      ['lat 95 (example)', '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Point><coordinates>-73.99,95.0,0</coordinates></Point></Placemark></kml>'],
      ['lat -95', '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Point><coordinates>-73.99,-95.0,0</coordinates></Point></Placemark></kml>'],
      ['lon 200', '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Point><coordinates>200.0,40.7,0</coordinates></Point></Placemark></kml>'],
      ['valid edge lat 90', '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Point><coordinates>-73.99,90.0,0</coordinates></Point></Placemark></kml>'],
    ];
    for (const [label, kml] of cases) {
      try {
        const r = kmlTool.run({ text: kml, options: {} }) as { table?: { rows?: string[][] } };
        const summary = (r.table?.rows ?? []).map((row) => row.join('=')).join('; ');
        console.log(`${label}: OK -> ${summary}`);
      } catch (err) {
        console.log(`${label}: THREW -> ${(err as Error).message}`);
      }
    }
  });

  it('har status handling (claimed by example title)', () => {
    const mkHar = (status: number, statusText: string): string =>
      JSON.stringify({
        log: {
          version: '1.2',
          creator: { name: 'browser', version: '130.0' },
          pages: [],
          entries: [
            {
              startedDateTime: '2026-11-08T12:00:01Z',
              time: 400,
              request: { method: 'GET', url: 'https://example.com/x', httpVersion: 'HTTP/1.1', headers: [], queryString: [], cookies: [], headersSize: 90, bodySize: 0 },
              response: { status, statusText, httpVersion: 'HTTP/1.1', headers: [], cookies: [], content: { size: 40, mimeType: 'text/html' }, redirectURL: '', headersSize: 100, bodySize: 40 },
              cache: {},
              timings: { blocked: 5, dns: 10, connect: 25, send: 1, wait: 300, receive: 59 },
            },
          ],
        },
      });
    for (const [label, , text] of [
      ['200 OK', 200, mkHar(200, 'OK')],
      ['404', 404, mkHar(404, 'Not Found')],
      ['500', 500, mkHar(500, 'Server Error')],
      ['status 0 (no response)', 0, mkHar(0, '')],
    ] as Array<[string, number, string]>) {
      try {
        const r = harTool.run({ text, options: {} }) as { table?: { rows?: string[][] } };
        const summary = (r.table?.rows ?? []).map((row) => row.join('=')).join('; ');
        console.log(`${label}: OK -> ${summary}`);
      } catch (err) {
        console.log(`${label}: THREW -> ${(err as Error).message}`);
      }
    }
  });
});
