'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { authApi, getApiErrorMessage } from '../../app/lib/authApi';

type UserOrder = {
  id: string;
  status: string;
  deliveryStatus?: string;
  currency: string;
  totalCents: number;
  createdAt: string;
};

const fetchOrders = async () => {
  const { data } = await authApi.get<{ orders?: UserOrder[] }>('/order/api/get-user-orders', { requireAuth: true });
  return Array.isArray(data.orders) ? data.orders : [];
};

export function OrdersTable() {
  const orders = useQuery({ queryKey: ['user-orders'], queryFn: fetchOrders });
  if (orders.isLoading) return <p className="profile-muted" role="status">Loading your orders...</p>;
  if (orders.isError) return <p className="auth-error" role="alert">{getApiErrorMessage(orders.error)}</p>;
  if (!orders.data?.length) return <p className="profile-muted">You have not placed any orders yet.</p>;
  return (
    <div className="orders-table-wrap">
      <table className="orders-table">
        <thead><tr><th>Order ID</th><th>Total</th><th>Status</th><th>Date</th><th>Action</th></tr></thead>
        <tbody>{orders.data.map((order) => (
          <tr key={order.id}>
            <td>#{order.id.slice(-8)}</td>
            <td>{order.currency.toUpperCase()} {(order.totalCents / 100).toFixed(2)}</td>
            <td>{order.deliveryStatus ?? order.status}</td>
            <td>{new Date(order.createdAt).toLocaleDateString()}</td>
            <td><Link href={`/orders/${order.id}`}>View order</Link></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
