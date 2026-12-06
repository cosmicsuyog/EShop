import Link from 'next/link';
import { ArrowRight, Star } from 'lucide-react';
import { StoreHeader } from './components/StoreHeader';
import { getCategoryNames, getSubcategoryNames } from '@packages/types/categories';
import ProductImages from './components/ProductImages';
import { ProductQuickAdd } from './components/ProductQuickAdd';
import { ProductCardTools } from './components/ProductCardTools';
import HomepageDiscoverySections from './components/HomepageDiscoverySections';
import { DynamicHeroBanner } from './components/DynamicHeroBanner';

type CatalogProduct = {
  id: string;
  shopId?: string;
  images: ProductImage[];
  slug: string;
  title: string;
  category: string;
  subcategory: string;
  short_description: string;
  brand: string | null;
  stock: number;
  sale_price: number;
  regular_price: number;
  rattings: number;
};

type ProductImage = {
  url: string;
};

type CatalogResponse = {
  success: true;
  products: CatalogProduct[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type CategoriesResponse = {
  success: true;
  categories: string[];
};

type SubcategoriesResponse = {
  success: true;
  subcategories: string[];
};

type CatalogSearchParams = {
  category?: string | string[];
  subcategory?: string | string[];
  page?: string | string[];
  q?: string | string[];
};

type CatalogResult = {
  products: CatalogProduct[];
  pagination: CatalogResponse['pagination'] | null;
  error: boolean;
};

const PAGE_SIZE = 12;

export const dynamic = 'force-dynamic';

const isCatalogProduct = (value: unknown): value is CatalogProduct => {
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
    (typeof product.brand === 'string' || product.brand === null) &&
    typeof product.stock === 'number' &&
    typeof product.sale_price === 'number' &&
    typeof product.regular_price === 'number' &&
    typeof product.rattings === 'number'
  );
};

const isPositiveSafeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

const isNonNegativeSafeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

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

const isCatalogResponse = (value: unknown): value is CatalogResponse =>
  Boolean(
    value &&
      typeof value === 'object' &&
      'success' in value &&
      value.success === true &&
      'products' in value &&
      Array.isArray(value.products) &&
      value.products.every(isCatalogProduct) &&
      'pagination' in value &&
      typeof value.pagination === 'object' &&
      value.pagination !== null &&
      'page' in value.pagination &&
      isPositiveSafeInteger(value.pagination.page) &&
      'total' in value.pagination &&
      isNonNegativeSafeInteger(value.pagination.total) &&
      'totalPages' in value.pagination &&
      isNonNegativeSafeInteger(value.pagination.totalPages)
  );

const isCategoriesResponse = (value: unknown): value is CategoriesResponse =>
  Boolean(
    value &&
      typeof value === 'object' &&
      'success' in value &&
      value.success === true &&
      'categories' in value &&
      Array.isArray(value.categories) &&
      value.categories.every((category) => typeof category === 'string')
  );

const isSubcategoriesResponse = (
  value: unknown
): value is SubcategoriesResponse =>
  Boolean(
    value &&
      typeof value === 'object' &&
      'success' in value &&
      value.success === true &&
      'subcategories' in value &&
      Array.isArray(value.subcategories) &&
      value.subcategories.every(
        (subcategory) => typeof subcategory === 'string'
      )
  );

const formatPrice = (price: number) =>
  new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);

const catalogHref = ({
  page,
  category,
  subcategory,
  searchTerm,
}: {
  page?: number;
  category?: string;
  subcategory?: string;
  searchTerm?: string;
}) => {
  const search = new URLSearchParams();
  if (page) {
    search.set('page', String(page));
  }
  if (category) {
    search.set('category', category);
  }
  if (subcategory) {
    search.set('subcategory', subcategory);
  }
  if (searchTerm) {
    search.set('q', searchTerm);
  }
  const query = search.toString();
  return query ? `/?${query}` : '/';
};

