'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import {
  getCurrentSeller,
  getSellerApiErrorMessage,
  getStripeAccountStatus,
} from '../../lib/sellerApi';
import type { SafeSeller, StripeAccountStatus } from '../../lib/sellerApi';
import { getSellerProducts } from '../../lib/sellerProductApi';
import type { SellerProduct } from '../../lib/sellerProductApi';
import {
  getSellerDiscountCodes,
} from '../../lib/sellerDiscountApi';
import type { SellerDiscountCode } from '../../lib/sellerDiscountApi';

type DashboardState = 'loading' | 'ready' | 'unauthenticated' | 'error';

const isUnauthorized = (error: unknown) =>
  Boolean(
    error &&
      typeof error === 'object' &&
      'response' in error &&
      error.response &&
      typeof error.response === 'object' &&
      'status' in error.response &&
      error.response.status === 401
  );

const formatPrice = (price: number) =>
  new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);

export default function SellerDashboardPage() {
  const [seller, setSeller] = useState<SafeSeller | null>(null);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [discounts, setDiscounts] = useState<SellerDiscountCode[]>([]);
  const [payoutStatus, setPayoutStatus] = useState<StripeAccountStatus | null>(null);
  const [dataErrors, setDataErrors] = useState<string[]>([]);
  const [state, setState] = useState<DashboardState>('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setState('loading');
      setError('');
      setDataErrors([]);

      try {
        const profile = await getCurrentSeller();
        if (!active) return;
        setSeller(profile);

        if (!profile.shop) {
          setProducts([]);
          setDiscounts([]);
          setPayoutStatus(null);
          setState('ready');
          return;
        }

        const [productResult, discountResult, payoutResult] = await Promise.allSettled([
          getSellerProducts(),
          getSellerDiscountCodes(),
          getStripeAccountStatus(),
        ]);
        if (!active) return;

        const errors: string[] = [];
        if (productResult.status === 'fulfilled') {
          setProducts(productResult.value);
        } else {
          setProducts([]);
          errors.push(`Products: ${getSellerApiErrorMessage(productResult.reason)}`);
        }
        if (discountResult.status === 'fulfilled') {
          setDiscounts(discountResult.value);
        } else {
          setDiscounts([]);
          errors.push(`Discount codes: ${getSellerApiErrorMessage(discountResult.reason)}`);
        }
        if (payoutResult.status === 'fulfilled') {
          setPayoutStatus(payoutResult.value);
        } else {
          setPayoutStatus(null);
          errors.push(`Payout account: ${getSellerApiErrorMessage(payoutResult.reason)}`);
        }
        setDataErrors(errors);
        setState('ready');
      } catch (requestError) {
        if (!active) return;
        setError(getSellerApiErrorMessage(requestError));
        setState(isUnauthorized(requestError) ? 'unauthenticated' : 'error');
      }
    };

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  if (state === 'loading') {
    return <section className="seller-dashboard-loading" role="status">Loading your seller workspace…</section>;
  }

  if (state === 'unauthenticated') {
    return (
      <section className="seller-dashboard-state">
        <p className="catalog-eyebrow">SELLER ACCESS</p>
        <h1>Sign in to your workspace</h1>
        <p>Your products, promotions and payout details are available after seller sign-in.</p>
        <Link className="auth-submit" href="/login">Seller sign in</Link>
      </section>
    );
  }

  if (state === 'error') {
    return (
      <section className="seller-dashboard-state">
        <p className="catalog-eyebrow">WORKSPACE UNAVAILABLE</p>
        <h1>We couldn’t load your dashboard</h1>
        <p className="auth-error" role="alert">{error}</p>
        <button className="auth-submit" onClick={() => setReloadKey((key) => key + 1)} type="button">
          Try again
        </button>
      </section>
    );
  }

  const activeProducts = products.filter((product) => !product.isDeleted);
  const latestProducts = [...products]
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .slice(0, 5);
  const payoutsReady = Boolean(payoutStatus?.connected && payoutStatus.detailsSubmitted && payoutStatus.payoutsEnabled);
  const payoutLabel = payoutsReady
    ? 'Payouts enabled'
    : payoutStatus?.connected
      ? 'Finish account setup'
      : 'Not connected';

  return (
    <section className="seller-dashboard-overview" aria-labelledby="seller-dashboard-title">
      <div className="seller-dashboard-welcome">
        <div>
          <p className="catalog-eyebrow">SELLER WORKSPACE</p>
          <h1 id="seller-dashboard-title">
            Welcome back{seller?.name ? `, ${seller.name.split(' ')[0]}` : ''}
          </h1>
          <p>
            {seller?.shop?.name
              ? `Here’s what’s happening with ${seller.shop.name}.`
              : 'Set up your shop to start managing products and payouts.'}
          </p>
        </div>
        {seller?.shop && (
          <Link className="seller-primary-action" href="/dashboard/create-product">
            <span aria-hidden="true">＋</span> Add a product
          </Link>
        )}
      </div>

      {!seller?.shop ? (
        <div className="seller-onboarding-card">
          <div className="seller-onboarding-icon" aria-hidden="true">✦</div>
          <div>
            <p className="catalog-eyebrow">FIRST STEP</p>
            <h2>Open your EShop</h2>
            <p>Create your shop profile before listing products or connecting payouts.</p>
          </div>
          <Link className="seller-primary-action" href="/signup">Set up your shop <span aria-hidden="true">→</span></Link>
        </div>
      ) : (
        <>
          {dataErrors.length > 0 && (
            <div className="seller-dashboard-data-alert" role="status">
              Some live account information is temporarily unavailable. Retry the affected section from its page.
            </div>
          )}

          <div className="seller-dashboard-stat-grid" aria-label="Store overview">
            <Link className="seller-dashboard-stat" href="/dashboard/all-products">
              <span className="seller-stat-icon">◫</span>
              <span className="seller-stat-copy"><small>Live listings</small><strong>{products.length === 0 && dataErrors.some((item) => item.startsWith('Products:')) ? '—' : activeProducts.length}</strong></span>
              <span className="seller-stat-link" aria-hidden="true">↗</span>
            </Link>
            <Link className="seller-dashboard-stat" href="/dashboard/all-products">
              <span className="seller-stat-icon seller-stat-icon-green">▣</span>
              <span className="seller-stat-copy"><small>Units in stock</small><strong>{products.length === 0 && dataErrors.some((item) => item.startsWith('Products:')) ? '—' : activeProducts.reduce((total, product) => total + product.stock, 0)}</strong></span>
              <span className="seller-stat-link" aria-hidden="true">↗</span>
            </Link>
            <Link className="seller-dashboard-stat" href="/dashboard/discount-codes">
              <span className="seller-stat-icon seller-stat-icon-amber">%</span>
              <span className="seller-stat-copy"><small>Discount codes</small><strong>{dataErrors.some((item) => item.startsWith('Discount codes:')) ? '—' : `${discounts.length} / 8`}</strong></span>
              <span className="seller-stat-link" aria-hidden="true">↗</span>
            </Link>
          </div>

          <div className="seller-dashboard-panels">
            <section className="seller-dashboard-panel seller-latest-products" aria-labelledby="latest-products-title">
              <div className="seller-dashboard-panel-heading">
                <div>
                  <p className="catalog-eyebrow">YOUR CATALOG</p>
                  <h2 id="latest-products-title">Recently added products</h2>
                </div>
                <Link href="/dashboard/all-products">View all <span aria-hidden="true">→</span></Link>
              </div>

              {dataErrors.some((item) => item.startsWith('Products:')) ? (
                <div className="seller-dashboard-empty">Product information could not be loaded. <Link href="/dashboard/all-products">Open products</Link></div>
              ) : latestProducts.length === 0 ? (
                <div className="seller-dashboard-empty">
                  <p>Your catalog is ready for its first listing.</p>
                  <Link href="/dashboard/create-product">Create your first product <span aria-hidden="true">→</span></Link>
                </div>
              ) : (
                <div className="seller-dashboard-product-list">
                  {latestProducts.map((product) => (
                    <article className="seller-dashboard-product-row" key={product.id}>
                      <span className="seller-product-avatar" aria-hidden="true">
                        {product.images[0]?.url ? (
                          <Image
                            alt=""
                            height={42}
                            src={product.images[0].url}
                            unoptimized
                            width={42}
                          />
                        ) : (
                          product.title.slice(0, 1).toUpperCase()
                        )}
                      </span>
                      <span className="seller-dashboard-product-name">
                        <strong>{product.title}</strong>
                        <small>{product.category} · {product.subcategory}</small>
                      </span>
                      <span className="seller-dashboard-product-stock">
                        <strong>{product.stock}</strong><small>in stock</small>
                      </span>
                      <span className={`seller-listing-status${product.isDeleted ? ' is-removed' : product.stock === 0 ? ' is-empty' : ''}`}>
                        {product.isDeleted ? 'Removed' : product.stock === 0 ? 'Out of stock' : 'Live'}
                      </span>
                      <strong className="seller-dashboard-product-price">${formatPrice(product.sale_price)}</strong>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <aside className="seller-dashboard-side-panels">
              <section className="seller-dashboard-panel seller-payout-summary" aria-labelledby="payout-summary-title">
                <div className="seller-dashboard-panel-heading">
                  <div>
                    <p className="catalog-eyebrow">PAYMENTS</p>
                    <h2 id="payout-summary-title">Payout account</h2>
                  </div>
                  <span className={`seller-payout-indicator${payoutsReady ? ' is-ready' : ''}`} aria-hidden="true" />
                </div>
                <p className="seller-payout-status">{dataErrors.some((item) => item.startsWith('Payout account:')) ? 'Status unavailable' : payoutLabel}</p>
                <p className="seller-payout-caption">
                  {payoutsReady
                    ? 'Your Stripe account is ready to receive payouts.'
                    : 'Review your Stripe Connect status and complete any outstanding steps.'}
                </p>
                <Link className="seller-dashboard-text-link" href="/dashboard/payments">Review payout setup <span aria-hidden="true">→</span></Link>
              </section>

              <section className="seller-dashboard-panel seller-discount-summary" aria-labelledby="discount-summary-title">
                <div className="seller-dashboard-panel-heading">
                  <div>
                    <p className="catalog-eyebrow">PROMOTIONS</p>
                    <h2 id="discount-summary-title">Discount codes</h2>
                  </div>
                  <span className="seller-promo-icon" aria-hidden="true">%</span>
                </div>
                <p className="seller-discount-count">
                  {dataErrors.some((item) => item.startsWith('Discount codes:')) ? '—' : discounts.length}<small> of 8 codes created</small>
                </p>
                <Link className="seller-dashboard-text-link" href="/dashboard/discount-codes">Manage promotions <span aria-hidden="true">→</span></Link>
              </section>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
