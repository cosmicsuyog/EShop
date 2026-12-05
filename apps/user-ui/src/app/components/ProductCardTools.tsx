'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, Heart } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { sendKafkaEvent } from '../actions/trackUser';

const favoritesChanged = () => window.dispatchEvent(new Event('eshop:favorites-changed'));

export function ProductCardTools({ slug, title, productId }: { slug: string; title: string; productId?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [favorite, setFavorite] = useState(false);
  const toggleFavorite = () => {
    const ids: string[] = JSON.parse(localStorage.getItem('eshop:favorites') ?? '[]');
    const next = favorite ? ids.filter((id) => id !== slug) : [...new Set([...ids, slug])];
    localStorage.setItem('eshop:favorites', JSON.stringify(next));
    setFavorite(!favorite);
    favoritesChanged();
    if (user && productId) {
      void sendKafkaEvent({
        productId,
        action: favorite ? 'remove_from_wishlist' : 'add_to_wishlist',
      }).catch(() => undefined);
    }
  };
  useEffect(() => {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem('eshop:favorites') ?? '[]');
      setFavorite(Array.isArray(ids) && ids.includes(slug));
    } catch { setFavorite(false); }
  }, [slug]);
  return (
    <div className="product-card-tools" aria-label={`${title} actions`}>
      <button aria-label={favorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`} aria-pressed={favorite} className={favorite ? 'is-favorite' : ''} onClick={(event) => { event.preventDefault(); event.stopPropagation(); toggleFavorite(); }} title="Favorite" type="button">
        <Heart aria-hidden="true" className="product-card-tool-icon" />
      </button>
      <button aria-label={`View ${title}`} onClick={(event) => { event.preventDefault(); event.stopPropagation(); router.push(`/product/${encodeURIComponent(slug)}`); }} title="Quick view" type="button">
        <Eye aria-hidden="true" className="product-card-tool-icon" />
      </button>
    </div>
  );
}