async function loadCatalog(
  category: string | undefined,
  subcategory: string | undefined,
  searchTerm: string | undefined,
  page: number
): Promise<CatalogResult> {
  try {
    const gatewayUrl = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
    const endpoint = new URL('/product/api/get-filtered-products', gatewayUrl);
    endpoint.searchParams.set('page', String(page));
    endpoint.searchParams.set('limit', String(PAGE_SIZE));
    if (category) {
      endpoint.searchParams.set('category', category);
    }
    if (subcategory) {
      endpoint.searchParams.set('subcategory', subcategory);
    }
    if (searchTerm) {
      endpoint.searchParams.set('q', searchTerm);
    }
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Gateway returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!isCatalogResponse(payload)) {
      throw new Error('Gateway returned an invalid product catalog response');
    }

    return {
      products: payload.products,
      pagination: payload.pagination,
      error: false,
    };
  } catch (error) {
    console.error('Unable to load the product catalog.', error);
    return { products: [], pagination: null, error: true };
  }
}

async function loadCategories(): Promise<{
  categories: string[];
  error: boolean;
}> {
  try {
    const gatewayUrl = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
    const endpoint = new URL('/product/api/categories', gatewayUrl);
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Gateway returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!isCategoriesResponse(payload)) {
      throw new Error('Gateway returned an invalid categories response');
    }

    return { categories: payload.categories, error: false };
  } catch (error) {
    console.error('Unable to load product categories.', error);
    return { categories: getCategoryNames(), error: true };
  }
}

async function loadSubcategories(category: string | undefined): Promise<{
  subcategories: string[];
  error: boolean;
}> {
  if (!category) {
    return { subcategories: [], error: false };
  }

  try {
    const gatewayUrl = process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
    const endpoint = new URL('/product/api/subcategories', gatewayUrl);
    endpoint.searchParams.set('category', category);
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Gateway returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!isSubcategoriesResponse(payload)) {
      throw new Error('Gateway returned an invalid subcategories response');
    }

    return { subcategories: payload.subcategories, error: false };
  } catch (error) {
    console.error('Unable to load product subcategories.', error);
    return { subcategories: getSubcategoryNames(category), error: true };
  }
}

