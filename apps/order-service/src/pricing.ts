import { ValidationError } from '@packages/error-handler/index.js';

export type CheckoutProduct = {
  productId: string;
  sellerId: string;
  stripeAccountId: string;
  title: string;
  quantity: number;
  stock: number;
  salePrice: number;
};

export type CheckoutCoupon = {
  sellerId: string;
  discountType: string;
  discountValue: number;
  discountCode: string;
};

export const priceCheckout = (products: CheckoutProduct[], coupon?: CheckoutCoupon | null, platformFeeBps = 0) => {
  if (!Number.isSafeInteger(platformFeeBps) || platformFeeBps < 0 || platformFeeBps >= 10000) {
    throw new ValidationError('Platform fee configuration is invalid.');
  }
  if (products.length === 0) throw new ValidationError('Your cart is empty.');
  const lines = products.map((product) => {
    if (!Number.isSafeInteger(product.quantity) || product.quantity < 1 || product.quantity > product.stock) {
      throw new ValidationError(`${product.title} is no longer available in that quantity.`);
    }
    const unitPriceCents = Math.round(product.salePrice * 100);
    if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 1) {
      throw new ValidationError(`${product.title} has an invalid price.`);
    }
    return { ...product, unitPriceCents, subtotalCents: unitPriceCents * product.quantity, discountCents: 0 };
  });
  const subtotalCents = lines.reduce((sum, line) => sum + line.subtotalCents, 0);
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents < 1) throw new ValidationError('Cart total is invalid.');

  if (coupon) {
    const eligible = lines.filter((line) => line.sellerId === coupon.sellerId);
    const eligibleTotal = eligible.reduce((sum, line) => sum + line.subtotalCents, 0);
    if (eligibleTotal < 1) throw new ValidationError('This discount code does not apply to your cart.');
    let discountCents: number;
    if (coupon.discountType === 'percentage' && coupon.discountValue > 0 && coupon.discountValue <= 100) {
      discountCents = Math.round(eligibleTotal * coupon.discountValue / 100);
    } else if (coupon.discountType === 'flat' && coupon.discountValue > 0) {
      discountCents = Math.min(eligibleTotal - 1, Math.round(coupon.discountValue * 100));
    } else {
      throw new ValidationError('This discount code is invalid.');
    }
    // Allocate cents deterministically; Stripe receives one amount per order line.
    let remaining = discountCents;
    eligible.forEach((line, index) => {
      const share = index === eligible.length - 1
        ? remaining
        : Math.min(remaining, Math.floor(discountCents * line.subtotalCents / eligibleTotal));
      line.discountCents = share;
      remaining -= share;
    });
  }
  const discountCents = lines.reduce((sum, line) => sum + line.discountCents, 0);
  const totalCents = subtotalCents - discountCents;
  if (!Number.isSafeInteger(totalCents) || totalCents < 1) throw new ValidationError('Discount exceeds the order amount.');
  const sellers = new Map<string, { sellerId: string; stripeAccountId: string; amountCents: number }>();
  for (const line of lines) {
    const entry = sellers.get(line.sellerId) ?? { sellerId: line.sellerId, stripeAccountId: line.stripeAccountId, amountCents: 0 };
    entry.amountCents += line.subtotalCents - line.discountCents;
    sellers.set(line.sellerId, entry);
  }
  const payouts = [...sellers.values()].map((seller) => ({
    ...seller,
    amountCents: seller.amountCents - Math.floor(seller.amountCents * platformFeeBps / 10000),
  }));
  const platformFeeCents = totalCents - payouts.reduce((sum, seller) => sum + seller.amountCents, 0);
  return { lines, sellers: payouts, subtotalCents, discountCents, totalCents, platformFeeCents };
};
