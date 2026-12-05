'use client';

import { Star } from 'lucide-react';

type RatingBucket = {
  rating: number;
  count: number;
  percentage: number;
};

export type StarRatingProps = {
  value: number;
  count: number;
  size?: 'sm' | 'md' | 'lg';
};

const roundedRating = (value: number) => Math.max(0, Math.min(5, Math.round(value * 2) / 2));

export function StarRating({ value, count, size = 'sm' }: StarRatingProps) {
  if (count === 0) return null;
  const rating = roundedRating(value);
  return (
    <span className={`product-rating-stars product-rating-stars-${size}`} aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(0, Math.min(1, rating - index));
        return <span className="product-rating-star-stack" key={index}><Star aria-hidden="true" className="product-rating-star" /><span className="product-rating-star-fill" style={{ width: `${fill * 100}%` }}><Star aria-hidden="true" className="product-rating-star is-filled" /></span></span>;
      })}
    </span>
  );
}

type ProductRatingBreakdownProps = {
  rating: number;
  reviewCount?: number;
  breakdown?: RatingBucket[];
};

export function ProductRatingBreakdown({
  rating,
  reviewCount = 0,
  breakdown = [],
}: ProductRatingBreakdownProps) {
  const hasBreakdown = reviewCount > 0 && breakdown.some((item) => item.count > 0);
  const sortedBreakdown = [5, 4, 3, 2, 1].map(
    (value) => breakdown.find((item) => item.rating === value) ?? {
      rating: value,
      count: 0,
      percentage: 0,
    },
  );

  const rounded = roundedRating(rating);
  return (
    <div className="product-rating-popover-wrap">
      <button
        className="product-rating product-rating-trigger"
        type="button"
        aria-label={reviewCount > 0 ? `${rounded} out of 5 stars. Show rating breakdown.` : 'No ratings yet.'}
      >
        <StarRating value={rating} count={reviewCount} />
        {reviewCount === 0 && <span>No ratings yet</span>}
        {reviewCount > 0 && <strong>{rounded.toFixed(1)}</strong>}
      </button>
      <div className="product-rating-popover" role="dialog" aria-label="Rating breakdown">
        <div className="product-rating-popover-heading">
          <strong>{reviewCount > 0 ? <><StarRating value={rating} count={reviewCount} /> {rounded.toFixed(1)} out of 5</> : 'No ratings yet'}</strong>
          <span>{reviewCount > 0 ? `${reviewCount.toLocaleString()} customer ratings` : 'Be the first to rate this product'}</span>
        </div>
        {hasBreakdown ? (
          <div className="product-rating-bars">
            {sortedBreakdown.map((item) => (
              <div className="product-rating-bar-row" key={item.rating}>
                <span>{item.rating} star</span>
                <div className="product-rating-bar" aria-hidden="true">
                  <i style={{ width: `${Math.max(0, Math.min(100, item.percentage))}%` }} />
                </div>
                <span>{Math.round(item.percentage)}%</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="product-rating-empty">Rating percentages will appear after verified customer reviews are submitted.</p>
        )}
      </div>
    </div>
  );
}
