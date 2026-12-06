'use client';

import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { useState } from 'react';

export type ShopCardShop = {
  id: string;
  name: string;
  bio?: string | null;
  description?: string | null;
  avatar?: string | null;
  coverBanner?: string | null;
  address?: string | null;
  followers?: unknown[];
  rating?: number | null;
  category?: string | null;
};

export type ShopCardProps = { shop: ShopCardShop };

export function ShopCard({ shop }: ShopCardProps) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const cover = shop.coverBanner && !coverFailed;
  const avatar = shop.avatar && !avatarFailed;

  return (
    <article className="shop-card">
      <div className="shop-card-cover">
        {cover ? <img alt="" onError={() => setCoverFailed(true)} src={shop.coverBanner ?? ''} /> : <span aria-hidden="true" className="shop-card-cover-fallback" />}
      </div>
      <div className="shop-card-avatar">
        {avatar ? <img alt={`${shop.name} avatar`} onError={() => setAvatarFailed(true)} src={shop.avatar ?? ''} /> : <span aria-hidden="true">{shop.name.slice(0, 1).toUpperCase()}</span>}
      </div>
      <div className="shop-card-info">
        <h2>{shop.name}</h2>
        <p className="shop-card-followers">{shop.followers?.length ?? 0} followers</p>
        {shop.address && <p className="shop-card-address"><MapPin aria-hidden="true" className="shop-card-icon" /><span title={shop.address}>{shop.address}</span></p>}
        <p className="shop-card-rating">Rating: {typeof shop.rating === 'number' ? shop.rating.toFixed(1) : 'N/A'}</p>
        {shop.category && <span className="shop-card-category">{shop.category}</span>}
        <Link className="shop-card-link" href={`/shop/${encodeURIComponent(shop.id)}`}>
          Visit Shop <ArrowRight aria-hidden="true" className="shop-card-icon" />
        </Link>
      </div>
    </article>
  );
}

export default ShopCard;
