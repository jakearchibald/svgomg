import { expect, test } from 'vitest';
import Prism from 'prismjs';
import { renderLines } from './lines';

const render = (source: string) =>
  renderLines(Prism.tokenize(source, Prism.languages.markup));

/** Text as it'd be copied: indent cells skipped, one line per .line. */
function copiedText(html: string): string {
  const lines = [
    ...html.matchAll(
      /<span class="line">(.*?)<\/span>(?=<span class="line">|<\/div>)/g,
    ),
  ];
  return lines
    .map(([, line]) =>
      line
        .replace(/^<span class="indent">[^<]*<\/span>/, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&'),
    )
    .join('\n');
}

test('copied text round-trips the source', () => {
  const source = [
    '<svg viewBox="0 0 10 10">',
    '  <!-- a',
    '    multi-line comment -->',
    '\t<path d="M0 0',
    '    L10 10" fill="red"/>',
    '',
    '  <style>.a { fill: #f00 }</style>',
    '</svg>',
  ].join('\n');
  expect(copiedText(render(source))).toBe(source);
});

test('indent is split into its own cell, and mirrored for copying', () => {
  const html = render('<g>\n    <path/>\n</g>');
  expect(html).toContain(
    '<span class="indent">    </span><span class="content"><span class="copy-indent">    </span><span class="token tag">',
  );
});

test('tokens spanning lines keep their classes on each line', () => {
  const html = render('<!-- one\n  two -->');
  const lines = html.split('<span class="line">').slice(1);
  expect(lines).toHaveLength(2);
  for (const line of lines) expect(line).toContain('class="token comment"');
});

test('lines are joined without newlines', () => {
  expect(render('<a/>\n<b/>')).not.toContain('\n');
});

test('HTML is escaped', () => {
  expect(render('<text>a &amp; b</text>')).not.toMatch(/<text>/);
});
