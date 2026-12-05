'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { authApi } from '../lib/authApi';
import { CatalogPagination } from '../components/catalog/CatalogPagination';
import { ProductSkeleton } from '../components/catalog/ProductSkeleton';
import ShopCard, { type ShopCardShop } from '../../shared/components/cards/shop-card';
import { countries, shopCategories } from '../utils/shopCatalog';

type ShopsResponse = { shops?: ShopCardShop[]; pagination?: { totalPages?: number } };
const LIMIT = 12;
const parseCsv = (value: string | null) => value?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];

function ShopsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hydrated = useRef(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isShopLoading, setIsShopLoading] = useState(false);
  const [shops, setShops] = useState<ShopCardShop[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (hydrated.current) return;
    setSelectedCategories(parseCsv(searchParams.get('categories')));
    setSelectedCountries(parseCsv(searchParams.get('countries')));
    const parsedPage = Number(searchParams.get('page'));
    setPage(Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1);
    hydrated.current = true;
    setIsHydrated(true);
  }, [searchParams]);

  useEffect(() => {
    if (!isHydrated) return;
    const params = new URLSearchParams();
    if (selectedCategories.length > 0) params.set('categories', selectedCategories.join(','));
    if (selectedCountries.length > 0) params.set('countries', selectedCountries.join(','));
    params.set('page', page.toString());
    params.set('limit', LIMIT.toString());
    router.replace(`/shops?${params.toString()}`, { scroll: false });
    let cancelled = false;
    const load = async () => {
      setIsShopLoading(true);
      try {
        const response = await authApi.get<ShopsResponse>(`/product/api/get-filtered-shops?${params.toString()}`);
        if (!cancelled) {
          setShops(response.data.shops ?? []);
          setTotalPages(Math.max(1, response.data.pagination?.totalPages ?? 1));
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Unable to load shops.', error);
          setShops([]);
          setTotalPages(1);
        }
      } finally {
        if (!cancelled) setIsShopLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [isHydrated, page, router, selectedCategories, selectedCountries]);

  const toggle = (values: string[], setter: (next: string[]) => void, value: string) => {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
    setPage(1);
  };

  return (
    <main className="store-shell catalog-v2-page">
      <div className="catalog-v2-inner">
        <header className="catalog-v2-header"><h1>All Shops</h1><div className="catalog-v2-breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">·</span><span>All Shops</span></div></header>
        <section className="catalog-v2-layout" aria-label="Shop filters and results">
          <aside className="catalog-v2-sidebar">
            <FilterGroup title="Categories" values={shopCategories.map((category) => ({ value: category.value, label: category.label }))} selected={selectedCategories} onToggle={(value) => toggle(selectedCategories, setSelectedCategories, value)} />
            <FilterGroup title="Countries" values={countries.map((country) => ({ value: country, label: country }))} selected={selectedCountries} onToggle={(value) => toggle(selectedCountries, setSelectedCountries, value)} />
          </aside>
          <div className="catalog-v2-results">
            {isShopLoading ? <ProductSkeleton /> : shops.length > 0 ? <div className="catalog-v2-grid shop-card-grid">{shops.map((shop) => <ShopCard key={shop.id} shop={shop} />)}</div> : <p className="catalog-message">No shops found!</p>}
            <CatalogPagination onChange={setPage} page={page} totalPages={totalPages} />
          </div>
        </section>
      </div>
    </main>
  );
}

export default function ShopsPage() {
  return <Suspense fallback={<main className="store-shell catalog-v2-page" />}><ShopsContent /></Suspense>;
}

function FilterGroup({ title, values, selected, onToggle }: { title: string; values: { value: string; label: string }[]; selected: string[]; onToggle: (value: string) => void }) {
  return <section className="catalog-v2-filter"><h2>{title}</h2><ul>{values.map((item) => <li key={item.value}><label><input checked={selected.includes(item.value)} onChange={() => onToggle(item.value)} type="checkbox" /><span>{item.label}</span></label></li>)}</ul></section>;
}
