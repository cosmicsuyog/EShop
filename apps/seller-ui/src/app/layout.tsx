import './global.css';
import 'react-quill-new/dist/quill.snow.css';
import { SellerQueryProvider } from './components/SellerQueryProvider';

export const metadata = {
  title: 'EShop Seller',
  description: 'Manage your EShop seller account, products and payouts.',
};

export default function SellerRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><SellerQueryProvider>{children}</SellerQueryProvider></body>
    </html>
  );
}
