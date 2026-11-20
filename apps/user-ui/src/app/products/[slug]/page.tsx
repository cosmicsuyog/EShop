import Link from 'next/link';
import type { Metadata } from 'next';
import { StoreHeader } from '../../components/StoreHeader';
import { notFound } from 'next/navigation';
import ProductImages from '../../components/ProductImages';
import { ProductBuyControls as ProductPurchaseActions } from '../../components/ProductBuyControls';
import { ProductViewTracker } from '../../components/ProductViewTracker';
import { SafeDescription } from '../../lib/safeDescription';
import { formatPrice, getDiscountPercent } from '../../lib/productFormatting';

import { StarRating } from '../../components/ProductRatingBreakdown';
import { ProductReviews } from '../../components/ProductReviews';
import { findCategory } from '@packages/types/categories';
import { ArrowUpRight, Check, Store, ShieldCheck, MessageCircle } from 'lucide-react';

type ProductReview = {
  id: string;
  displayName?: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  createdAt: string;
  verifiedPurchase: boolean;
  helpfulCount?: number;
  viewerHasVoted?: boolean;
  userId?: string;
};

type Product = {
  isTestData?: boolean;
  id: string;
  images: ProductImage[];
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  short_description: string;
  detailed_description: string;
  video_url: string | null;
  tags: string[];
  brand: string | null;
  colors: string[];
  sizes: string[];
  stock: number;
  sale_price: number;
  regular_price: number;
  rattings: number;
  reviewCount?: number;
  ratingBreakdown?: { rating: number; count: number; percentage: number }[];
  reviews?: ProductReview[];
  highlights?: string[];
  attributes?: { key: string; value: string }[];
  warranty: string | null;
  shops?: {
    id?: string;
    name: string;
    bio: string | null;
    category: string;
    website: string | null;
    address: string | null;
    opening_hours: string | null;
    sellers: {
      id: string;
      name: string;
      createdAt: string;
    } | null;
  } | null;
};

type ProductImage = {
  url: string;
};

type ProductResponse = {
  success: true;
  product: Product;
};

type CatalogProductsResponse = {
  success: true;
  products: Product[];
};

type ReviewSummaryResponse = { items: ProductReview[]; summary: { average: number; count: number; distribution: number[] }; myReview?: ProductReview | null; viewerUserId?: string | null };

export const dynamic = 'force-dynamic';

const formatOpeningHours = (value: string | null) => {
  if (!value?.trim()) return 'Not specified';
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (/^mon\s*-?\s*fri$/i.test(normalized)) return 'Mon - Fri (times not specified)';
  return normalized;
};

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isProductImage = (value: unknown): value is ProductImage => {
  if (!value || typeof value !== 'object' || !('url' in value)) {
    return false;
  }
  if (typeof value.url !== 'string') {
    return false;
  }

  try {
    const url = new URL(value.url);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 &&
      url.username.length === 0 &&
      url.password.length === 0
    );
  } catch {
    return false;
  }
};

const isShop = (value: unknown): value is NonNullable<Product['shops']> => {
  if (!value || typeof value !== 'object') return false;
  const shop = value as Record<string, unknown>;
  const seller = shop.sellers;
  const validSeller = seller === null || (typeof seller === 'object' && seller !== null &&
    typeof (seller as Record<string, unknown>).id === 'string' &&
    typeof (seller as Record<string, unknown>).name === 'string' &&
    (typeof (seller as Record<string, unknown>).createdAt === 'string' ||
      (seller as Record<string, unknown>).createdAt instanceof Date));
  return typeof shop.name === 'string' && typeof shop.category === 'string' &&
    (typeof shop.bio === 'string' || shop.bio === null) &&
    (typeof shop.website === 'string' || shop.website === null) &&
    (typeof shop.address === 'string' || shop.address === null) &&
    (typeof shop.opening_hours === 'string' || shop.opening_hours === null) &&
    validSeller;
};

const isProduct = (value: unknown): value is Product => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const product = value as Record<string, unknown>;

  return (
    Array.isArray(product.images) &&
    product.images.every(isProductImage) &&
    typeof product.id === 'string' &&
    typeof product.slug === 'string' &&
    typeof product.title === 'string' &&
    typeof product.category === 'string' &&
    typeof product.subcategory === 'string' &&
    typeof product.short_description === 'string' &&
    typeof product.detailed_description === 'string' &&
    (typeof product.video_url === 'string' || product.video_url === null) &&
    isStringArray(product.tags) &&
    (typeof product.brand === 'string' || product.brand === null) &&
    isStringArray(product.colors) &&
    isStringArray(product.sizes) &&
    typeof product.stock === 'number' &&
    typeof product.sale_price === 'number' &&
    typeof product.regular_price === 'number' &&
    typeof product.rattings === 'number' &&
    (typeof product.warranty === 'string' || product.warranty === null) &&
    (product.shops === undefined || product.shops === null || isShop(product.shops))
  );
};

