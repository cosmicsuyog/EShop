import Link from 'next/link';
export default function NotFound() { return <main className="review-page store-shell"><div className="review-card"><h1>Product not found</h1><p>We couldn’t find the product you wanted to review.</p><Link href="/">Back to products</Link></div></main>; }
