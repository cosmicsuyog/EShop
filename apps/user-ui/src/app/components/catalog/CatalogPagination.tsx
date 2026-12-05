type CatalogPaginationProps = {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
};

export function CatalogPagination({ page, totalPages, onChange }: CatalogPaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="catalog-v2-pagination">
      {Array.from({ length: totalPages }, (_, index) => {
        const nextPage = index + 1;
        return (
          <button
            aria-current={page === nextPage ? 'page' : undefined}
            className={page === nextPage ? 'is-active' : undefined}
            key={nextPage}
            onClick={() => onChange(nextPage)}
            type="button"
          >
            {nextPage}
          </button>
        );
      })}
    </nav>
  );
}
