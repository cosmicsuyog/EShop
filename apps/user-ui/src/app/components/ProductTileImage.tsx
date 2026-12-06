import Image from 'next/image';
import { ImageOff } from 'lucide-react';

type ProductTileImageProps = {
  image?: { url?: string | null } | null;
  title: string;
  sizes: string;
};

/**
 * Compact product media used by the homepage tiles. It deliberately follows
 * the catalog gallery's working ImageKit path: render the stored URL directly
 * and bypass Next's server-side image optimizer.
 */
export function ProductTileImage({ image, title, sizes }: ProductTileImageProps) {
  if (!image?.url) {
    return (
      <span aria-label={`${title}: No image available`} className="product-tile-placeholder" role="img">
        <ImageOff aria-hidden="true" />
        <span>No image available</span>
      </span>
    );
  }

  return (
    <Image
      alt={title}
      className="product-tile-photo"
      fill
      sizes={sizes}
      src={image.url}
      unoptimized
    />
  );
}
