'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { SellerDashboardNavigation } from '../../components/SellerDashboardNavigation';
import { useEffect, useState } from 'react';
import { SellerWebSocketProvider } from '../../context/websocket-context';

const storefrontUrl =
  process.env.NEXT_PUBLIC_USER_UI_URL ?? 'http://localhost:3000';

export default function SellerDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  return (
    <div className={`seller-dashboard-shell${sidebarOpen ? ' seller-sidebar-open' : ''}`}>
      <button aria-label="Open seller menu" className="seller-mobile-menu-toggle" onClick={() => setSidebarOpen(true)} type="button">
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </button>
      <button aria-label="Close seller menu" className="seller-mobile-sidebar-backdrop" onClick={() => setSidebarOpen(false)} type="button" />
      <aside className="seller-dashboard-sidebar" aria-label="Seller menu">
        <button aria-label="Close seller menu" className="seller-mobile-sidebar-close" onClick={() => setSidebarOpen(false)} type="button">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
        <SellerDashboardNavigation />
      </aside>
      <div className="seller-dashboard-main">
        <header className="seller-dashboard-topbar">
          <div>
            <p>SELLER CONSOLE</p>
            <strong>Manage your business</strong>
          </div>
          <Link href={storefrontUrl} rel="noreferrer" target="_blank">
            View storefront <span aria-hidden="true">↗</span>
          </Link>
        </header>
        <SellerWebSocketProvider><div className="seller-dashboard-content">{children}</div></SellerWebSocketProvider>
      </div>
    </div>
  );
}
