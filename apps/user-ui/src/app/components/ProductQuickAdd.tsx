'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from './AuthProvider';

export function ProductQuickAdd({
  productId,
  productSlug,
  stock,
}: {
  productId: string;
  productSlug: string;
  stock: number;
}) {
  const { user, status, addToCart, cartError } = useAuth();
  const [isAdding, setIsAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const handleAdd = async () => {
    setIsAdding(true);
    setAdded(false);
    try {
      await addToCart(productId);
      setAdded(true);
    } catch {
      // The shared authentication context exposes the API error.
    } finally {
      setIsAdding(false);
    }
  };

  if (status === 'loading') {
    return <span className="quick-add-status" role="status">Checking account…</span>;
  }

  if (stock < 1) {
    return <button className="quick-add-button" disabled type="button">Sold out</button>;
  }

  if (!user) {
    return (
      <Link className="quick-add-button" href={`/login?next=${encodeURIComponent(`/product/${productSlug}`)}`}>
        Sign in to add
      </Link>
    );
  }

  return (
    <div className="quick-add-wrap">
      <button className="quick-add-button" disabled={isAdding} onClick={() => void handleAdd()} type="button">
        {isAdding ? 'Adding…' : added ? 'Added to bag' : 'Add to bag'}
      </button>
      {cartError && <span className="quick-add-error" role="alert">{cartError}</span>}
    </div>
  );
}
