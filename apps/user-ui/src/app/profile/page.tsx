'use client';

import Link from 'next/link';
import { CheckCircle2, Clock3, Hand, List } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../components/AuthProvider';
import { authApi } from '../lib/authApi';
import { ShippingAddressSection } from '../../shared/components/shipping-address-section';
import { OrdersTable } from '../../shared/components/orders-table';
import { ChangePassword } from '../../shared/components/change-password';

const tabs = [
  ['profile', 'Profile'], ['orders', 'My orders'], ['inbox', 'Inbox'],
  ['notifications', 'Notifications'], ['shipping-address', 'Shipping address'],
  ['change-password', 'Change password'], ['logout', 'Log out'],
] as const;

function ProfileContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const { user, status, clearSession } = useAuth();
  const ordersQuery = useQuery({
    queryKey: ['user-orders'],
    queryFn: async () => {
      const response = await authApi.get<{ orders?: Array<{ deliveryStatus?: string }> }>('/order/api/get-user-orders', { requireAuth: true });
      return Array.isArray(response.data.orders) ? response.data.orders : [];
    },
    enabled: status === 'authenticated',
  });
  const orders = ordersQuery.data ?? [];
  const totalOrders = orders.length;
  const processingOrders = orders.filter((order) => !['Delivered', 'Cancelled'].includes(order.deliveryStatus ?? '')).length;
  const completedOrders = orders.filter((order) => order.deliveryStatus === 'Delivered').length;
  // Keep the selected section in the URL so refreshes and shared links are stable.
  // `tab` remains readable for links created by the first profile implementation.
  const requestedTab = params.get('active') ?? params.get('tab') ?? 'profile';
  const activeTab = tabs.some(([key]) => key === requestedTab) ? requestedTab : 'profile';
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login?next=%2Fprofile');
  }, [router, status]);

  const selectTab = (tab: string) => {
    if (tab === 'logout') {
      setLoggingOut(true);
      authApi.post('/api/auth/logout-user').catch(() => undefined).finally(() => {
        clearSession();
        queryClient.clear();
        router.replace('/login?logout=success');
      });
      return;
    }
    if (tab === 'inbox' || tab === 'notifications') {
      router.push(`/${tab}`);
      return;
    }
    router.push(`/profile?active=${encodeURIComponent(tab)}`);
  };

  if (status === 'loading' || !user) return <section className="profile-loading" role="status">Checking your account…</section>;

  return (
    <section className="profile-shell" aria-labelledby="profile-title">
      <div className="profile-welcome"><div><p className="catalog-eyebrow">YOUR ESHOP</p><h1 id="profile-title">Welcome back, <span>{user.name}</span> <Hand aria-hidden="true" className="profile-inline-icon" /></h1><p>Manage your profile and delivery preferences.</p></div><Link className="profile-store-link" href="/#catalog">Continue shopping</Link></div>
      <div className="profile-stat-grid"><article><small>Total orders</small><strong>{totalOrders}</strong><Clock3 aria-hidden="true" /></article><article><small>Processing orders</small><strong>{processingOrders}</strong><List aria-hidden="true" /></article><article><small>Completed orders</small><strong>{completedOrders}</strong><CheckCircle2 aria-hidden="true" /></article></div>
      <div className="profile-layout">
        <nav className="profile-sidebar" aria-label="Profile sections"><span className="profile-sidebar-title">Account</span>{tabs.map(([key, label]) => <button key={key} className={activeTab === key ? 'is-active' : ''} disabled={loggingOut} type="button" onClick={() => selectTab(key)}>{label}</button>)}</nav>
        <div className="profile-main">
          {activeTab === 'shipping-address' ? <ShippingAddressSection /> : activeTab === 'orders' ? <section className="profile-panel"><div className="profile-panel-heading"><div><p className="catalog-eyebrow">ORDER HISTORY</p><h2>My orders</h2></div></div><OrdersTable /></section> : activeTab === 'change-password' ? <ChangePassword /> : <section className="profile-panel" aria-live="polite"><div className="profile-panel-heading"><div><p className="catalog-eyebrow">PERSONAL DETAILS</p><h2>{activeTab === 'profile' ? 'Profile' : tabs.find(([key]) => key === activeTab)?.[1]}</h2></div><span className="profile-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span></div>{activeTab === 'profile' ? <dl className="profile-details"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Member since</dt><dd>EShop customer</dd></div><div><dt>Earned points</dt><dd>0</dd></div></dl> : <p className="profile-muted">This section is ready for your next order and notification activity.</p>}</section>}
        </div>
        <aside className="profile-quick-panel" aria-label="Account shortcuts">
          {[
            ['Referral program', 'Invite friends and earn rewards.'],
            ['Your badges', 'View your earned achievements.'],
            ['Account settings', 'Manage preferences and security.'],
            ['Billing history', 'Review recent payment activity.'],
            ['Support center', 'Get help with your EShop account.'],
          ].map(([title, description]) => (
            <article className="profile-quick-card" key={title}>
              <strong>{title}</strong>
              <p>{description}</p>
            </article>
          ))}
        </aside>
      </div>
    </section>
  );
}

export default function ProfilePage() {
  return <main className="store-shell"><Suspense fallback={<section className="profile-loading" role="status">Loading your profile…</section>}><ProfileContent /></Suspense></main>;
}
