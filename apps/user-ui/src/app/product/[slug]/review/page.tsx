import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import ReviewForm from './ReviewForm';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

async function loadReviewData(slug: string) {
  const gateway = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
  const headers = { cookie: (await cookies()).toString() };
  const productResponse = await fetch(new URL(`/product/api/get-product/${encodeURIComponent(slug)}`, gateway), { headers, cache: 'no-store' });
  if (productResponse.status === 404 || productResponse.status === 400) return null;
  if (!productResponse.ok) throw new Error('Unable to load product.');
  const payload = await productResponse.json() as { product?: { id: string; title: string; images?: { url: string }[] } };
  if (!payload.product?.id || !payload.product.title) return null;
  const reviewResponse = await fetch(new URL(`/product/api/products/${payload.product.id}/reviews`, gateway), { headers, cache: 'no-store' });
  const reviewPayload = reviewResponse.ok ? await reviewResponse.json() as { myReview?: unknown } : {};
  return { product: { ...payload.product, image: payload.product.images?.[0]?.url ?? '' }, myReview: reviewPayload.myReview ?? null };
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Write a review | EShop', robots: { index: false, follow: false } };
}

export default async function ReviewPage({ params }: Props) {
  const { slug } = await params;
  const data = await loadReviewData(slug);
  if (!data) notFound();
  return (
    <main className="review-page store-shell">
      <div className="review-page-wrap">
        <Link className="review-back-link" href={`/product/${encodeURIComponent(slug)}`}><ArrowLeft aria-hidden="true" /> Back to product</Link>
        <section className="review-card">
          <header className="review-product-header">
            {data.product.image ? <Image src={data.product.image} alt="" width={64} height={64} /> : <div className="review-product-placeholder" aria-hidden="true" />}
            <div><h1>How was the item?</h1><p className="review-product-title" title={data.product.title}>{data.product.title}</p></div>
          </header>
          <ReviewForm slug={slug} productId={data.product.id} existingReview={data.myReview} />
        </section>
      </div>
    </main>
  );
}
