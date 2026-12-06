import { priceCheckout } from './pricing';

const first = {
  productId: 'a', sellerId: 'sellerA', stripeAccountId: 'acct_A',
  title: 'First', quantity: 2, stock: 5, salePrice: 12.5,
};
const second = {
  productId: 'b', sellerId: 'sellerB', stripeAccountId: 'acct_B',
  title: 'Second', quantity: 1, stock: 2, salePrice: 10,
};

describe('multi-seller checkout pricing', () => {
  it('uses integer cents and splits totals by seller', () => {
    const price = priceCheckout([first, second]);
    expect(price).toMatchObject({ subtotalCents: 3500, discountCents: 0, totalCents: 3500 });
    expect(price.sellers.map((seller) => seller.amountCents)).toEqual([2500, 1000]);
  });

  it('applies a coupon only to its seller and deducts the configured platform fee', () => {
    const price = priceCheckout([first, second], {
      sellerId: 'sellerA', discountType: 'percentage', discountValue: 20, discountCode: 'SAVE20',
    }, 500);
    expect(price).toMatchObject({ subtotalCents: 3500, discountCents: 500, totalCents: 3000, platformFeeCents: 150 });
    expect(price.sellers.map((seller) => seller.amountCents)).toEqual([1900, 950]);
  });

  it('caps a flat discount and rejects unavailable stock', () => {
    const price = priceCheckout([first, second], {
      sellerId: 'sellerA', discountType: 'flat', discountValue: 100, discountCode: 'BIG',
    });
    expect(price.totalCents).toBe(1001);
    expect(() => priceCheckout([{ ...first, stock: 1 }])).toThrow('no longer available');
  });

  it('rejects a coupon for a seller absent from the cart', () => {
    expect(() => priceCheckout([first], {
      sellerId: 'sellerB', discountType: 'percentage', discountValue: 10, discountCode: 'OTHER',
    })).toThrow('does not apply');
  });
});
