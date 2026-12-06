'use client';

import { Elements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { CheckoutForm } from '../components/checkout/CheckoutForm';
import { useAuth } from '../components/AuthProvider';
import { authApi, getApiErrorMessage } from '../lib/authApi';

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

function CheckoutContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('sessionId') ?? '';
  const { cart, status } = useAuth();
  const [clientSecret, setClientSecret] = useState('');
  const [coupon, setCoupon] = useState<{ code?: string; discountAmount?: number }>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (status !== 'authenticated' || !sessionId) return;
    let cancelled = false;
    void authApi.get<{ clientSecret?: string; discountCents?: number; couponCode?: string | null }>(`/order/api/payment-intent?sessionId=${encodeURIComponent(sessionId)}`)
      .then(({ data }) => {
        if (!data.clientSecret) throw new Error('Stripe did not return a payment client secret.');
        if (!cancelled) {
          setClientSecret(data.clientSecret);
          setCoupon({ code: data.couponCode ?? undefined, discountAmount: Number(data.discountCents ?? 0) / 100 });
        }
      })
      .catch((requestError) => { if (!cancelled) setError(getApiErrorMessage(requestError)); });
    return () => { cancelled = true; };
  }, [sessionId, status]);

  const options = useMemo(() => clientSecret ? ({ clientSecret, appearance: { theme: 'stripe' as const } }) : undefined, [clientSecret]);
  if (status === 'loading') return <p className="checkout-state">Checking your session…</p>;
  if (status !== 'authenticated') return <section className="checkout-state"><h1>Sign in to continue</h1><Link href="/login?next=%2Fcart">Sign in</Link></section>;
  if (!sessionId) return <section className="checkout-state"><h1>Checkout session not found</h1><Link href="/cart">Return to cart</Link></section>;
  if (error) return <section className="checkout-state checkout-state-error" role="alert"><h1>We could not start payment</h1><p>{error}</p><Link href="/cart">Return to cart</Link></section>;
  if (!publishableKey) return <section className="checkout-state checkout-state-error" role="alert"><h1>Stripe is not configured</h1><p>Add NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY to the user UI environment and restart the app.</p><Link href="/cart">Return to cart</Link></section>;
  if (!clientSecret || !options) return <p className="checkout-state">Preparing secure payment…</p>;
  if (!cart?.items.length) return <section className="checkout-state"><h1>Your cart is empty</h1><Link href="/">Continue shopping</Link></section>;

  return (
    <section className="checkout-page" aria-labelledby="checkout-title">
      <div className="checkout-heading"><p className="eyebrow">SECURE CHECKOUT</p><h1 id="checkout-title">Complete your payment</h1><p>Payment details are encrypted and processed securely by Stripe.</p></div>
      <Elements options={options} stripe={stripePromise}>
        <CheckoutForm cartItems={cart.items} coupon={coupon} sessionId={sessionId} />
      </Elements>
    </section>
  );
}

export default function CheckoutPage() {
  return <main className="store-shell"><Suspense fallback={<p className="checkout-state">Preparing secure checkout…</p>}><CheckoutContent /></Suspense></main>;
}
