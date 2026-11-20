import './global.css';
import './store-shell.css';
import localFont from 'next/font/local';
import { StoreHeader, StoreFooter } from './components/StoreHeader';

const geist = localFont({
  src: '../../../../node_modules/next/dist/client/components/react-dev-overlay/font/geist-latin.woff2',
  variable: '--font-geist',
  weight: '100 900',
  display: 'swap',
});

const initialTheme = `try{const t=localStorage.getItem('eshop-theme');document.documentElement.dataset.theme=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch{}`;
import { AuthProvider } from './components/AuthProvider';
import { Toaster } from 'sonner';

export const metadata = {
  title: 'EShop | Thoughtful finds, everyday',
  description:
    'Explore products from EShop sellers, manage your account, and keep your selections in a personal shopping cart.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: initialTheme }} /></head>
      <body>
          <AuthProvider><StoreHeader />{children}<StoreFooter /></AuthProvider>
          <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
