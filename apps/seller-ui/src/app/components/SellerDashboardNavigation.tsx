'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getCurrentSeller } from '../lib/sellerApi';
import type { SafeSeller } from '../lib/sellerApi';
import { SellerLogoutButton } from './SellerLogoutButton';

const links = [
  { href: '/dashboard', label: 'Dashboard', icon: '▦', group: 'Workspace' },
  { href: '/dashboard/all-products', label: 'All products', icon: '◫', group: 'Products' },
  { href: '/dashboard/create-product', label: 'Create product', icon: '+', group: 'Products' },
  { href: '/dashboard/discount-codes', label: 'Discount codes', icon: '%', group: 'Extras' },
  { href: '/dashboard/payments', label: 'Payments', icon: '◈', group: 'Main menu' },
  { href: '/dashboard/orders', label: 'Orders', icon: '☷', group: 'Main menu' },
  { href: '/dashboard/events/create', label: 'Create event', icon: '⊡', group: 'Events', disabled: true },
  { href: '/dashboard/events', label: 'All events', icon: '♧', group: 'Events', disabled: true },
  { href: '/dashboard/inbox', label: 'Inbox', icon: '▱', group: 'Controllers' },
  { href: '/dashboard/settings', label: 'Settings', icon: '⚙', group: 'Controllers', disabled: true },
  { href: '/dashboard/notifications', label: 'Notifications', icon: '♧', group: 'Controllers' },
];

const iconPaths: Record<string, React.ReactNode> = {
  Dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  'All products': <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.7 7.5 4.2 7.5-4.2M12 12v9" /></>,
  'Create product': <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M12 8v8M8 12h8" /></>,
  'Discount codes': <><path d="M3 8a3 3 0 0 0 0 8v3h18v-3a3 3 0 0 0 0-8V5H3v3Z" /><path d="M8 5v14M16 5v14" /></>,
  Payments: <><path d="M4 5h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" /><path d="M2 8h19M16 14h3" /></>,
  Orders: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
  'Create event': <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M12 13v5M9.5 15.5h5" /></>,
  'All events': <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /><path d="M20 3v4M18 5h4" /></>,
  Inbox: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  Settings: <><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /><path d="M19.4 15a2 2 0 0 0 1.4-3.4 2 2 0 0 0-1.4-3.4 2 2 0 0 0-3.4-1.4A2 2 0 0 0 12.6 2a2 2 0 0 0-3.4 1.4A2 2 0 0 0 5.8 4.8a2 2 0 0 0-1.4 3.4A2 2 0 0 0 3 11.6a2 2 0 0 0 1.4 3.4A2 2 0 0 0 5.8 18a2 2 0 0 0 3.4 1.4 2 2 0 0 0 3.4 0 2 2 0 0 0 3.4-1.4 2 2 0 0 0 3.4-3Z" /></>,
  Notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
};

function NavIcon({ label }: { label: string }) {
  return <svg aria-hidden="true" className="seller-nav-svg" fill="none" height="16" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24" width="16">{iconPaths[label]}</svg>;
}

export function SellerDashboardNavigation() {
  const pathname = usePathname();
  const [seller, setSeller] = useState<SafeSeller | null>(null);

  useEffect(() => {
    let active = true;
    void getCurrentSeller()
      .then((profile) => {
        if (active) setSeller(profile);
      })
      .catch(() => {
        if (active) setSeller(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const groups = [...new Set(links.map((link) => link.group))];
  const displayName = seller?.shop?.name ?? seller?.name ?? 'Seller workspace';
  const subtitle =
    seller?.shop?.address ??
    seller?.shop?.category ??
    seller?.email ??
    'EShop seller portal';

  return (
    <>
      <Link className="seller-sidebar-brand" href="/dashboard" aria-label="EShop seller dashboard">
        <span className="seller-sidebar-logo">E</span>
        <span className="seller-sidebar-brand-copy">
          <strong>eshop</strong>
          <small>SELLER</small>
        </span>
      </Link>

      <div className="seller-sidebar-shop">
        <span className="seller-shop-avatar" aria-hidden="true">
          {displayName.slice(0, 1).toUpperCase()}
        </span>
        <span className="seller-sidebar-shop-copy">
          <strong>{displayName}</strong>
          <small>{subtitle}</small>
        </span>
        <span className="seller-shop-status-dot" aria-hidden="true" />
      </div>

      <nav className="seller-workspace-nav" aria-label="Seller workspace navigation">
        {groups.map((group) => (
          <div className="seller-nav-group" key={group}>
            <p>{group}</p>
            {links
              .filter((link) => link.group === group)
              .map((link) => {
                const isActive = pathname === link.href ||
                  (link.href !== '/dashboard' && pathname.startsWith(`${link.href}/`));
                if (link.disabled) {
                  return <span className="seller-nav-link is-disabled" key={link.href}><span className="seller-nav-icon"><NavIcon label={link.label} /></span><span>{link.label}</span></span>;
                }
                return (
                  <Link
                    aria-current={isActive ? 'page' : undefined}
                    className={`seller-nav-link${isActive ? ' is-active' : ''}`}
                    href={link.href}
                    key={link.href}
                  >
                    <span className="seller-nav-icon"><NavIcon label={link.label} /></span>
                    <span>{link.label}</span>
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>

      <div className="seller-sidebar-footer">
        <p>Keep your shop moving.</p>
        <small>Products, promotions and payouts in one place.</small>
        <SellerLogoutButton />
      </div>
    </>
  );
}