export default async function Index({
  searchParams,
}: {
  searchParams: Promise<CatalogSearchParams>;
}) {
  const params = await searchParams;
  const categoryParam = params.category;
  const invalidCategory =
    categoryParam !== undefined &&
    (typeof categoryParam !== 'string' ||
      categoryParam.trim().length === 0 ||
      categoryParam.length > 100);
  const selectedCategory =
    typeof categoryParam === 'string' && !invalidCategory
      ? categoryParam.trim()
      : undefined;
  const subcategoryParam = params.subcategory;
  const invalidSubcategory =
    subcategoryParam !== undefined &&
    (typeof subcategoryParam !== 'string' ||
      subcategoryParam.trim().length === 0 ||
      subcategoryParam.length > 100 ||
      !selectedCategory);
  const selectedSubcategory =
    typeof subcategoryParam === 'string' && !invalidSubcategory
      ? subcategoryParam.trim()
      : undefined;
  const searchParam = params.q;
  const invalidSearch =
    searchParam !== undefined &&
    (typeof searchParam !== 'string' || searchParam.length > 100);
  const searchTerm =
    typeof searchParam === 'string' && !invalidSearch
      ? searchParam.trim() || undefined
      : undefined;
  const pageParam = params.page;
  const page =
    typeof pageParam === 'string' && /^[1-9]\d*$/.test(pageParam)
      ? Number(pageParam)
      : undefined;
  const invalidPage =
    pageParam !== undefined &&
    (page === undefined ||
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger((page - 1) * PAGE_SIZE));
  const currentPage = page && !invalidPage ? page : 1;
  const catalogPromise =
    invalidCategory || invalidSubcategory || invalidPage || invalidSearch
      ? Promise.resolve({
          products: [],
          pagination: null,
          error: false,
        })
      : loadCatalog(
          selectedCategory,
          selectedSubcategory,
          searchTerm,
          currentPage
        );
  const [
    { products, pagination, error },
    { categories, error: categoriesError },
    { subcategories, error: subcategoriesError },
  ] = await Promise.all([
    catalogPromise,
    loadCategories(),
    loadSubcategories(selectedCategory),
  ]);
  const categoryCounts = categories
    .map((category) => ({
      name: category,
      count: products.filter((product) => product.category === category).length,
    }))
    .filter(({ count }) => count > 0);
  const shopCount = new Set(
    products.map((product) => product.shopId).filter(Boolean)
  ).size;

  return (
    <main className="store-shell">
      <StoreHeader
        initialCategories={categories}
        searchTerm={searchTerm ?? ''}
      />

      <section className="catalog-hero" aria-labelledby="catalog-title">
        <div className="catalog-hero-copy">
          <p className="catalog-eyebrow">A MARKETPLACE FOR EVERYDAY FINDS</p>
          <h1 id="catalog-title">
            Find something <span>worth keeping.</span>
          </h1>
          <p className="catalog-lede">
            Browse products from EShop sellers, then keep your picks
            in a cart that stays with your account.
          </p>
          <div className="catalog-hero-actions">
            <a className="hero-primary-link" href="#catalog">
              Explore the collection <ArrowRight aria-hidden="true" className="catalog-inline-icon" />
            </a>
            <a
              className="hero-secondary-link"
              href={`${process.env.NEXT_PUBLIC_SELLER_SERVER_URI ?? process.env.NEXT_PUBLIC_SELLER_UI_URL ?? 'http://localhost:3001'}/signup`}
            >
              Open your shop
            </a>
          </div>
          <div className="catalog-hero-meta" aria-label="Marketplace summary">
            <span>
              <strong>{pagination?.total ?? 0}</strong>{' '}
              {searchTerm || selectedCategory ? 'matching products' : 'products in the catalog'}
            </span>
            <span>
              <strong>{categories.length}</strong>{' '}
              {categories.length === 1 ? 'department' : 'departments'}
            </span>
            <span>
              <strong>{shopCount}</strong>{' '}
              {shopCount === 1 ? 'shop' : 'shops'}
            </span>
          </div>
        </div>
        <aside className="catalog-hero-visual" aria-label="A featured product from the live catalog">
          <DynamicHeroBanner />
          <div className="hero-visual-glow" />
          {products[0] ? (
            <article className="hero-feature-card">
              <Link
                className="hero-feature-image"
                href={`/product/${encodeURIComponent(products[0].slug)}`}
                aria-label={`View ${products[0].title}`}
              >
                <ProductImages
                  fallbackLabel={products[0].category.slice(0, 1).toUpperCase()}
                  images={products[0].images}
                  title={products[0].title}
                  variant="card"
                />
              </Link>
              <div className="hero-feature-content">
                <p>Fresh from the catalog</p>
                <h2>
                  <Link href={`/product/${encodeURIComponent(products[0].slug)}`}>
                    {products[0].title}
                  </Link>
                </h2>
                <strong>₹{formatPrice(products[0].sale_price)}</strong>
              </div>
            </article>
          ) : (
            <div className="hero-empty-art" aria-hidden="true">
              <span className="hero-empty-shape hero-empty-shape-one" />
              <span className="hero-empty-shape hero-empty-shape-two" />
              <span className="hero-empty-copy">The good stuff<br />starts here.</span>
            </div>
          )}
          <span className="hero-float-note">Thoughtful finds, everyday.</span>
        </aside>
      </section>

      <section className="catalog-section" id="catalog" aria-labelledby="products-title">
        <div className="catalog-section-heading">
          <div>
            <p className="catalog-eyebrow">SHOP THE COLLECTION</p>
            <h2 id="products-title">
              {searchTerm
                ? `Search results for "${searchTerm}"`
                : selectedCategory
                ? `${selectedCategory} products`
                : 'Featured products'}
            </h2>
          </div>
          {!error && pagination && (
            <span className="catalog-count">
              {pagination.total} {pagination.total === 1 ? 'item' : 'items'}
            </span>
          )}
        </div>
        {searchTerm && (
          <p className="catalog-active-search">
            Showing matches for <strong>“{searchTerm}”</strong>{' '}
            <Link href={catalogHref({ category: selectedCategory, subcategory: selectedSubcategory })}>
              Clear search
            </Link>
          </p>
        )}

        <div className="catalog-market-layout">
          <aside className="catalog-department-sidebar" aria-label="Product departments">
            <p className="catalog-sidebar-title">Departments</p>
            <nav className="catalog-sidebar-links" aria-label="Department filters">
              <a
                className={!selectedCategory ? 'is-active' : undefined}
                href={catalogHref({ searchTerm })}
                aria-current={selectedCategory ? undefined : 'page'}
              >
                <span>All products</span>
                <b>{pagination?.total ?? products.length}</b>
              </a>
              {categoryCounts.map(({ name, count }) => (
                <a
                  className={selectedCategory === name ? 'is-active' : undefined}
                  href={catalogHref({ category: name, searchTerm })}
                  aria-current={selectedCategory === name ? 'page' : undefined}
                  key={name}
                >
                  <span>{name}</span>
                  <b>{count}</b>
                </a>
              ))}
            </nav>
            <div className="catalog-sidebar-quick">
              <p className="catalog-sidebar-title">Quick filters</p>
              <label><input type="checkbox" disabled /> In stock only</label>
              <label><input type="checkbox" disabled /> On sale now</label>
            </div>
          </aside>
          <div className="catalog-market-results">
        <nav className="category-nav catalog-mobile-category-nav" aria-label="Product categories">
          <a
            className={`category-filter${selectedCategory ? '' : ' is-active'}`}
            href={catalogHref({ searchTerm })}
            aria-current={selectedCategory ? undefined : 'page'}
          >
            All products
          </a>
          {categories.map((category) => (
            <a
              className={`category-filter${
                selectedCategory === category ? ' is-active' : ''
              }`}
              href={catalogHref({ category, searchTerm })}
              aria-current={selectedCategory === category ? 'page' : undefined}
              key={category}
            >
              {category}
            </a>
          ))}
        </nav>

        {categoriesError && (
          <p className="category-warning" role="status">
            Category filters are temporarily unavailable.
          </p>
        )}

        {selectedCategory && (
          <nav
            className="category-nav subcategory-nav"
            aria-label="Product subcategories"
          >
            <a
              className={`category-filter${
                selectedSubcategory ? '' : ' is-active'
              }`}
              href={catalogHref({
                category: selectedCategory,
                searchTerm,
              })}
              aria-current={selectedSubcategory ? undefined : 'page'}
            >
              All {selectedCategory}
            </a>
            {subcategories.map((subcategory) => (
              <a
                className={`category-filter${
                  selectedSubcategory === subcategory ? ' is-active' : ''
                }`}
                href={catalogHref({
                  category: selectedCategory,
                  subcategory,
                  searchTerm,
                })}
                aria-current={
                  selectedSubcategory === subcategory ? 'page' : undefined
                }
                key={subcategory}
              >
                {subcategory}
              </a>
            ))}
          </nav>
        )}

        {subcategoriesError && selectedCategory && (
          <p className="category-warning" role="status">
            Subcategory filters are temporarily unavailable.
          </p>
        )}

        {invalidCategory ||
        invalidSubcategory ||
        invalidPage ||
        invalidSearch ? (
          <div className="catalog-message" role="alert">
            <h3>Invalid catalog filter</h3>
            <p>
              {invalidSearch
                ? 'Search terms must be no more than 100 characters.'
                : invalidPage
                ? 'Choose a valid positive page number.'
                : invalidCategory
                ? 'Choose a category from the available filters.'
                : 'Choose a subcategory within a selected category.'}
            </p>
          </div>
        ) : error ? (
          <div className="catalog-message" role="status">
            <h3>Catalog temporarily unavailable</h3>
            <p>
              We could not reach the product catalog. Please try again in a
              little while.
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="catalog-message" role="status">
            <h3>
              {searchTerm
                ? `No products matched "${searchTerm}".`
                : selectedCategory
                ? `No products found in ${selectedCategory}.`
                : 'No products available yet'}
            </h3>
            <p>
              {searchTerm
                ? 'Try another search term or clear your search to see more products.'
                : 'There are no products to show right now. Check back soon.'}
            </p>
          </div>
        ) : (
          <div className="catalog-grid">
            {products.map((product) => (
                <article className="product-card" key={product.slug}>
                  <Link
                    className="product-card-link"
                    href={`/product/${encodeURIComponent(product.slug)}`}
                  >
                  <div className="product-card-art">
                    <ProductCardTools productId={product.id} slug={product.slug} title={product.title} />
                    <ProductImages
                      fallbackLabel={product.category.slice(0, 1).toUpperCase()}
                      images={product.images}
                      title={product.title}
                      variant="card"
                    />
                    {product.stock > 0 ? (
                      <span className="product-stock">In stock</span>
                    ) : (
                      <span className="product-stock product-stock-empty">
                        Sold out
                      </span>
                    )}
                    {product.regular_price > product.sale_price && (
                      <span className="product-discount">
                        {Math.round((1 - product.sale_price / product.regular_price) * 100)}% off
                      </span>
                    )}
                  </div>
                  <div className="product-card-content">
                    <p className="product-category">
                      {product.category} <span>/</span> {product.subcategory}
                    </p>
                    <h3>{product.title}</h3>
                    <p className="product-description">
                      {product.short_description}
                    </p>
                    <div className="product-card-footer">
                      <div className="product-prices">
                        <strong>₹{formatPrice(product.sale_price)}</strong>
                        {product.regular_price > product.sale_price && (
                          <del>₹{formatPrice(product.regular_price)}</del>
                        )}
                      </div>
                      <span className="product-rating" aria-label={`${product.rattings} out of 5 stars`}>
                        <Star aria-hidden="true" className="product-rating-icon is-filled" /> {product.rattings.toFixed(1)}
                      </span>
                    </div>
                    {product.brand && (
                      <p className="product-brand">{product.brand}</p>
                    )}
                  </div>
                  </Link>
                  <div className="product-card-actions">
                    <ProductQuickAdd
                      productId={product.id}
                      productSlug={product.slug}
                      stock={product.stock}
                    />
                  </div>
                </article>
            ))}
          </div>
        )}

        {!error && pagination && pagination.totalPages > 0 && (
          <nav className="catalog-pagination" aria-label="Catalog pages">
            {currentPage > 1 ? (
              <Link
                className="pagination-link"
                href={catalogHref({
                  page: currentPage - 1,
                  category: selectedCategory,
                  subcategory: selectedSubcategory,
                  searchTerm,
                })}
                rel="prev"
              >
                Previous
              </Link>
            ) : (
              <span
                className="pagination-link is-disabled"
                aria-disabled="true"
              >
                Previous
              </span>
            )}
            <span className="pagination-status" aria-live="polite">
              Page {currentPage} of {pagination.totalPages}
            </span>
            {currentPage < pagination.totalPages ? (
              <Link
                className="pagination-link"
                href={catalogHref({
                  page: currentPage + 1,
                  category: selectedCategory,
                  subcategory: selectedSubcategory,
                  searchTerm,
                })}
                rel="next"
              >
                Next
              </Link>
            ) : (
              <span
                className="pagination-link is-disabled"
                aria-disabled="true"
              >
                Next
              </span>
            )}
          </nav>
        )}
          </div>
        </div>
      </section>

      <HomepageDiscoverySections />

      <footer className="store-footer">
        <span>EShop</span>
        <span>Prices shown in the catalog currency.</span>
      </footer>
    </main>
  );
}
