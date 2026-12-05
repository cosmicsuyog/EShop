'use client';

import confetti from 'canvas-confetti';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../components/AuthProvider';

function SuccessContent() {
  const params = useSearchParams();
  const sessionId = params.get('sessionId') ?? '';
  const { clearCart } = useAuth();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    void clearCart().catch(() => undefined);
    void confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
  }, [clearCart]);

  return (
    <section className="payment-success-page" aria-labelledby="payment-success-title">
      <div className="payment-success-card">
        <CheckCircle2 className="payment-success-icon" aria-hidden="true" />
        <p className="eyebrow">PAYMENT COMPLETE</p>
        <h1 id="payment-success-title">Payment Successful 🎉</h1>
        <p>Thank you for your order. We’ll send confirmation details to your email shortly.</p>
        {sessionId && <p className="payment-success-reference">Order reference: <strong>{sessionId.slice(-12)}</strong></p>}
        <Link className="auth-submit" href="/profile?active=My+Orders">Track Order</Link>
      </div>
    </section>
  );
}

export default function PaymentSuccessPage() {
  return <main className="store-shell"><Suspense fallback={<p className="checkout-state">Confirming your payment…</p>}><SuccessContent /></Suspense></main>;
}