const isProductResponse = (value: unknown): value is ProductResponse =>
  Boolean(
    value &&
      typeof value === 'object' &&
      'success' in value &&
      value.success === true &&
      'product' in value &&
      isProduct(value.product)
  );

const isCatalogProductsResponse = (value: unknown): value is CatalogProductsResponse =>
  Boolean(
    value &&
      typeof value === 'object' &&
      'success' in value &&
      value.success === true &&
      Array.isArray((value as { products?: unknown }).products) &&
      (value as unknown as { products: unknown[] }).products.every(isProduct)
  );

async function loadProduct(slug: string): Promise<Product | null> {
  const gatewayUrl = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
  const endpoint = new URL(
    `/product/api/get-product/${encodeURIComponent(slug)}`,
    gatewayUrl
  );

  const response = await fetch(endpoint, { cache: 'no-store' });
  if (response.status === 404 || response.status === 400) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Gateway returned HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (!isProductResponse(payload)) {
    throw new Error('Gateway returned an invalid product response');
  }

  return payload.product;
}

async function loadRelatedProducts(product: Product): Promise<Product[]> {
  const gatewayUrl = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
  const endpoint = new URL('/product/api/get-filtered-products', gatewayUrl);
  endpoint.searchParams.set('categories', product.category);
  endpoint.searchParams.set('page', '1');
  endpoint.searchParams.set('limit', '8');

  try {
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!isCatalogProductsResponse(payload)) return [];
    return payload.products.filter((item) => item.id !== product.id).slice(0, 4);
  } catch {
    return [];
  }
}

