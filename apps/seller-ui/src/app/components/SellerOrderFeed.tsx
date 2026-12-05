'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getSellerApiErrorMessage, sellerApi } from '../lib/sellerApi';

type OrderItem = {
  title: string;
  quantity: number;
  subtotalCents: number;
  discountCents: number;
};
type SellerOrder = { id: string; status: string; createdAt: string; items: OrderItem[] };
type OrderNotification = { id: string; orderId: string; message: string; createdAt: string };

export function SellerOrderFeed({ kind }: { kind: 'orders' | 'notifications' }) {
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [notifications, setNotifications] = useState<OrderNotification[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'unauthenticated' | 'error'>('loading');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setState('loading');
    setError('');
    try {
      if (kind === 'orders') {
        const { data } = await sellerApi.get<{ orders: SellerOrder[] }>('/order/api/get-seller-orders');
        setOrders(data.orders);
      } else {
        const { data } = await sellerApi.get<{ notifications: OrderNotification[] }>('/order/api/seller/notifications');
        setNotifications(data.notifications);
      }
      setState('ready');
    } catch (requestError) {
      const status = (requestError as { response?: { status?: number } })?.response?.status;
      setState(status === 401 ? 'unauthenticated' : 'error');
      setError(getSellerApiErrorMessage(requestError));
    }
  }, [kind]);
  useEffect(() => { void load(); }, [load]);

  const title = kind === 'orders' ? 'Orders' : 'Notifications';
  return <main className="store-shell"><section className="seller-products-page seller-order-feed">
    <div className="seller-products-heading"><div>
      <p className="catalog-eyebrow">SELL WITH ESHOP</p>
      <h1>{title}</h1>
      <p className="seller-order-breadcrumb"><Link href="/dashboard">Dashboard</Link> › {title}</p>
    </div></div>
    {state === 'loading' && <p className="auth-notice" role="status">Loading {title.toLowerCase()}…</p>}
    {state === 'unauthenticated' && <div className="seller-products-notice"><p>Sign in to view your {title.toLowerCase()}.</p><Link href="/login">Seller sign in</Link></div>}
    {state === 'error' && <div><p className="auth-error" role="alert">{error}</p><button className="auth-secondary" onClick={() => void load()} type="button">Try again</button></div>}
    {state === 'ready' && kind === 'orders' && <div className="seller-order-panel">
      <h2>Paid orders</h2>
      {orders.length === 0 ? <p>No paid orders yet.</p> : <div className="seller-order-table-scroll"><table className="seller-order-table"><thead><tr><th scope="col">Order</th><th scope="col">Product</th><th scope="col">Quantity</th><th scope="col">Your subtotal</th><th scope="col">Placed</th></tr></thead><tbody>
        {orders.flatMap((order) => order.items.map((item, index) => <tr key={`${order.id}-${index}`}><td><Link href={`/dashboard/orders/${order.id}`}>{order.id.slice(-8)}</Link></td><td>{item.title}</td><td>{item.quantity}</td><td>${((item.subtotalCents - item.discountCents) / 100).toFixed(2)}</td><td>{new Date(order.createdAt).toLocaleDateString()}</td></tr>))}
      </tbody></table></div>}
    </div>}
    {state === 'ready' && kind === 'notifications' && <div className="seller-order-panel">
      <h2>Order updates</h2>
      {notifications.length === 0 ? <p>No notifications yet.</p> : <ul className="seller-order-notification-list">
        {notifications.map((notification) => <li key={notification.id}><strong>{notification.message}</strong><span>{new Date(notification.createdAt).toLocaleString()}</span></li>)}
      </ul>}
    </div>}
  </section></main>;
}
