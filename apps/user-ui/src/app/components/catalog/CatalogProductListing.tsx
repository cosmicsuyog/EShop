'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ProductCardTools } from '../ProductCardTools';
import ProductImages from '../ProductImages';
import { ProductQuickAdd } from '../ProductQuickAdd';
import { StoreHeader } from '../StoreHeader';
import { CatalogPagination } from './CatalogPagination';
import { ProductSkeleton } from './ProductSkeleton';
import { getCategoryNames } from '@packages/types/categories';

export type CatalogProduct = {
  id: string;
  slug: string;
  title: string;
  category?: string;
  subcategory?: string;
  short_description?: string;
  images?: { url: string }[];
  stock: number;
  sale_price: number;
  regular_price?: number;
  shopId?: string;
  rattings?: number;
  ratingAverage?: number;
  ratingCount?: number;
  colors?: string[];
  sizes?: string[];
};

type CategoriesResponse = { categories?: string[] };
type ProductsResponse = { products?: CatalogProduct[]; pagination?: { total?: number; totalPages?: number } };

const LIMIT = 12;
const PRICE_MAX = 5000;
const COLORS = [
  ['black', '#000000'], ['red', '#ef4444'], ['green', '#22c55e'],
  ['blue', '#2563eb'], ['yellow', '#facc15'], ['magenta', '#d946ef'], ['cyan', '#22d3ee'],
] as const;
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const parseCsv = (value: string | null) => value?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
const parseRange = (value: string | null): [number, number] => {
  const parts = value?.split(',').map(Number) ?? [];
  return parts.length === 2 && parts.every((part) => Number.isFinite(part))
    ? [Math.max(0, parts[0]), Math.max(0, parts[1])]
    : [0, PRICE_MAX];
};

function buildQuery(priceRange: [number, number], categories: string[], colors: string[], sizes: string[], searchTerm: string, page: number) {
  const params = new URLSearchParams();
  params.set('priceRange', priceRange.join(','));
  if (categories.length > 0) params.set('categories', categories.join(','));
  if (colors.length > 0) params.set('colors', colors.join(','));
  if (sizes.length > 0) params.set('sizes', sizes.join(','));
  if (searchTerm) params.set('q', searchTerm);
  params.set('page', page.toString());
  params.set('limit', LIMIT.toString());
  return params;
}

export function ProductCard({ product }: { product: CatalogProduct }) {
  const category = product.category ?? 'Uncategorized';
  const images = product.images ?? [];
  const rating = typeof product.ratingAverage === 'number'
    ? product.ratingAverage
    : typeof product.rattings === 'number' ? product.rattings : 0;
  return (
    <article className="product-card">
      <div className="product-card-art">
        <ProductCardTools productId={product.id} slug={product.slug} title={product.title} />
        <Link aria-label={`View ${product.title}`} className="product-card-link" href={`/product/${encodeURIComponent(product.slug)}`}>
          <ProductImages fallbackLabel={category.slice(0, 1).toUpperCase()} images={images} title={product.title} variant="card" />
        </Link>
      </div>
      <Link className="product-card-link" href={`/product/${encodeURIComponent(product.slug)}`}>
        <div className="product-card-content">
          <p className="product-category">{category}{product.subcategory ? ` / ${product.subcategory}` : ''}</p>
          <h3>{product.title}</h3>
          <p className="product-description">{product.short_description ?? 'Thoughtful finds from EShop sellers.'}</p>
          <div className="product-card-footer">
            <strong>{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(product.sale_price)}</strong>
            {rating > 0 ? <span className="product-rating"><Star aria-hidden="true" className="product-rating-icon is-filled" /> {rating.toFixed(1)}</span> : null}
          </div>
        </div>
      </Link>
      <div className="product-card-actions"><ProductQuickAdd productId={product.id} productSlug={product.slug} stock={product.stock} /></div>
    </article>
  );
}

