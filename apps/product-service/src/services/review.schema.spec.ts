import { reviewInputSchema } from '@packages/types/review.schema.js';

describe('reviewInputSchema', () => {
  it('accepts a valid review with an image list', () => {
    expect(reviewInputSchema.parse({ rating: 5, title: 'Great product', body: 'This is a useful product.', displayName: 'Suyog', images: [] }).images).toEqual([]);
  });

  it('rejects short titles and bodies', () => {
    expect(reviewInputSchema.safeParse({ rating: 5, title: 'No', body: 'short', displayName: 'Suyog', images: [] }).success).toBe(false);
  });
});
