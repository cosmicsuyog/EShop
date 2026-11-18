'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { Heart, LoaderCircle, ShoppingCart, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from './AuthProvider';
import { getApiErrorMessage } from '../lib/authApi';

export const quantityLimit = (stock: number, inCart = 0) => Math.max(0, Math.min(10, Math.floor(stock)) - inCart);

export function ProductBuyControls({ productId, productSlug, stock }: {
  productId: string; productSlug: string; stock: number;
}) {
  const { addToCart, status, cart } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [favorite, setFavorite] = useState(false);
  const [delivery, setDelivery] = useState('');
  const inCart = cart?.items.reduce((total, item) => total + (item.productId === productId ? item.quantity : 0), 0) ?? 0;
  const maximum = quantityLimit(stock, inCart);
  useEffect(() => {
    const date = (days: number) => {
      const value = new Date(); value.setDate(value.getDate() + days);
      return value.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    };
    setDelivery(`${date(3)} – ${date(7)}`);
    try { setFavorite(JSON.parse(localStorage.getItem('eshop:favorites') ?? '[]').includes(productSlug)); } catch { setFavorite(false); }
  }, [productSlug]);
  const purchase = async (buyNow: boolean) => {
    if (pending || maximum === 0) return;
    setPending(true);
    try {
      await addToCart(productId, Math.min(quantity, maximum));
      toast.success('Added to your cart', { action: { label: 'View cart', onClick: () => router.push('/cart') } });
      if (buyNow) router.push('/cart');
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        router.push(`/login?returnUrl=${encodeURIComponent(`/product/${productSlug}`)}`);
      } else if (axios.isAxiosError(error) && error.response?.status === 429) {
        const retry = error.response.headers['retry-after'];
        const seconds = Number.isFinite(Number(retry)) ? Math.max(1, Math.ceil(Number(retry))) : Math.max(1, Math.ceil((Date.parse(String(retry)) - Date.now()) / 1000) || 60);
        toast.error(`You're doing that too fast. Try again in ${seconds} seconds`);
      } else if (axios.isAxiosError(error)) {
        const data = error.response?.data;
        const messages: Record<string, string> = {
          EXCEEDS_STOCK: `Only ${data?.maxAllowed ?? 0} more available`,
          OUT_OF_STOCK: 'This product is out of stock',
          OWN_PRODUCT: 'You cannot add a product from your own shop',
          PRODUCT_UNAVAILABLE: 'This product is no longer available',
        };
        toast.error(messages[data?.code] ?? getApiErrorMessage(error));
      } else toast.error(getApiErrorMessage(error));
    } finally { setPending(false); }
  };
  const toggleFavorite = () => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem('eshop:favorites') ?? '[]');
      const ids = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
      localStorage.setItem('eshop:favorites', JSON.stringify(favorite ? ids.filter(id => id !== productSlug) : [...new Set([...ids, productSlug])]));
      setFavorite(!favorite);
      window.dispatchEvent(new Event('eshop:favorites-changed'));
    } catch { toast.error('Could not update your wishlist. Please try again.'); }
  };
  return <div className="pdp-purchase-actions">
    <p className="pdp-delivery"><Truck className="h-4 w-4" aria-hidden="true" /><span>FREE delivery {delivery}<small>Estimated</small></span></p>
    <p className={`pdp-stock ${maximum === 0 ? 'is-empty' : stock <= 5 ? 'is-low' : ''}`}>{stock <= 0 ? 'Out of stock' : maximum === 0 ? 'Maximum quantity already in your cart' : stock <= 5 ? `Only ${stock} left` : 'In stock'}</p>
    <label className="pdp-quantity">Quantity<select aria-label="Quantity" value={Math.min(quantity, maximum)} disabled={maximum === 0 || pending} onChange={event => setQuantity(Number(event.target.value))}>{maximum === 0 ? <option value={0}>0</option> : Array.from({ length: maximum }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label>
    <button className="pdp-primary" disabled={pending || maximum === 0 || status === 'loading'} onClick={() => void purchase(false)} type="button">{pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShoppingCart className="h-4 w-4" aria-hidden="true" />}Add to cart</button>
    <button className="pdp-secondary" disabled={pending || maximum === 0 || status === 'loading'} onClick={() => void purchase(true)} type="button">Buy now</button>
    <button className="pdp-wishlist" aria-pressed={favorite} onClick={toggleFavorite} type="button"><Heart className={`h-4 w-4${favorite ? ' fill-current' : ''}`} aria-hidden="true" />{favorite ? 'Saved to wishlist' : 'Add to wishlist'}</button>
  </div>;
}
