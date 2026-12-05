import './global.css';
import { AuthProvider } from './components/AuthProvider';
import { QueryProvider } from './components/QueryProvider';

export const metadata = {
  title: 'EShop | Product Catalog',
  description: 'Browse the EShop product catalog.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>
          <AuthProvider>{children}</AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
