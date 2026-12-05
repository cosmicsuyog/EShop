'use client';

import { Loader2 } from 'lucide-react';
import { PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { useState } from 'react';
import type { CustomerCartItem } from '../../lib/cartApi';

type CheckoutCoupon = { code?: string; discountAmount?: number | string } | null | undefined;

type CheckoutFormProps = {
  cartItems: CustomerCartItem[];
  coupon?: CheckoutCoupon;
  sessionId: string;
};

const money = (value: number) => `$${value.toFixed(2)}`;

export function CheckoutForm({ cartItems, coupon, sessionId }: CheckoutFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'success' | 'failed'>('idle');
  const total = cartItems.reduce((sum, item) => sum + item.quantity * (item.product?.salePrice ?? 0), 0);
  const discount = Number(coupon?.discountAmount ?? 0);
  const finalTotal = Math.max(total - (Number.isFinite(discount) ? discount : 0), 0);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setStatus('idle');
    if (!stripe || !elements) {
      setLoading(false);
      return;
    }
    try {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/payment-success?sessionId=${encodeURIComponent(sessionId)}`,
        },
      });
      if (result.error) {
        setStatus('failed');
        setErrorMsg(result.error.message || 'Something went wrong');
      } else {
        setStatus('success');
      }
    } catch (error) {
      setStatus('failed');
      setErrorMsg(error instanceof Error ? error.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="checkout-form" onSubmit={handleSubmit}>
      <section className="checkout-summary" aria-labelledby="checkout-summary-title">
        <h2 id="checkout-summary-title">Order summary</h2>
        {cartItems.map((item) => (
          <div className="checkout-summary-row" key={item.id}>
            <span>{item.product?.title ?? 'Product'} × {item.quantity}</span>
            <strong>{money(item.quantity * (item.product?.salePrice ?? 0))}</strong>
          </div>
        ))}
        {discount > 0 && (
          <div className="checkout-summary-row checkout-discount-row">
            <span>Discount{coupon?.code ? ` (${coupon.code})` : ''}</span>
            <strong>-{money(discount)}</strong>
          </div>
        )}
        <div className="checkout-summary-row checkout-total-row"><strong>Total</strong><strong>{money(finalTotal)}</strong></div>
      </section>
      <PaymentElement options={{ layout: 'tabs' }} />
      <button className="checkout-pay-button" disabled={loading || !stripe || !elements} type="submit">
        {loading ? <><Loader2 aria-hidden="true" className="checkout-spinner" size={18} /> Processing…</> : 'Pay Now'}
      </button>
      {errorMsg && <p className="checkout-status checkout-status-error" role="alert">{errorMsg}</p>}
      {status === 'success' && <p className="checkout-status checkout-status-success" role="status">Payment Successful</p>}
      {status === 'failed' && <p className="checkout-status checkout-status-error" role="alert">Payment Failed. Please try again.</p>}
    </form>
  );
}
