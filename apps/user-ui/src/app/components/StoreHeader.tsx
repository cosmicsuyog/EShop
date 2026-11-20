'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Heart, Menu, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { ThemeToggle } from './ThemeToggle';
import { BagDrawer } from './BagDrawer';
import { authApi } from '../lib/authApi';

const pages = [
  { label: 'Home', href: '/', section: 'top' },
  { label: 'Products', href: '/products', section: 'shop' },
  { label: 'Just in', href: '/products#new', section: 'new' },
  { label: 'Sell', href: '/#sell', section: 'sell' },
];
const sellerUrl = process.env.NEXT_PUBLIC_SELLER_SERVER_URI ?? process.env.NEXT_PUBLIC_SELLER_UI_URL ?? 'http://localhost:3001';

function SearchBox({ close }: { close: () => void }) {
  const [term, setTerm] = useState('');
  const [matches, setMatches] = useState<{ slug: string; title: string }[]>([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    if (!term.trim()) { setMatches([]); setMessage(''); return; }
    setMatches([]);
    setMessage('Searching…');
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await authApi.get('/product/api/search-products', { params: { q: term.trim() }, signal: controller.signal });
        if (!controller.signal.aborted) {
          setMatches(data.products);
          setMessage(data.products.length ? '' : 'No matching products.');
        }
      } catch {
        if (!controller.signal.aborted) setMessage('Search is unavailable.');
      }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term]);
  return <div className="shell-search" role="search">
    <Search aria-hidden="true" /><input autoFocus aria-label="Search products" placeholder="Search the collection" type="search" value={term} onChange={e => setTerm(e.target.value)} />
    <button aria-label="Close search" onClick={close}><X /></button>
    {term.trim() && <div className="shell-results"><span role="status">{message}</span>{matches.map(item => <Link onClick={close} href={'/product/' + encodeURIComponent(item.slug)} key={item.slug}>{item.title}</Link>)}</div>}
  </div>;
}

export function StoreHeader() {
  const pathname = usePathname();
  const { user, cart, pendingCartQuantity } = useAuth();
  const [panel, setPanel] = useState<'menu' | 'search' | 'bag' | null>(null);
  const [small, setSmall] = useState(false);
  const [section, setSection] = useState('');
  const [favorites, setFavorites] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const links = useRef<HTMLElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [indicator, setIndicator] = useState({ width: 0, left: 0 });
  const count = (cart?.itemCount ?? 0) + (user ? pendingCartQuantity ?? 0 : 0);
  useEffect(() => {
    const sync = () => {
      try { const list = JSON.parse(localStorage.getItem('eshop:favorites') ?? '[]'); setFavorites(Array.isArray(list) ? list.length : 0); }
      catch { setFavorites(0); }
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('eshop:favorites-changed', sync);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('eshop:favorites-changed', sync); };
  }, []);
  useEffect(() => {
    setPanel(null);
    const update = () => {
      setSmall(window.scrollY > 60);
      let current = pathname === '/' ? 'top' : pathname?.startsWith('/product') ? 'shop' : '';
      for (const { section: id } of pages) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 100) current = id;
      }
      if (window.location.hash === '#new' && pathname === '/products') current = 'new';
      if (pathname === '/' && window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = 'sell';
      setSection(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('hashchange', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('hashchange', update); };
  }, [pathname]);
  useEffect(() => {
    const measure = () => {
      const active = links.current?.querySelector<HTMLAnchorElement>('[aria-current]');
      setIndicator({ left: active?.offsetLeft ?? 0, width: active?.offsetWidth ?? 0 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (links.current) observer.observe(links.current);
    return () => observer.disconnect();
  }, [section]);
  useEffect(() => {
    if (!panel || panel === 'bag') return;
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPanel(null); nav.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus(); } };
    const outside = (e: PointerEvent) => { if (!nav.current?.contains(e.target as Node)) setPanel(null); };
    window.addEventListener('keydown', escape);
    window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('keydown', escape); window.removeEventListener('pointerdown', outside); };
  }, [panel]);
  const account = user ? <Link className="shell-avatar" href="/account" aria-label={'Account: ' + user.name}>{user.name.slice(0,1).toUpperCase()}</Link> : <><Link href="/login">Sign in</Link><Link href="/register">Create account</Link></>;
  const navigation = pages.map(item => <Link key={item.section} href={item.href} aria-current={section === item.section ? 'location' : undefined} onClick={() => setPanel(null)}>{item.label}</Link>);
  return <>
    <header ref={nav} className="shell-nav" data-home={pathname === '/'} data-small={small} data-search={panel === 'search'}>
      <Link className="shell-logo" href="/" aria-label="eshop home"><i />eshop</Link>
      <nav className="shell-links" ref={links} aria-label="Main"><span aria-hidden="true" style={{ width: indicator.width, transform: 'translateX(' + indicator.left + 'px)' }} />{navigation}</nav>
      <div className="shell-actions">
        <button ref={searchButton} className="shell-pill" aria-label="Search" aria-expanded={panel === 'search'} onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search /></button>
        {panel === 'search' && <SearchBox close={() => { setPanel(null); searchButton.current?.focus(); }} />}
        <Link className="shell-pill" aria-label={'Favorites, ' + favorites + ' items'} href="/favorites"><Heart /><span>{favorites}</span></Link>
        <button className="shell-pill" aria-label={'Cart, ' + count + ' items'} onClick={() => setPanel('bag')}>Bag<span>{count}</span></button>
        <div className="shell-account">{account}</div>
        <ThemeToggle />
        <button className="shell-pill shell-burger" aria-label="Menu" aria-expanded={panel === 'menu'} aria-controls="mobile-navigation" onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>{panel === 'menu' ? <X /> : <Menu />}</button>
      </div>
      {panel === 'menu' && <nav className="shell-mobile" id="mobile-navigation" aria-label="Mobile navigation">{navigation}{account}</nav>}
    </header>
    {panel === 'bag' && <BagDrawer onClose={() => setPanel(null)} />}
  </>;
}

export function StoreFooter() {
  const { user, clearSession } = useAuth();
  const router = useRouter();
  async function signOut() {
    try { await authApi.post('/api/auth/logout-user'); clearSession(); router.replace('/login?logout=success'); }
    catch { toast.error('Could not sign out. Please try again.'); }
  }
  return <footer className="shell-footer" id="sell"><div className="shell-foot-inner">
    <div className="shell-columns">
      <div><h2>eshop</h2><p>Thoughtful finds, everyday. A marketplace for things worth keeping.</p></div>
      <div><h3>Pages</h3><Link href="/">Home</Link><Link href="/products">Products</Link><Link href="/products#new">Just in</Link><a href={sellerUrl + '/signup'}>Open your shop</a></div>
      <div><h3>Account</h3><Link href="/favorites">Saved items</Link><Link href="/cart">Your bag</Link>{user ? <button onClick={signOut}>Sign out</button> : <Link href="/login">Sign in</Link>}</div>
    </div>
    <div className="shell-wordmark" aria-hidden="true">eshop</div>
    <div className="shell-legal"><span>© {new Date().getFullYear()} eshop</span><span>Prices in Indian rupees.</span></div>
  </div></footer>;
}