async function loadInitialReviews(productId: string): Promise<ReviewSummaryResponse> {
  const gatewayUrl = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
  try {
    const response = await fetch(new URL(`/product/api/products/${productId}/reviews?sort=recent&page=1&limit=10`, gatewayUrl), { cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load reviews');
    return await response.json() as ReviewSummaryResponse;
  } catch {
    return { items: [], summary: { average: 0, count: 0, distribution: [0, 0, 0, 0, 0] }, myReview: null };
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  try {
    const product = await loadProduct(slug);
    if (!product) {
      return { title: 'Product not found | EShop' };
    }

    const image = product.images[0]?.url;
    return {
      ...(product.isTestData ? { robots: { index: false } } : {}),
      title: `${product.title} | EShop`,
      description: product.short_description,
      openGraph: {
        title: `${product.title} | EShop`,
        description: product.short_description,
        ...(image ? { images: [{ url: image, alt: product.title }] } : {}),
      },
      twitter: {
        card: 'summary_large_image',
        title: `${product.title} | EShop`,
        description: product.short_description,
        ...(image ? { images: [image] } : {}),
      },
    };
  } catch {
    return { title: 'EShop product' };
  }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let product: Product | null;

  try {
    product = await loadProduct(slug);
  } catch (error) {
    console.error('Unable to load the product details.', error);
    throw error;
  }

  if (!product) {
    notFound();
  }

  const relatedProducts = await loadRelatedProducts(product);
  const reviewData = await loadInitialReviews(product.id);
  const categoryDefinition = findCategory(product.category);
  const categoryName = categoryDefinition?.name ?? product.category;
  const subcategoryName = categoryDefinition?.subcategories.includes(product.subcategory)
    ? product.subcategory
    : product.subcategory;

  return (
    <main className="store-shell eshop-product-page">
      <StoreHeader />
      <ProductViewTracker productId={product.id} />

      <div className="product-page-container mx-auto max-w-6xl px-4 sm:px-6">
      <nav className="detail-breadcrumb" aria-label="Breadcrumb">
        <Link href="/products">All products</Link><span aria-hidden="true">/</span>
        <Link href={`/products?categories=${encodeURIComponent(categoryName)}`}>{categoryName}</Link>
        {subcategoryName && <><span aria-hidden="true">/</span><span>{subcategoryName}</span></>}
        <span aria-hidden="true">/</span><span aria-current="page">{product.title}</span>
      </nav>
      <article className="pdp-grid">
        <div className="pdp-gallery">
          <ProductImages fallbackLabel={product.category.slice(0, 1).toUpperCase()} images={product.images} title={product.title} variant="detail" />
        </div>
        <div className="pdp-info">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-normal">{product.title}</h1>
          {product.brand && <Link className="pdp-brand" href={`/products?brand=${encodeURIComponent(product.brand)}`}>Brand: {product.brand}</Link>}
          {reviewData.summary.count > 0 && <Link className="product-top-rating" href="#reviews"><StarRating value={reviewData.summary.average} count={reviewData.summary.count} size="md" /><span>({reviewData.summary.count})</span></Link>}
          <hr />
          <div className="pdp-price"><strong>{formatPrice(product.sale_price)}</strong>
            {product.regular_price > product.sale_price && <><del>M.R.P.: {formatPrice(product.regular_price)}</del><span className="product-discount-badge">-{getDiscountPercent(product.sale_price, product.regular_price)}%</span></>}
          </div>
          <p className="pdp-tax">Inclusive of all taxes</p>
          {!!product.highlights?.length && <section className="product-highlights"><h2>About this item</h2><ul>{product.highlights.map(highlight => <li key={highlight}><Check className="h-4 w-4" aria-hidden="true" /><span>{highlight}</span></li>)}</ul></section>}
          {product.short_description.trim().length >= 10 && <p className="pdp-short-description">{product.short_description}</p>}
          {!!product.tags.length && <div className="pdp-tags">{product.tags.map(tag => <Link key={tag} href={`/products?tag=${encodeURIComponent(tag)}`}>{tag}</Link>)}</div>}
        </div>
        <aside className="pdp-buy-column">
          <div className="pdp-buy-box lg:sticky lg:top-24 rounded-lg border p-4 space-y-3">
            <strong className="pdp-buy-price">{formatPrice(product.sale_price)}</strong><p className="pdp-tax">Inclusive of all taxes</p>
            <ProductPurchaseActions productId={product.id} productSlug={product.slug} stock={product.stock} />
            <p className="pdp-trust"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Secure transaction</p>
            {product.shops && <p className="pdp-trust"><Store className="h-4 w-4" aria-hidden="true" />Sold by {product.shops.id ? <Link href={`/shop/${product.shops.id}`}>{product.shops.name}</Link> : product.shops.name}</p>}
            {product.shops && <section className="pdp-seller" aria-labelledby="seller-profile-title">
              <div className="pdp-seller-heading"><span className="seller-profile-avatar" aria-hidden="true">{product.shops.name.slice(0, 1)}</span><div><h2 id="seller-profile-title">{product.shops.name}</h2>{product.shops.sellers && <p>Sold by {product.shops.sellers.name}</p>}</div></div>
              <dl>{product.shops.address && <div><dt>Location</dt><dd>{product.shops.address}</dd></div>}<div><dt>Hours</dt><dd>{formatOpeningHours(product.shops.opening_hours)}</dd></div>{product.shops.sellers?.createdAt && <div><dt>Member since</dt><dd>{new Date(product.shops.sellers.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })}</dd></div>}</dl>
              {product.shops.website && /^https?:\/\//i.test(product.shops.website) && <a href={product.shops.website} target="_blank" rel="noopener noreferrer">Visit seller website <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>}
              <button type="button" disabled title="Coming soon"><MessageCircle className="h-4 w-4" aria-hidden="true" />Chat with seller</button>
            </section>}
          </div>
        </aside>
      </article>
      <section className="product-long-details" aria-labelledby="product-details-title">
        <div className="product-long-details-copy"><h2 id="product-details-title">Product description</h2><SafeDescription html={product.detailed_description} /></div>
        <aside className="product-specifications" aria-label="Product specifications"><h3>Specifications</h3>
          {product.brand && <p><span>Brand</span><strong>{product.brand}</strong></p>}
          {product.attributes?.filter(attribute => attribute.value?.trim()).map(attribute => <p key={attribute.key}><span>{attribute.key}</span><strong>{attribute.value}</strong></p>)}
        </aside>
      </section>

      <ProductReviews productId={product.id} slug={product.slug} initialItems={reviewData.items} initialSummary={reviewData.summary} initialMyReview={reviewData.myReview} />

      {relatedProducts.length >= 2 && <section className="product-related-section" aria-labelledby="product-related-title">
          <div className="product-related-heading">
            <div>
              <h2 id="product-related-title">You may also like</h2>
            </div>
            <Link href="/products">Browse all products</Link>
          </div>
          {relatedProducts.length >= 2 ? <div className="product-related-grid">
            {relatedProducts.map((related) => (
              <Link className="product-related-card" href={`/product/${encodeURIComponent(related.slug)}`} key={related.id}>
                <div className="product-related-image">
                  <ProductImages
                    fallbackLabel={related.category.slice(0, 1).toUpperCase()}
                    images={related.images}
                    title={related.title}
                    variant="card"
                  />
                </div>
                <p>{related.category}</p>
                <h3>{related.title}</h3>
                <StarRating
                  value={related.rattings}
                  count={related.reviewCount ?? related.reviews?.length ?? 0}
                />
                <strong>{formatPrice(related.sale_price)}</strong>
              </Link>
            ))}
          </div> : null}
      </section>}

      <footer className="store-footer">
        <span>EShop</span>
        <Link href="/">Continue shopping</Link>
      </footer>
      </div>
    </main>
  );
}