export function CatalogProductListing({ endpoint, title }: { endpoint: '/product/api/get-filtered-products' | '/product/api/get-filtered-offers'; title: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isHydrated, setIsHydrated] = useState(false);
  const [isProductLoading, setIsProductLoading] = useState(false);
  const [priceRange, setPriceRange] = useState<[number, number]>([0, PRICE_MAX]);
  const [tempPriceRange, setTempPriceRange] = useState<[number, number]>([0, PRICE_MAX]);
  const searchTerm = searchParams.get('q')?.trim().slice(0, 100) ?? '';
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [totalPages, setTotalPages] = useState(1);

  const { data: categoryData, isLoading: categoriesLoading } = useQuery({
    queryKey: ['catalog-categories'],
    queryFn: async () => {
      const gatewayUrl = process.env.NEXT_PUBLIC_API_GATEWAY_URL ?? 'http://localhost:8000';
      const response = await fetch(new URL('/product/api/get-categories', gatewayUrl), { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load catalog categories.');
      return await response.json() as CategoriesResponse;
    },
    staleTime: 1000 * 60 * 30,
  });
  const categories = useMemo(() => categoryData?.categories?.length ? categoryData.categories : getCategoryNames(), [categoryData]);

  useEffect(() => {
    const range = parseRange(searchParams.get('priceRange'));
    setPriceRange(range);
    setTempPriceRange(range);
    setSelectedCategories(parseCsv(searchParams.get('categories')));
    setSelectedColors(parseCsv(searchParams.get('colors')));
    setSelectedSizes(parseCsv(searchParams.get('sizes')));
    const parsedPage = Number(searchParams.get('page'));
    setPage(Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1);
    setIsHydrated(true);
  }, [searchParams]);

  useEffect(() => {
    if (!isHydrated) return;
    const params = buildQuery(priceRange, selectedCategories, selectedColors, selectedSizes, searchTerm, page);
    router.replace(`${endpoint.endsWith('offers') ? '/offers' : '/products'}?${params.toString()}`, { scroll: false });
    let cancelled = false;
    const load = async () => {
      setIsProductLoading(true);
      try {
        const requestEndpoint = searchTerm && endpoint === '/product/api/get-filtered-products'
          ? '/product/api/products'
          : endpoint;
        const requestParams = new URLSearchParams(params);
        if (requestEndpoint === '/product/api/products') {
          requestParams.delete('priceRange');
          requestParams.delete('categories');
          requestParams.delete('colors');
          requestParams.delete('sizes');
        }
        const gatewayUrl = process.env.NEXT_PUBLIC_API_GATEWAY_URL ?? 'http://localhost:8000';
        const response = await fetch(
          new URL(`${requestEndpoint}?${requestParams.toString()}`, gatewayUrl),
          { credentials: 'include' },
        );
        if (!response.ok) throw new Error(`Catalog request failed with HTTP ${response.status}.`);
        const data = await response.json() as ProductsResponse;
        if (!cancelled) {
          const publicProducts = data.products ?? [];
          const filteredProducts = requestEndpoint === '/product/api/products'
            ? publicProducts.filter((product) => {
              const hasCategory = selectedCategories.length === 0 || selectedCategories.includes(product.category ?? '');
              const hasColor = selectedColors.length === 0 || product.colors?.some((color) => selectedColors.includes(color.toLowerCase()));
              const hasSize = selectedSizes.length === 0 || product.sizes?.some((size) => selectedSizes.includes(size));
              return hasCategory && hasColor && hasSize && product.sale_price >= priceRange[0] && product.sale_price <= priceRange[1];
            })
            : publicProducts;
          setProducts(filteredProducts);
          setTotalPages(Math.max(1, data.pagination?.totalPages ?? 1));
        }
      } catch (error) {
        if (!cancelled) {
          console.error(`Unable to load ${title.toLowerCase()}.`, error);
          setProducts([]);
          setTotalPages(1);
        }
      } finally {
        if (!cancelled) setIsProductLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [endpoint, isHydrated, page, priceRange, router, searchTerm, selectedCategories, selectedColors, selectedSizes, title]);

  const toggle = (values: string[], setter: (next: string[]) => void, value: string) => {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
    setPage(1);
  };

  const clearFilters = () => {
    setPriceRange([0, PRICE_MAX]);
    setTempPriceRange([0, PRICE_MAX]);
    setSelectedCategories([]);
    setSelectedColors([]);
    setSelectedSizes([]);
    setPage(1);
  };

  const visibleTitle = searchTerm ? `Search results for “${searchTerm}”` : title;

  return (
    <main className="store-shell catalog-v2-page">
      <StoreHeader />
      <div className="catalog-v2-inner">
        <header className="catalog-v2-header">
          <h1>{visibleTitle}</h1>
          <div className="catalog-v2-breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">·</span><span>{visibleTitle}</span></div>
        </header>
        <section className="catalog-v2-layout" aria-label={`${visibleTitle} filters and results`}>
          <aside className="catalog-v2-sidebar">
            <div className="catalog-v2-filter-heading"><h2>Filter products</h2><button type="button" onClick={clearFilters}>Clear</button></div>
            <section><h2>Price range</h2><div className="catalog-v2-range"><div className="catalog-v2-range-track" /><input aria-label="Minimum price" max={PRICE_MAX} min={0} onChange={(event) => setTempPriceRange([Math.min(Number(event.target.value), tempPriceRange[1]), tempPriceRange[1]])} type="range" value={tempPriceRange[0]} /><input aria-label="Maximum price" max={PRICE_MAX} min={0} onChange={(event) => setTempPriceRange([tempPriceRange[0], Math.max(Number(event.target.value), tempPriceRange[0])])} type="range" value={tempPriceRange[1]} /></div><div className="catalog-v2-range-values"><span>₹{tempPriceRange[0].toLocaleString('en-IN')}</span><span>₹{tempPriceRange[1].toLocaleString('en-IN')}</span></div><button className="catalog-v2-apply" onClick={() => { setPriceRange(tempPriceRange); setPage(1); }} type="button">Apply price</button></section>
            <FilterSection title="Categories" loading={categoriesLoading} values={categories} selected={selectedCategories} onToggle={(value) => toggle(selectedCategories, setSelectedCategories, value)} />
            <FilterSection title="Filter by color" values={COLORS.map(([label]) => label)} selected={selectedColors} onToggle={(value) => toggle(selectedColors, setSelectedColors, value)} swatches={COLORS} />
            <FilterSection title="Filter by size" values={SIZES} selected={selectedSizes} onToggle={(value) => toggle(selectedSizes, setSelectedSizes, value)} />
          </aside>
          <div className={`catalog-v2-results${searchTerm ? ' is-search-results' : ''}`}>
            {searchTerm ? <p className="catalog-v2-result-summary">Matching items for <strong>“{searchTerm}”</strong></p> : null}
            {isProductLoading ? <ProductSkeleton /> : products.length > 0 ? <div className="catalog-v2-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <p className="catalog-message">No products found!</p>}
            <CatalogPagination onChange={setPage} page={page} totalPages={totalPages} />
          </div>
        </section>
      </div>
    </main>
  );
}

function FilterSection({ title, values, selected, onToggle, loading, swatches }: { title: string; values: readonly string[]; selected: string[]; onToggle: (value: string) => void; loading?: boolean; swatches?: readonly (readonly [string, string])[] }) {
  return <section className="catalog-v2-filter"><h2>{title}</h2>{loading ? <p>Loading…</p> : <ul>{values.map((value) => <li key={value}><label><input checked={selected.includes(value)} onChange={() => onToggle(value)} type="checkbox" />{swatches ? <span className="catalog-v2-swatch" style={{ backgroundColor: swatches.find(([label]) => label === value)?.[1] }} /> : null}<span>{value}</span></label></li>)}</ul>}</section>;
}

export default CatalogProductListing;
