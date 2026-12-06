'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { authApi, getApiErrorMessage } from '../../lib/authApi';

type Order = {
  id: string;
  status: 'Pending' | 'Paid' | 'Failed';
  deliveryStatus?: string | null;
  totalCents: number;
  discountCents?: number;
  couponCode?: string | null;
  currency: string;
  shippingAddress: string | null;
  createdAt: string;
  items: { title: string; quantity: number; unitPriceCents?: number; subtotalCents: number; discountCents: number; product?: { images?: { url: string }[] } | null }[];
};

export default function OrderPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data } = await authApi.get<{ order: Order }>(`/order/api/get-order-details/${encodeURIComponent(orderId)}`, { requireAuth: true });
        if (active) { setOrder(data.order); setError(''); }
      } catch (failure) {
        if (active) setError(getApiErrorMessage(failure));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const poll = window.setInterval(() => { if (active && order?.status === 'Pending') void load(); }, 5000);
    return () => { active = false; window.clearInterval(poll); };
  }, [orderId, order?.status]);
  return <main className="store-shell"><section className="cart-page order-status-page">
    <p className="eyebrow">Your order</p>
    <h1>Order #{orderId?.slice(-6)}</h1>
    {loading ? <p role="status">Checking your payment…</p> : error ? <p role="alert">{error}</p> : order ? <>
      <p role="status">{order.status === 'Paid' ? 'Payment received. Your order is confirmed.' : order.status === 'Failed' ? 'Payment was not completed.' : 'Payment confirmation is pending. This page will update automatically.'}</p>
      <p>Delivery status: {order.deliveryStatus ?? 'Ordered'}</p>
      <p>Payment status: {order.status}</p>
      <p>Placed: {new Date(order.createdAt).toLocaleDateString()}</p>
      {order.couponCode && <p>Coupon: {order.couponCode}</p>}
      <ul>{order.items.map((item, index) => <li key={`${item.title}-${index}`}>{item.product?.images?.[0]?.url && <img src={item.product.images[0].url} alt="" width={48} height={48} />} {item.title} × {item.quantity} — ${((item.subtotalCents - item.discountCents) / 100).toFixed(2)}</li>)}</ul>
      <p><strong>Total: ${(order.totalCents / 100).toFixed(2)} {order.currency.toUpperCase()}</strong></p>
      <p>Delivery address: {order.shippingAddress ?? 'Not provided'}</p>
    </> : null}
    <Link href="/">Continue shopping</Link>
  </section></main>;
}
