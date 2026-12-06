import { ImageOff } from 'lucide-react';

export function ProductImagePlaceholder({ title, variant = 'detail' }: { title: string; variant?: 'card' | 'detail' | 'cart' }) {
  return (
    <div aria-label={`${title}: No image available`} className={`product-image-placeholder is-${variant}`} role="img">
      <ImageOff aria-hidden="true" className="h-8 w-8" />
      <span>No image available</span>
    </div>
  );
}
