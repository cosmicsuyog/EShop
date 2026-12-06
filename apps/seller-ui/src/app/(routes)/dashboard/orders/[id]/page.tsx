'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sellerApi, getSellerApiErrorMessage } from '../../../../lib/sellerApi';
import { useState } from 'react';

const statuses = ['Ordered', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'] as const;
type OrderDetail = {
  id: string;
  status: string;
  deliveryStatus?: string;
  totalCents: number;
  currency: string;
  shippingAddress: string | null;
  createdAt: string;
  items: Array<{ id: string; title: string; quantity: number; subtotalCents: number; discountCents: number }>;
};

export default function SellerOrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const orderQuery = useQuery({
    queryKey: ['seller-order', orderId],
    enabled: Boolean(orderId),
    queryFn: async () => (await sellerApi.get<{ order: OrderDetail }>(`/order/api/get-order-details/${encodeURIComponent(orderId)}`)).data.order,
  });
  const statusMutation = useMutation({
    mutationFn: async (deliveryStatus: string) => (await sellerApi.put<{ order: OrderDetail }>(`/order/api/update-status/${encodeURIComponent(orderId)}`, { deliveryStatus })).data.order,
    onSuccess: (order) => { queryClient.setQueryData(['seller-order', orderId], order); setError(''); },
    onError: (requestError) => setError(getSellerApiErrorMessage(requestError)),
  });
  const order = orderQuery.data;
  const currentIndex = statuses.indexOf((order?.deliveryStatus ?? 'Ordered') as typeof statuses[number]);
  return <main className="seller-products-page seller-order-details-page">
    <Link className="seller-order-back-link" href="/dashboard/orders">← Back to orders</Link>
    <div className="seller-products-heading"><div><p className="catalog-eyebrow">ORDER MANAGEMENT</p><h1>Order #{orderId?.slice(-8)}</h1></div></div>
    {orderQuery.isLoading && <p className="auth-notice" role="status">Loading order details...</p>}
    {orderQuery.isError && <p className="auth-error" role="alert">{getSellerApiErrorMessage(orderQuery.error)}</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {order && <div className="seller-order-detail-grid">
      <section className="seller-order-panel"><div className="seller-order-detail-header"><h2>Delivery status</h2><select aria-label="Delivery status" value={order.deliveryStatus ?? 'Ordered'} onChange={(event) => statusMutation.mutate(event.target.value)} disabled={statusMutation.isPending}>{statuses.map((status, index) => <option disabled={index < currentIndex} key={status} value={status}>{status}</option>)}</select></div>
        <ol className="seller-order-stepper">{statuses.map((status, index) => <li className={index <= currentIndex ? 'is-complete' : ''} key={status}><span>{index + 1}</span>{status}</li>)}</ol>
      </section>
      <section className="seller-order-panel"><h2>Order summary</h2><dl className="seller-order-summary"><div><dt>Payment</dt><dd>{order.status}</dd></div><div><dt>Total</dt><dd>{order.currency.toUpperCase()} {(order.totalCents / 100).toFixed(2)}</dd></div><div><dt>Order date</dt><dd>{new Date(order.createdAt).toLocaleString()}</dd></div><div><dt>Shipping address</dt><dd>{order.shippingAddress ?? 'Not available'}</dd></div></dl></section>
      <section className="seller-order-panel seller-order-items"><h2>Items</h2>{order.items.map((item) => <div className="seller-order-item" key={item.id}><div><strong>{item.title}</strong><span>Quantity: {item.quantity}</span></div><strong>{order.currency.toUpperCase()} {((item.subtotalCents - item.discountCents) / 100).toFixed(2)}</strong></div>)}</section>
    </div>}
  </main>;
}
