import type { ReactNode } from 'react';
import SidebarWrapper from './SidebarWrapper';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <div className="admin-shell"><aside className="admin-sidebar"><SidebarWrapper /></aside><main className="admin-main">{children}</main></div>;
}
