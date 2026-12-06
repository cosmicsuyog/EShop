export function formatPrice(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.max(0, value));
}

export function getDiscountPercent(price: number, mrp: number): number {
  if (!Number.isFinite(price) || !Number.isFinite(mrp) || mrp <= price || mrp <= 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function sanitizeDescription(input: string): string {
  return input
    .replace(/&nbsp;|&#160;|\u00a0/gi, ' ')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/\[(?:<[^>]*>|\d|\s|,)+\]/g, '')
    .replace(/\[(?:\d+\s*,\s*)*\d+\]/g, '')
    .replace(/([a-z])\r?\n(?=[a-z])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
