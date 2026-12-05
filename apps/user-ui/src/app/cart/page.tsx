'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { StoreHeader } from '../components/StoreHeader';
import { useAuth } from '../components/AuthProvider';
import type { CustomerCartItem } from '../lib/cartApi';
import { authApi, getApiErrorMessage } from '../lib/authApi';
import { toast } from 'sonner';
import { ProductImagePlaceholder } from '../components/ProductImagePlaceholder';

type ShippingAddress = {
  id: string;
  label: string;
  name: string;
  street: string;
  city: string;
  zipCode: string;
  country: string;
  isDefault: boolean;
};

const formatPrice = (price: number) =>
  new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);

function CartItemImage({ item }: { item: CustomerCartItem }) {
  const [failed, setFailed] = useState(false);
  const image = item.product?.images[0];

  return (
    <div className="cart-item-art">
      {image && !failed ? (
        <Image alt="" height={72} onError={() => setFailed(true)} src={image.url} unoptimized width={72} />
      ) : <ProductImagePlaceholder title={item.product?.title ?? 'Product'} variant="cart" />}
    </div>
  );
}

export default function CartPage() {
  const router = useRouter();
  const {
    user,
    status,
    cart,
    cartLoading,
    cartError,
    refreshCart,
    updateCartQuantity,
    removeCartItem,
    clearCart,
  } = useAuth();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [storedCouponCode, setStoredCouponCode] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [discountedProductId, setDiscountedProductId] = useState('');
  const [couponFeedback, setCouponFeedback] = useState('');
  const [shippingAddresses, setShippingAddresses] = useState<ShippingAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressError, setAddressError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('online');
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const checkoutKey = useRef<string | null>(null);
  const checkoutCartFingerprint = useRef<string | null>(null);

  const startCheckout = async () => {
    setCheckoutError('');
    if (!selectedAddressId) {
      setCheckoutError('Select a saved delivery address before checkout.');
      return;
    }
    if (paymentMethod !== 'online') {
      setCheckoutError('Cash on delivery is not available yet. Choose online payment.');
      return;
    }
    setCheckoutPending(true);
    try {
      const fingerprint = JSON.stringify(cart?.items.map((item) => [item.productId, item.quantity, item.product?.salePrice]));
      if (checkoutCartFingerprint.current !== fingerprint) {
        checkoutKey.current = null;
        checkoutCartFingerprint.current = fingerprint;
      }
      checkoutKey.current ??= crypto.randomUUID();
      const { data } = await authApi.post<{ sessionId: string }>('/order/api/create-payment-intent', {
        checkoutKey: checkoutKey.current,
        cart: cart?.items.map((item) => ({ id: item.productId, quantity: item.quantity })),
        selectedAddressId: selectedAddressId || undefined,
        shippingAddress: undefined,
        coupon: storedCouponCode ? { code: storedCouponCode, discountAmount, discountPercent, discountedProductId } : {},
        paymentMethod,
      }, { requireAuth: true });
      if (!data.sessionId) throw new Error('Checkout returned an invalid payment session.');
      router.push(`/checkout?sessionId=${encodeURIComponent(data.sessionId)}`);
    } catch (error) {
      setCheckoutError(getApiErrorMessage(error));
      setCheckoutPending(false);
    }
  };

  const couponCodeApplyHandler = async () => {
    const code = couponCode.trim();
    setCouponFeedback('');
    if (!code) {
      setCouponFeedback('Coupon code is required.');
      return;
    }
    if (!cart?.items.length) {
      setCouponFeedback('Add a product before applying a coupon.');
      return;
    }
    try {
      const { data } = await authApi.put<{
        valid?: boolean;
        discountAmount?: number;
        discount?: number;
        discountProductId?: string;
        message?: string;
      }>('/order/api/verify-coupon', {
        couponCode: code,
        cart: cart.items.map((item) => ({ id: item.productId, quantity: item.quantity })),
      });
      if (!data.valid) {
        setStoredCouponCode(''); setDiscountAmount(0); setDiscountPercent(0); setDiscountedProductId('');
        setCouponFeedback(data.message || 'Coupon not valid for any items in the cart.');
        return;
      }
      setStoredCouponCode(code.toUpperCase());
      setDiscountAmount(Number(data.discountAmount ?? 0));
      setDiscountPercent(Number(data.discount ?? 0));
      setDiscountedProductId(data.discountProductId ?? '');
      setCouponCode('');
      setCouponFeedback(`Applied ${code.toUpperCase()}.`);
      checkoutKey.current = null;
      toast.success('Coupon applied');
    } catch (error) {
      setStoredCouponCode(''); setDiscountAmount(0); setDiscountPercent(0); setDiscountedProductId('');
      setCouponFeedback(getApiErrorMessage(error));
    }
  };

  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login?next=%2Fcart');
  }, [router, status]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    let cancelled = false;
    setAddressLoading(true);
    setAddressError('');
    void authApi.get<{ addresses?: ShippingAddress[] }>('/api/shipping-addresses', { requireAuth: true })
      .then(({ data }) => {
        if (cancelled) return;
        const addresses = Array.isArray(data.addresses) ? data.addresses : [];
        setShippingAddresses(addresses);
        const preferred = addresses.find((address) => address.isDefault) ?? addresses[0];
        if (preferred) {
          setSelectedAddressId(preferred.id);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setAddressError(getApiErrorMessage(error));
      })
      .finally(() => { if (!cancelled) setAddressLoading(false); });
    return () => { cancelled = true; };
  }, [status]);

  const runAction = async (key: string, action: () => Promise<void>) => {
    setPendingAction(key);
    try {
      await action();
    } catch {
      // The shared auth context exposes the request error.
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <main className="store-shell">
      <StoreHeader />
      {status === 'loading' ? (
        <section className="cart-state" role="status">Checking your session…</section>
      ) : !user ? (
        <section className="cart-state" role="status">Redirecting to sign in…</section>
      ) : (
        <section className="cart-page" aria-labelledby="cart-title">
          <div className="cart-heading">
            <div>
              <h1 id="cart-title">Shopping cart</h1>
              <p className="cart-breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">·</span>Cart</p>
            </div>
            {cart && cart.items.length > 0 && (
              <button className="cart-text-button" disabled={pendingAction !== null} onClick={() => void runAction('clear', clearCart)} type="button">
                {pendingAction === 'clear' ? 'Clearing…' : 'Clear cart'}
              </button>
            )}
          </div>

          {cartLoading ? (
            <div className="cart-state" role="status">Loading your cart…</div>
          ) : cartError ? (
            <div className="cart-state cart-error-state">
              <p role="alert">{cartError}</p>
              <button className="auth-submit" onClick={() => void refreshCart()} type="button">Try again</button>
            </div>
          ) : cart && cart.items.length === 0 ? (
            <div className="cart-state cart-empty">
              <h2>Your cart is waiting for something good.</h2>
              <p>Browse the catalog and add a product you love.</p>
              <Link className="account-shopping-link" href="/">Continue shopping</Link>
            </div>
          ) : cart ? (
            <>
              <div className="cart-layout">
                <div className="cart-table-wrap">
                  <table className="cart-table">
                    <thead><tr><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Quantity</th><th scope="col"><span className="visually-hidden">Action</span></th></tr></thead>
                    <tbody>
                      {cart.items.map((item) => {
                        const itemPending = pendingAction === item.productId;
                        const product = item.product;
                        return (
                          <tr className="cart-item" key={item.id}>
                            <td className="cart-product-cell">
                              <CartItemImage item={item} />
                              <div className="cart-item-details">
                                {product ? <Link className="cart-product-title" href={`/product/${encodeURIComponent(product.slug)}`}>{product.title}</Link> : <h2 className="cart-product-title">Product no longer available</h2>}
                                {!item.available && <p className="cart-unavailable" role="status">Currently unavailable; remove this item to continue.</p>}
                                {item.available && <span className="visually-hidden">Subtotal: {formatPrice(item.lineSubtotal)}</span>}
                              </div>
                            </td>
                            <td className="cart-price-cell">{product ? `$${formatPrice(product.salePrice)}` : '—'}</td>
                            <td>
                              {item.available && product ? (
                                <div aria-label={`Quantity for ${product.title}`} className="cart-quantity">
                                  <button aria-label={`Decrease quantity of ${product.title}`} disabled={pendingAction !== null || item.quantity <= 1} onClick={() => void runAction(item.productId, () => updateCartQuantity(item.productId, item.quantity - 1, item.variantId))} type="button">−</button>
                                  <span aria-live="polite">{item.quantity}</span>
                                  <button aria-label={`Increase quantity of ${product.title}`} disabled={pendingAction !== null || item.quantity >= product.stock} onClick={() => void runAction(item.productId, () => updateCartQuantity(item.productId, item.quantity + 1, item.variantId))} type="button">+</button>
                                </div>
                              ) : <span className="cart-unavailable">Unavailable</span>}
                            </td>
                            <td className="cart-action-cell">
                              <button className="cart-text-button" disabled={pendingAction !== null} onClick={() => void runAction(item.productId, () => removeCartItem(item.productId, item.variantId))} type="button">{itemPending ? 'Updating…' : 'Remove'}</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <aside className="cart-summary" aria-label="Cart summary">
                  <div className="cart-summary-total"><strong>Subtotal</strong><strong>${formatPrice(cart.subtotal)}</strong></div>
                  <div className="cart-summary-field">
                    <label htmlFor="cart-coupon">Have a coupon?</label>
                    <div className="cart-coupon-control">
                      <input
                        autoComplete="off"
                        id="cart-coupon"
                        maxLength={30}
                        onChange={(event) => { setCouponCode(event.target.value); setCouponFeedback(''); checkoutKey.current = null; }}
                        placeholder="Enter coupon code"
                        value={couponCode}
                      />
                      <button
                        disabled={!couponCode.trim()}
                        onClick={() => void couponCodeApplyHandler()}
                        type="button"
                      >Apply</button>
                    </div>
                    {couponFeedback && <p className="cart-field-note" role="status">{couponFeedback}</p>}
                    {storedCouponCode && <p className="cart-field-note" role="status">{storedCouponCode} applied: -${formatPrice(discountAmount)}{discountPercent > 0 ? ` (${discountPercent}%)` : ''}</p>}
                  </div>
                  <div className="cart-summary-field">
                    <label htmlFor="cart-location">Select shipping address</label>
                    <select
                      id="cart-location"
                      disabled={addressLoading}
                      onChange={(event) => {
                        const value = event.target.value;
                        setSelectedAddressId(value);
                        setCheckoutError('');
                        checkoutKey.current = null;
                      }}
                      value={selectedAddressId}
                    >
                      <option value="">{addressLoading ? 'Loading addresses…' : shippingAddresses.length ? 'Select a delivery location' : 'No saved addresses'}</option>
                      {shippingAddresses.map((address) => (
                        <option key={address.id} value={address.id}>
                          {address.label}: {address.street}, {address.city}, {address.country}{address.isDefault ? ' (Default)' : ''}
                        </option>
                      ))}
                    </select>
                    {addressError && <p className="cart-field-note" role="alert">{addressError}</p>}
                    {!addressLoading && shippingAddresses.length === 0 && (
                      <p className="cart-field-note">No saved addresses yet. <Link href="/profile?active=shipping">Add one in your profile</Link>.</p>
                    )}
                  </div>
                  <div className="cart-summary-field">
                    <label htmlFor="cart-payment-method">Select payment method</label>
                    <select id="cart-payment-method" onChange={(event) => setPaymentMethod(event.target.value)} value={paymentMethod}>
                      <option value="online">Online payment</option>
                      <option value="cod">Cash on delivery (unavailable)</option>
                    </select>
                  </div>
                  <p className="cart-checkout-note">{cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} in your cart. Your final total is confirmed before payment on Stripe.</p>
                  {discountAmount > 0 && <div className="cart-summary-total cart-summary-discount"><strong>Discount</strong><strong>-${formatPrice(discountAmount)}</strong></div>}
                  <div className="cart-summary-total"><strong>Total</strong><strong>${formatPrice(Math.max(cart.subtotal - discountAmount, 0))}</strong></div>
                  {checkoutError && <p className="auth-error" role="alert">{checkoutError}</p>}
                  <button className="cart-checkout-button" disabled={checkoutPending || cart.items.some((item) => !item.available)} onClick={() => void startCheckout()} type="button">
                    {checkoutPending ? 'Starting secure checkout…' : 'Proceed to checkout'}
                  </button>
                  <Link className="account-shopping-link" href="/">
                    Continue shopping
                    <ArrowRight aria-hidden="true" className="cart-inline-icon" />
                  </Link>
                </aside>
              </div>
              {cartError && <p className="auth-error cart-mutation-error" role="alert">{cartError}</p>}
            </>
          ) : (
            <div className="cart-state" role="status">Preparing your cart…</div>
          )}
        </section>
      )}
    </main>
  );
}
