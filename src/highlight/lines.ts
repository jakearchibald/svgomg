/**
 * Turns a Prism token stream into per-line HTML that wraps like VS Code:
 * a wrapped line continues under the start of its content, not at the
 * gutter.
 *
 * Adapted from webdevs.firefox.com (lib/markdown/code-widths/indent-wrap.ts).
 * Each line is a two-column grid: the leading whitespace in `.indent`, the
 * rest in `.content`. Copying needs care, because grid cells copy as separate
 * lines. So `.indent` is unselectable, and the indent is mirrored inside
 * `.content` as a zero-size `.copy-indent`, which is what gets copied. See
 * the CSS in Code/styles.module.css.
 */

export interface TokenLike {
  type: string;
  alias?: string | string[];
  content: TokenStreamLike;
}
export type TokenStreamLike = string | TokenLike | (string | TokenLike)[];

interface Segment {
  text: string;
  /** Class attribute of each enclosing token, outermost first. */
  classes: string[];
}

/** Lines per `.chunk`, which uses content-visibility to skip off-screen work. */
export const CHUNK_SIZE = 200;

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function tokenClass(token: TokenLike): string {
  const aliases =
    token.alias === undefined
      ? []
      : Array.isArray(token.alias)
        ? token.alias
        : [token.alias];
  return ['token', token.type, ...aliases].join(' ');
}

function flatten(
  stream: TokenStreamLike,
  classes: string[],
  out: Segment[],
): void {
  if (typeof stream === 'string') {
    if (stream) out.push({ text: stream, classes });
    return;
  }
  if (Array.isArray(stream)) {
    for (const item of stream) flatten(item, classes, out);
    return;
  }
  flatten(stream.content, [...classes, tokenClass(stream)], out);
}

/** Splits segments into lines. Tokens spanning lines are split, keeping their classes. */
function splitLines(segments: Segment[]): Segment[][] {
  const lines: Segment[][] = [[]];
  for (const segment of segments) {
    const parts = segment.text.split('\n');
    parts.forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ text: part, classes: segment.classes });
    });
  }
  return lines;
}

/** Removes the leading whitespace from a line's segments, and returns it. */
function peelIndent(line: Segment[]): string {
  let indent = '';
  while (line.length > 0) {
    const first = line[0];
    const contentStart = first.text.search(/[^ \t]/);
    if (contentStart === -1) {
      indent += first.text;
      line.shift();
      continue;
    }
    indent += first.text.slice(0, contentStart);
    line[0] = { ...first, text: first.text.slice(contentStart) };
    break;
  }
  return indent;
}

function renderSegments(line: Segment[]): string {
  let html = '';
  let open: string[] = [];

  for (const { text, classes } of line) {
    // Keep enclosing spans open where adjacent segments share them.
    let common = 0;
    while (
      common < open.length &&
      common < classes.length &&
      open[common] === classes[common]
    ) {
      common++;
    }
    html += '</span>'.repeat(open.length - common);
    for (const className of classes.slice(common)) {
      html += `<span class="${className}">`;
    }
    open = classes;
    html += escape(text);
  }

  return html + '</span>'.repeat(open.length);
}

function renderLine(line: Segment[]): string {
  const indent = peelIndent(line);
  const copyIndent = indent
    ? `<span class="copy-indent">${escape(indent)}</span>`
    : '';
  return (
    `<span class="line"><span class="indent">${escape(indent)}</span>` +
    `<span class="content">${copyIndent}${renderSegments(line)}</span></span>`
  );
}

/**
 * Renders highlighted lines, grouped into chunks. Lines are joined without
 * newlines: each is a block, so a newline would render as a blank line.
 */
export function renderLines(stream: TokenStreamLike): string {
  const segments: Segment[] = [];
  flatten(stream, [], segments);
  const lines = splitLines(segments);

  let html = '';
  for (let i = 0; i < lines.length; i += CHUNK_SIZE) {
    const chunk = lines.slice(i, i + CHUNK_SIZE);
    html += `<div class="chunk" style="--lines:${chunk.length}">`;
    for (const line of chunk) html += renderLine(line);
    html += '</div>';
  }
  return html;
}
