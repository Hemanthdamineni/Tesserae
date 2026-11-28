import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './xml-to-csv.tool';

const run = async (text: string, options: Record<string, string | number | boolean> = {}) =>
  (await tool.run({ text, options })) as {
    output: string;
    language?: string;
    stats?: Record<string, string | number>;
  };

describe('xml-to-csv', async () => {
  it('flattens the first repeated element into rows with attributes as columns', async () => {
    expect(
      (
        await run(
          '<catalog><item id="1"><name>Ada</name><role>dev</role></item><item id="2"><name>Linus</name><role>ops</role></item></catalog>',
        )
      ).output,
    ).toBe('@id,name,role\n1,Ada,dev\n2,Linus,ops');
  });

  it('drops attribute columns when includeAttributes is false', async () => {
    expect(
      (
        await run(
          '<catalog><item id="1"><name>Ada</name></item><item id="2"><name>Linus</name></item></catalog>',
          {
            includeAttributes: false,
          },
        )
      ).output,
    ).toBe('name\nAda\nLinus');
  });

  it('uses a custom rowElement instead of the auto-detected one', async () => {
    const xml =
      '<root><tag>a</tag><tag>b</tag><entry><t>1</t></entry><entry><t>2</t></entry></root>';
    expect((await run(xml, { rowElement: 'entry' })).output).toBe('t\n1\n2');
    expect((await run(xml)).output).toBe('tag\na\nb');
  });

  it('accepts a rowElement that occurs only once', async () => {
    expect((await run('<root><item><a>1</a></item></root>', { rowElement: 'item' })).output).toBe(
      'a\n1',
    );
  });

  it('throws ToolError when nothing repeats and no rowElement is given', async () => {
    await expect(run('<root><a>1</a><b>2</b></root>')).rejects.toThrow(ToolError);
  });

  it('throws ToolError when the rowElement matches nothing', async () => {
    await expect(run('<root><a>1</a><a>2</a></root>', { rowElement: 'nope' })).rejects.toThrow(
      ToolError,
    );
  });

  it('throws ToolError on malformed XML', async () => {
    await expect(run('<root><a></root>')).rejects.toThrow(ToolError);
  });

  it('returns empty output for empty or whitespace-only input', async () => {
    expect((await run('')).output).toBe('');
    expect((await run('   \n ')).output).toBe('');
  });

  it('supports semicolon and tab delimiters', async () => {
    const xml = '<rows><row><a>1</a><b>2</b></row><row><a>3</a><b>4</b></row></rows>';
    expect((await run(xml, { delimiter: 'semicolon' })).output).toBe('a;b\n1;2\n3;4');
    expect((await run(xml, { delimiter: 'tab' })).output).toBe('a\tb\n1\t2\n3\t4');
  });

  it('unions columns across rows and leaves missing cells empty', async () => {
    expect((await run('<rows><row><a>1</a></row><row><b>2</b></row></rows>')).output).toBe(
      'a,b\n1,\n,2',
    );
  });

  it('joins repeated child elements with a bar', async () => {
    expect(
      (await run('<list><row><tag>a</tag><tag>b</tag></row><row><tag>c</tag></row></list>')).output,
    ).toBe('tag\na | b\nc');
  });

  it('collapses whitespace inside values', async () => {
    expect(
      (await run('<rows><row><v>\n  hello\n  world\n</v></row><row><v>x</v></row></rows>')).output,
    ).toBe('v\nhello world\nx');
  });

  it('quotes values containing the delimiter or quotes', async () => {
    expect(
      (await run('<rows><row><v>a,b</v><w>say "hi"</w></row><row><v>1</v><w>2</w></row></rows>'))
        .output,
    ).toBe('v,w\n"a,b","say ""hi"""\n1,2');
  });

  it('uses the row element name as the only column for bare text rows', async () => {
    expect((await run('<tags><tag>a</tag><tag>b</tag></tags>')).output).toBe('tag\na\nb');
  });

  it('reports csv output with row and column stats', async () => {
    const res = await run('<rows><row><a>1</a><b>2</b></row><row><a>3</a><b>4</b></row></rows>');
    expect(res.language).toBe('csv');
    expect(res.stats).toEqual({ rows: 2, columns: 2 });
  });
});
