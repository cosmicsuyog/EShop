import Link from 'next/link';

export default function SellerNotFound() {
  return (
    <main className="seller-not-found">
      <p className="catalog-eyebrow">SELLER CONSOLE</p>
      <h1>Page not found</h1>
      <p>The seller workspace page you requested does not exist.</p>
      <Link className="seller-primary-action" href="/dashboard">Back to dashboard</Link>
    </main>
  );
}
