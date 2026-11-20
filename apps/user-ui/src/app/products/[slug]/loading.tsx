export default function LoadingProduct() {
  return (
    <main className="store-shell">
      <div className="detail-loading" role="status" aria-live="polite">
        <span className="catalog-eyebrow">PRODUCT DETAILS</span>
        <p>Loading product details…</p>
      </div>
    </main>
  );
}
