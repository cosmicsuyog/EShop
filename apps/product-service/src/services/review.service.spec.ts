import { assertReviewOwner, calculateRatingSummary } from './review.service.js';

describe('calculateRatingSummary', () => {
  it('calculates an average and five-to-one distribution', () => {
    expect(calculateRatingSummary([5, 5, 4, 2])).toEqual({
      average: 4,
      count: 4,
      distribution: [0, 1, 0, 1, 2],
    });
  });

  it('returns an empty summary for products without reviews', () => {
    expect(calculateRatingSummary([])).toEqual({ average: 0, count: 0, distribution: [0, 0, 0, 0, 0] });
  });
});

describe('review ownership', () => {
  it('rejects another user from editing or deleting a review', () => {
    expect(() => assertReviewOwner('user-a', 'user-b')).toThrow('own review');
    expect(() => assertReviewOwner('user-a', 'user-a')).not.toThrow();
  });
});
