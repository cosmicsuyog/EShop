'use client';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../../lib/api';
const PLATFORM_FEE = 0.1;
export default function AdminPaymentsPage() { const query = useQuery({ queryKey: ['admin-payments'], queryFn: async () => (await adminApi.get<{ orders?: any[] }>('/order/api/get-admin-orders')).data.orders ?? [] }); return <><h1>Payments</h1><section className="admin-card"><table className="admin-table"><thead><tr><th>Order</th><th>Seller earnings</th><th>Admin fee</th><th>Status</th><th>Date</th></tr></thead><tbody>{query.data?.map((order) => <tr key={order.id}><td>#{order.id.slice(-8)}</td><td>{(order.totalCents * (1 - PLATFORM_FEE) / 100).toFixed(2)} {order.currency.toUpperCase()}</td><td>{(order.totalCents * PLATFORM_FEE / 100).toFixed(2)} {order.currency.toUpperCase()}</td><td>{order.status}</td><td>{new Date(order.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></section></>; }
