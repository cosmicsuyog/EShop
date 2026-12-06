import { formatPrice, getDiscountPercent, sanitizeDescription } from './productFormatting';

describe('product formatting', () => {
  it('formats prices as whole INR amounts', () => {
    expect(formatPrice(15)).toBe('₹15');
  });

  it('calculates a discount percentage only when the MRP is higher', () => {
    expect(getDiscountPercent(75, 100)).toBe(25);
    expect(getDiscountPercent(100, 75)).toBe(0);
  });

  it('removes citation markers and joins hard line breaks inside words', () => {
    expect(sanitizeDescription('Pe\npsi [1, 2] is a drink.')).toBe('Pepsi is a drink.');
    expect(sanitizeDescription('Pepsi\nCola [1]')).toBe('Pepsi\nCola');
  });
  it('cleans rich-text citations and restores normal word wrapping', () => {
    expect(sanitizeDescription('A&nbsp;drink [<a href="https://example.com">1</a>,&nbsp;2]')).toBe('A drink');
    expect(sanitizeDescription('be<br>verage')).toBe('beverage');
  });
});
