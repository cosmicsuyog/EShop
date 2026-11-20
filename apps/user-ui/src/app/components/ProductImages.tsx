'use client';

import Image from 'next/image';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ProductImagePlaceholder } from './ProductImagePlaceholder';

type ProductImage = {
  url: string;
};

type ProductImagesProps = {
  images: ProductImage[];
  title: string;
  fallbackLabel: string;
  variant: 'card' | 'detail';
};

type ZoomPoint = { left: number; top: number };

const imageKitUrl = (src: string, width: number) => {
  try {
    const url = new URL(src);
    if (url.hostname === 'ik.imagekit.io') url.searchParams.set('tr', `w-${width},q-85,f-auto`);
    return url.toString();
  } catch { return src; }
};

export function ImageZoom({
  src,
  zoomSrc = src,
  alt,
  fallbackLabel,
  onError,
}: {
  src: string;
  zoomSrc?: string;
  alt: string;
  fallbackLabel: string;
  onError?: () => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [zoomEnabled, setZoomEnabled] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [active, setActive] = useState(false);
  const [lensSize, setLensSize] = useState(120);
  const [point, setPoint] = useState<ZoomPoint>({ left: 0, top: 0 });
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [imageTop, setImageTop] = useState(0);
  const [mobileViewerOpen, setMobileViewerOpen] = useState(false);
  const [readyZoomSrc, setReadyZoomSrc] = useState(src);
  useEffect(() => {
    let cancelled = false;
    const image = new window.Image();
    image.onload = () => { if (!cancelled) setReadyZoomSrc(zoomSrc); };
    image.src = zoomSrc;
    return () => { cancelled = true; };
  }, [zoomSrc]);

  const measure = useCallback(() => {
    const element = frameRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const image = element.querySelector('img');
    if (!image?.naturalWidth) return;
    const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const nextLensSize = Math.min(width, height, Math.max(60, Math.min(180, width * 0.28)));
    setFrame({ width, height });
    setImageTop((rect.height - height) / 2);
    setLensSize(nextLensSize);
    setPoint((current) => ({
      left: Math.max(0, Math.min(current.left, Math.max(0, width - nextLensSize))),
      top: Math.max(0, Math.min(current.top, Math.max(0, height - nextLensSize))),
    }));
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const update = () => setZoomEnabled(!media.matches);
    update();
    media.addEventListener?.('change', update);
    window.addEventListener('resize', measure);
    return () => {
      media.removeEventListener?.('change', update);
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const handleMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!zoomEnabled || !imageReady || event.pointerType !== 'mouse') return;
    const element = frameRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    setPoint({
      left: Math.max(0, Math.min(event.clientX - rect.left - lensSize / 2, frame.width - lensSize)),
      top: Math.max(0, Math.min(event.clientY - rect.top - imageTop - lensSize / 2, frame.height - lensSize)),
    });
  };

  const zoomRatio = 360 / lensSize;
  const paneWidth = 360;
  const paneHeight = 360;
  const backgroundPosition = `${-(point.left * zoomRatio - paneWidth / 2 + lensSize * zoomRatio / 2)}px ${-(point.top * zoomRatio - paneHeight / 2 + lensSize * zoomRatio / 2)}px`;

  return (
    <>
      <div
        aria-label="Product image zoom area"
        className={`image-zoom-frame${active && zoomEnabled ? ' is-active' : ''}`}
        onClick={() => { if (!zoomEnabled) setMobileViewerOpen(true); }}
        onPointerEnter={() => { if (zoomEnabled && imageReady) setActive(true); }}
        onPointerLeave={() => setActive(false)}
        onPointerMove={handleMove}
        onKeyDown={(event) => { if (!zoomEnabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setMobileViewerOpen(true); } }}
        ref={frameRef}
        role={!zoomEnabled ? 'button' : undefined}
        tabIndex={!zoomEnabled ? 0 : undefined}
      >
        <Image
          alt={alt}
          className="product-image"
          fill
          onLoad={() => { setImageReady(true); measure(); }}
          onError={onError}
          sizes="(max-width: 767px) 100vw, 50vw"
          src={src}
          unoptimized
        />
        {!imageReady && <span className="product-image-fallback" aria-hidden="true">{fallbackLabel}</span>}
        {active && zoomEnabled && (
          <>
            <span className="image-zoom-lens" style={{ height: lensSize, left: point.left, top: point.top + imageTop, width: lensSize }} aria-hidden="true" />
            <span
              className="image-zoom-pane"
              style={{ backgroundImage: `url(${JSON.stringify(readyZoomSrc)})`, backgroundPosition, backgroundSize: `${frame.width * zoomRatio}px ${frame.height * zoomRatio}px` }}
              aria-hidden="true"
            />
          </>
        )}
      </div>
      <p className="image-zoom-hint">{zoomEnabled ? 'Roll over image to zoom in' : 'Tap image to view full screen'}</p>
      {mobileViewerOpen && (
        <div className="image-mobile-viewer" role="dialog" aria-modal="true" aria-label={`${alt} full-screen viewer`} onClick={() => setMobileViewerOpen(false)}>
          <button aria-label="Close image viewer" className="image-mobile-viewer-close" onClick={() => setMobileViewerOpen(false)} type="button"><X className="h-6 w-6" aria-hidden="true" /></button>
          <Image alt={alt} className="image-mobile-viewer-image" fill sizes="100vw" src={zoomSrc} unoptimized />
        </div>
      )}
    </>
  );
}

export default function ProductImages({
  images,
  title,
  fallbackLabel,
  variant,
}: ProductImagesProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const touchStart = useRef<number | null>(null);
  const swiped = useRef(false);
  const [failedImages, setFailedImages] = useState<Set<number>>(
    () => new Set()
  );
  const selectedImage = images[selectedIndex];
  const selectedImageFailed = failedImages.has(selectedIndex);

  const markImageFailed = (index: number) => {
    setFailedImages((current) => new Set(current).add(index));
  };

  return (
    <div className={`product-image-gallery is-${variant}`}
      onClickCapture={event => { if (swiped.current) { event.preventDefault(); event.stopPropagation(); swiped.current = false; } }}
      onTouchStart={event => { swiped.current = false; touchStart.current = event.touches[0].clientX; }}
      onTouchEnd={event => {
        if (touchStart.current !== null && images.length > 1) {
          const distance = event.changedTouches[0].clientX - touchStart.current;
          if (Math.abs(distance) > 40) { swiped.current = true; setSelectedIndex(index => (index + (distance < 0 ? 1 : -1) + images.length) % images.length); }
        }
        touchStart.current = null;
      }}>
      <div className="product-image-frame" data-state={!selectedImage ? 'empty' : selectedImageFailed ? 'error' : 'image'}>
        {selectedImage && !selectedImageFailed ? (
          variant === 'detail' ? (
            <ImageZoom
              alt={title}
              fallbackLabel={fallbackLabel}
              key={`${selectedImage.url}-${selectedIndex}`}
              src={imageKitUrl(selectedImage.url, 800)}
              zoomSrc={imageKitUrl(selectedImage.url, 1800)}
              onError={() => markImageFailed(selectedIndex)}
            />
          ) : (
            <Image
              alt={title}
              className="product-image"
              fill
              key={`${selectedImage.url}-${selectedIndex}`}
              onError={() => markImageFailed(selectedIndex)}
              sizes="(max-width: 560px) 100vw, 33vw"
              src={selectedImage.url}
              unoptimized
            />
          )
        ) : (
          <>
            <ProductImagePlaceholder title={title} variant={variant} />
            {selectedImageFailed && variant === 'detail' && (
              <button className="gallery-retry" type="button" onClick={() => setFailedImages(current => {
                const next = new Set(current);
                next.delete(selectedIndex);
                return next;
              })}>Retry image</button>
            )}
          </>
        )}
      </div>

      {variant === 'detail' && images.length > 1 && (
        <div className="product-image-thumbnails" aria-label="Product images">
          {images.map((image, index) => (
            <button
              aria-label={`Show product image ${index + 1}`}
              aria-pressed={selectedIndex === index}
              className={selectedIndex === index ? 'is-selected' : undefined}
              key={`${image.url}-${index}`}
              onClick={() => setSelectedIndex(index)}
              onMouseEnter={() => setSelectedIndex(index)}
              type="button"
            >
              {failedImages.has(index) ? (
                <span aria-hidden="true">{fallbackLabel}</span>
              ) : (
                <Image
                  alt=""
                  height={56}
                  onError={() => markImageFailed(index)}
                  src={imageKitUrl(image.url, 112)}
                  unoptimized
                  width={56}
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
