'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAdmin } from '../hooks/useAdmin';
import { adminApi } from '../lib/api';

const sections = [
  { title: 'Main Menu', items: [['/dashboard', 'Dashboard'], ['/dashboard/orders', 'Orders'], ['/dashboard/payments', 'Payments'], ['/dashboard/products', 'Products']] },
  { title: 'Catalog', items: [['/dashboard/events', 'Events'], ['/dashboard/customization', 'Customization']] },
  { title: 'Management', items: [['/dashboard/users', 'Users'], ['/dashboard/sellers', 'Sellers'], ['/dashboard/management', 'Admins'], ['/dashboard/notifications', 'Notifications'], ['/dashboard/loggers', 'Loggers']] },
] as const;

export default function SidebarWrapper() {
  const pathname = usePathname();
  const router = useRouter();
  const { admin, isLoading } = useAdmin();

  const logout = async () => {
    await adminApi.post('/api/logout-admin').catch(() => undefined);
    router.replace('/');
  };

  if (isLoading) return <div className="admin-sidebar-loading" aria-label="Loading admin session" />;

  return <>
    <Link className="admin-brand" href="/dashboard">
      <span className="admin-logo">E</span>
      <span><strong>{admin?.name ?? 'EShop Admin'}</strong><small>{admin?.email ?? 'Platform console'}</small></span>
    </Link>
    {sections.map((section) => <section key={section.title} className="admin-nav-section">
      <p>{section.title}</p>
      <nav className="admin-nav" aria-label={section.title}>
        {section.items.map(([href, label]) => <Link className={pathname === href ? 'active' : ''} href={href} key={href}>{label}</Link>)}
      </nav>
    </section>)}
    <button className="admin-sidebar-logout" type="button" onClick={logout}>Sign out</button>
  </>;
}
