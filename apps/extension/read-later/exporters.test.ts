import { describe, expect, it, vi } from 'vitest';
import { copyExport, exporters, jsonExporter, markdownExporter } from './exporters';
import type { ReadLaterItem } from './read-later-list';

const SAVED_AT = Date.UTC(2026, 9, 6, 12, 0, 0);

function item(url: string, title: string): ReadLaterItem {
  return { url, title, savedAt: SAVED_AT };
}

const items = [item('https://example.com/a', 'First'), item('https://example.com/b', 'Second')];

describe('markdownExporter', () => {
  it('writes one link per line', () => {
    expect(markdownExporter.toText(items)).toBe(
      '- [First](https://example.com/a)\n- [Second](https://example.com/b)\n',
    );
  });

  it('gives empty text for an empty list', () => {
    expect(markdownExporter.toText([])).toBe('');
  });

  it.each([
    ['brackets', 'a [b] c](x)', String.raw`a \[b\] c\](x)`],
    ['backslashes', String.raw`end\ `, String.raw`end\\`],
    ['code and emphasis marks', '`a` *b* _c_ ~d~', String.raw`\`a\` \*b\* \_c\_ \~d\~`],
    ['HTML and entities', '<b> &amp;', String.raw`\<b\> \&amp;`],
    ['line breaks', 'one\n\ntwo\tthree', 'one two three'],
  ])('escapes %s in titles', (_name, title, expected) => {
    expect(markdownExporter.toText([item('https://example.com/', title)])).toBe(
      `- [${expected}](https://example.com/)\n`,
    );
  });

  it.each([
    ['https://example.com/a_(b)', 'https://example.com/a_%28b%29'],
    ['https://example.com/a b<c>', 'https://example.com/a%20b%3Cc%3E'],
    [String.raw`https://example.com/?q=a\b`, 'https://example.com/?q=a%5Cb'],
    ['https://example.com/?a=1&b=%20', 'https://example.com/?a=1&b=%20'],
    ['https://example.com/?a=1&copy;=2', 'https://example.com/?a=1&amp;copy;=2'],
  ])('keeps the link whole for %s', (url, expected) => {
    expect(markdownExporter.toText([item(url, 'Page')])).toBe(`- [Page](${expected})\n`);
  });

  it('uses the URL as the link text when the title is blank', () => {
    expect(markdownExporter.toText([item('https://example.com/', '  ')])).toBe(
      '- [https://example.com/](https://example.com/)\n',
    );
  });
});

describe('jsonExporter', () => {
  it('writes every field and reads back unchanged', () => {
    const odd = [item('https://example.com/?q="x"', 'Quote " and \\ and\nnewline')];
    expect(JSON.parse(jsonExporter.toText(odd))).toEqual(odd);
    expect(jsonExporter.toText([item('https://example.com/a', 'First')])).toBe(
      `[
  {
    "url": "https://example.com/a",
    "title": "First",
    "savedAt": ${SAVED_AT}
  }
]
`,
    );
  });

  it('writes an empty array for an empty list', () => {
    expect(jsonExporter.toText([])).toBe('[]\n');
  });
});

describe('copyExport', () => {
  it.each(exporters)('puts the $label text on the clipboard', async (exporter) => {
    const writeText = vi.fn(async (_text: string) => {});
    await copyExport(exporter, items, { writeText });
    expect(writeText).toHaveBeenCalledExactlyOnceWith(exporter.toText(items));
  });
});
