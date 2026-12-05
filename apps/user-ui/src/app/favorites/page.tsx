import { FavoritesCatalog } from '../components/FavoritesCatalog';

export const metadata = {
  title: 'Favorites | EShop',
  description: 'Your saved EShop products.',
};

export default function FavoritesPage() {
  return (
    <main className="store-shell favorites-page">
      <FavoritesCatalog />
    </main>
  );
}
