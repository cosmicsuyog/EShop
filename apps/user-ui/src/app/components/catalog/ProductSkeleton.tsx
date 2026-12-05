export function ProductSkeleton() {
  return (
    <div className="catalog-v2-skeleton-grid" aria-label="Loading products" role="status">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="catalog-v2-skeleton-card" key={index}>
          <div className="catalog-v2-skeleton-image" />
          <div className="catalog-v2-skeleton-line catalog-v2-skeleton-line-short" />
          <div className="catalog-v2-skeleton-line" />
          <div className="catalog-v2-skeleton-line catalog-v2-skeleton-line-medium" />
        </div>
      ))}
    </div>
  );
}
