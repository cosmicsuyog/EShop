/** Remove citation artefacts and unsafe markup before product copy is persisted. */
export const sanitizeDescription = (value: string): string =>
  value
    .replace(/\[(?:\s*\d+\s*,?)+\s*\]/g, '')
    .replace(/([A-Za-z])\s*\n\s*([A-Za-z])/g, '$1$2')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\r?\n[ \t]*/g, '\n')
    .trim();

export const markdownToPlainText = (value: string): string =>
  sanitizeDescription(value)
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
