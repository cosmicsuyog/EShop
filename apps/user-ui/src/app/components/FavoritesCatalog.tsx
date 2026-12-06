'use client';

import Link from 'next/link';
import { Heart, Star } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ProductImages from './ProductImages';
import { ProductCardTools } from './ProductCardTools';
import { ProductQuickAdd } from './ProductQuickAdd';

type FavoriteProduct = {
  id: string;
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  short_description: string;
  images: { url: string }[];
  stock: number;
  sale_price: number;
  regular_price: number;
  rattings: number;
};

const isFavoriteProduct = (value: unknown): value is FavoriteProduct => {
  if (!value || typeof value !== 'object') return false;
  const product = value as Record<string, unknown>;
  return typeof product.id === 'string' && typeof product.slug === 'string' &&
    typeof product.title === 'string' && typeof product.category === 'string' &&
    typeof product.subcategory === 'string' && typeof product.short_description === 'string' &&
    Array.isArray(product.images) && product.images.every((image) =>
      !!image && typeof image === 'object' && 'url' in image && typeof image.url === 'string'
    ) && typeof product.stock === 'number' && typeof product.sale_price === 'number' &&
    typeof product.regular_price === 'number' && typeof product.rattings === 'number';
};

function getSavedSlugs() {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem('eshop:favorites') ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((slug): slug is string => typeof slug === 'string') : [];
  } catch {
    return [];
  }
}

export function FavoritesCatalog() {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [products, setProducts] = useState<FavoriteProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const syncSlugs = useCallback(() => setSlugs(getSavedSlugs()), []);

  useEffect(() => {
    syncSlugs();
    window.addEventListener('storage', syncSlugs);
    window.addEventListener('eshop:favorites-changed', syncSlugs);
    return () => {
      window.removeEventListener('storage', syncSlugs);
      window.removeEventListener('eshop:favorites-changed', syncSlugs);
    };
  }, [syncSlugs]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError(false);
      try {
        const gateway = process.env.NEXT_PUBLIC_API_GATEWAY_URL ?? 'http://localhost:8000';
        const endpoint = new URL('/product/api/products', gateway);
        endpoint.searchParams.set('limit', '100');
        endpoint.searchParams.set('page', '1');
        const firstResponse = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
        if (!firstResponse.ok) throw new Error(`Catalog request failed: ${firstResponse.status}`);
        const firstPayload: unknown = await firstResponse.json();
        if (!firstPayload || typeof firstPayload !== 'object' || !('success' in firstPayload) ||
            firstPayload.success !== true || !('products' in firstPayload) || !Array.isArray(firstPayload.products) ||
            !('pagination' in firstPayload) || !firstPayload.pagination || typeof firstPayload.pagination !== 'object' ||
            !('totalPages' in firstPayload.pagination) || typeof firstPayload.pagination.totalPages !== 'number') {
          throw new Error('Invalid catalog response');
        }
        const allProducts = [...firstPayload.products];
        const totalPages = Math.min(firstPayload.pagination.totalPages, 1000);
        for (let page = 2; page <= totalPages; page += 1) {
          endpoint.searchParams.set('page', String(page));
          const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
          if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`);
          const payload: unknown = await response.json();
          if (!payload || typeof payload !== 'object' || !('success' in payload) ||
              payload.success !== true || !('products' in payload) || !Array.isArray(payload.products)) {
            throw new Error('Invalid catalog response');
          }
          allProducts.push(...payload.products);
        }
        setProducts(allProducts.filter(isFavoriteProduct));
      } catch (cause) {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, []);

  const favorites = useMemo(() => {
    const bySlug = new Map(products.map((product) => [product.slug, product]));
    return slugs.map((slug) => bySlug.get(slug)).filter((product): product is FavoriteProduct => !!product);
  }, [products, slugs]);

  return (
    <section className="favorites-content" aria-labelledby="favorites-title">
      <div className="favorites-heading">
        <div>
          <p className="catalog-eyebrow">YOUR SAVED FINDS</p>
          <h1 id="favorites-title">Favorites</h1>
          <p>Products you have saved for later.</p>
        </div>
        {!loading && <span className="catalog-count">{slugs.length} {slugs.length === 1 ? 'item' : 'items'}</span>}
      </div>

      {loading ? (
        <p className="favorites-state" role="status">Loading your favorites…</p>
      ) : slugs.length === 0 ? (
        <div className="favorites-empty">
          <Heart className="favorites-empty-icon" aria-hidden="true" />
          <h2>No favorites yet</h2>
          <p>Tap the heart on a product to save it here.</p>
          <Link className="hero-primary-link" href="/#catalog">Browse products</Link>
        </div>
      ) : error ? (
        <div className="favorites-state" role="alert">
          <p>We couldn’t load the product catalog. Your saved favorites are still on this device.</p>
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
        </div>
      ) : favorites.length === 0 ? (
        <div className="favorites-empty">
          <h2>Saved products are unavailable</h2>
          <p>They may have been removed from the catalog.</p>
          <Link className="hero-primary-link" href="/#catalog">Browse products</Link>
        </div>
      ) : (
        <div className="catalog-grid favorites-grid">
          {favorites.map((product) => (
            <article className="product-card" key={product.slug}>
              <div className="product-card-art">
                <ProductCardTools productId={product.id} slug={product.slug} title={product.title} />
                <Link className="product-card-link" href={`/product/${encodeURIComponent(product.slug)}`} aria-label={`View ${product.title}`}>
                  <ProductImages fallbackLabel={product.category.slice(0, 1).toUpperCase()} images={product.images} title={product.title} variant="card" />
                  {product.stock > 0 ? <span className="product-stock">In stock</span> : <span className="product-stock is-sold-out">Sold out</span>}
                </Link>
              </div>
              <div className="product-card-content">
                <p className="product-category">{product.category} / {product.subcategory}</p>
                <h2>{product.title}</h2>
                <p className="product-description">{product.short_description}</p>
                <div className="product-card-footer">
                  <strong>${product.sale_price.toFixed(2)}</strong>
                  {product.regular_price > product.sale_price && <del>${product.regular_price.toFixed(2)}</del>}
                  <span className="product-rating" aria-label={`Rating ${product.rattings}`}><Star aria-hidden="true" className="product-rating-icon is-filled" /> {product.rattings.toFixed(1)}</span>
                </div>
              </div>
              <div className="product-card-actions">
                <ProductQuickAdd productId={product.id} productSlug={product.slug} stock={product.stock} />
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
