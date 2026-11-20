'use client';

import Link from 'next/link';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast, Toaster } from 'sonner';
import { useAuth } from './AuthProvider';
import { formatPrice } from '../lib/productFormatting';
import { getApiErrorMessage } from '../lib/authApi';
import type { CustomerCartItem } from '../lib/cartApi';

export function BagDrawer({ onClose }: { onClose: () => void }) {
  const { cart, cartLoading, cartError, updateCartQuantity, removeCartItem, refreshCart } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { el?.close(); document.body.style.overflow = overflow; };
  }, []);
  async function change(item: CustomerCartItem, quantity?: number) {
    setBusy(true);
    try {
      if (quantity === undefined) await removeCartItem(item.productId, item.variantId);
      else await updateCartQuantity(item.productId, quantity, item.variantId);
      toast.success(quantity === undefined ? 'Item removed from bag' : 'Bag updated', { toasterId: 'bag' });
    } catch (error) { toast.error(getApiErrorMessage(error), { toasterId: 'bag' }); }
    finally { setBusy(false); }
  }
  return <dialog className="shell-bag" ref={dialog} aria-labelledby="bag-heading" onCancel={onClose} onClick={e => { if (e.clientX < e.currentTarget.getBoundingClientRect().left) onClose(); }}>
    <Toaster id="bag" position="bottom-center" />
    <div className="bag-head"><h2 id="bag-heading">Your bag</h2><button className="shell-pill" aria-label="Close bag" onClick={onClose}><X /></button></div>
    <div className="bag-lines">{cartLoading ? <p role="status">Loading your bag…</p> : cartError ? <p>{cartError} <button onClick={refreshCart}>Try again</button></p> : !cart?.items.length ? <p>Your bag is empty.</p> : cart.items.map(item => {
      const otherQuantity = cart.items.filter(line => line.productId === item.productId && line.id !== item.id).reduce((sum, line) => sum + line.quantity, 0);
      const limit = Math.min(10, (item.product?.stock ?? 0) - otherQuantity);
      return <div className="bag-line" key={item.id}><strong>{item.product?.title ?? 'Unavailable product'}</strong><span>{formatPrice(item.lineSubtotal)}</span><div>
        <button disabled={busy || !item.available || item.quantity <= 1} aria-label="Decrease quantity" onClick={() => change(item, item.quantity - 1)}><Minus /></button>
        <span>{item.quantity}</span>
        <button disabled={busy || !item.available || item.quantity >= limit} aria-label="Increase quantity" onClick={() => change(item, item.quantity + 1)}><Plus /></button>
        <button disabled={busy} aria-label={'Remove ' + (item.product?.title ?? 'product')} onClick={() => change(item)}><Trash2 /></button></div></div>;
    })}</div>
    <div className="bag-bottom"><p><strong>Total</strong><strong>{formatPrice(cart?.subtotal ?? 0)}</strong></p><Link href="/cart" onClick={onClose}>View bag</Link><button disabled>Checkout coming soon</button></div>
  </dialog>;
}
