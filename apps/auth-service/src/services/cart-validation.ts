import { AppError } from '@packages/error-handler/index.js';

export class CartError extends AppError {
  constructor(public readonly code: string, message: string, status = 400, public readonly maxAllowed?: number) {
    super(message, status);
  }
}

export function validateCartQuantity(quantity: number, stock: number, otherQuantity: number) {
  if (stock <= 0) throw new CartError('OUT_OF_STOCK', 'This product is out of stock.', 400, 0);
  const maxAllowed = Math.max(0, Math.min(stock, 10) - otherQuantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > maxAllowed) {
    throw new CartError('EXCEEDS_STOCK', 'Requested quantity exceeds available stock.', 400, maxAllowed);
  }
}

/** Null and omitted variants share one stable database key. */
export function normalizeVariantId(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) {
    throw new CartError('INVALID_VARIANT', 'Variant ID is invalid.');
  }
  return value;
}
