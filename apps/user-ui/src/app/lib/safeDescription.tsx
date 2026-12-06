import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { sanitizeDescription } from './productFormatting';

const allowedTags = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'ol', 'ul', 'li',
  'h1', 'h2', 'h3', 'blockquote', 'pre', 'code', 'a',
]);

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const decodeTextEntities = (value: string) => value.replace(
  /&(#x[\da-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/gi,
  (entity, name: string) => {
    const normalized = name.toLowerCase();
    if (normalized === 'nbsp') return '\u00a0';
    if (normalized === 'amp') return '&';
    if (normalized === 'lt') return '<';
    if (normalized === 'gt') return '>';
    if (normalized === 'quot') return '"';
    if (normalized === 'apos') return "'";
    const numeric = normalized.startsWith('#x')
      ? Number.parseInt(normalized.slice(2), 16)
      : Number.parseInt(normalized.slice(1), 10);
    return Number.isInteger(numeric) && numeric >= 0 && numeric <= 0x10ffff
      ? String.fromCodePoint(numeric)
      : entity;
  }
);

/** Keeps rich-text formatting while removing executable markup and unsafe links. */
export function safeDescriptionHtml(input: string): string {
  const source = input.slice(0, 100_000);
  const tokenPattern = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>/g;
  let output = '';
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(source))) {
    output += escapeHtml(decodeTextEntities(source.slice(cursor, match.index)));
    cursor = tokenPattern.lastIndex;
    const token = match[0];
    if (token.startsWith('<!--')) continue;

    const parsed = token.match(/^<\s*(\/?)\s*([a-zA-Z0-9]+)([^>]*)>$/);
    if (!parsed) {
      output += escapeHtml(token);
      continue;
    }

    const [, closing, rawName, attributes] = parsed;
    const name = rawName.toLowerCase();
    if (!allowedTags.has(name)) continue;
    if (closing) {
      if (name !== 'br') output += `</${name}>`;
      continue;
    }

    if (name === 'a') {
      const href = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
      const safeHref = href && /^(https?:|mailto:)/i.test(href) ? href : undefined;
      output += safeHref
        ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">`
        : '<a>';
    } else {
      output += name === 'br' ? '<br>' : `<${name}>`;
    }
  }

  output += escapeHtml(decodeTextEntities(source.slice(cursor)));
  return output;
}

export function SafeDescription({ html }: { html: string }): ReactNode {
  return <div className="product-description-rich"><ReactMarkdown rehypePlugins={[rehypeRaw, rehypeSanitize]}>{sanitizeDescription(html)}</ReactMarkdown></div>;
}
