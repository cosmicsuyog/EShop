'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Heart, Package, Search } from 'lucide-react';
import { ProductTileImage } from './ProductTileImage';
import { formatPrice, getDiscountPercent } from '../lib/productFormatting';
import { loadGsap } from '../lib/gsap';

export type HomeProduct = {
  id: string;
  slug: string;
  title: string;
  category: string;
  subcategory?: string | null;
  sale_price: number;
  regular_price?: number | null;
  images?: { url: string }[];
  stock?: number;
  ratingAverage?: number;
  ratingCount?: number;
};
export type HomeData = { products: HomeProduct[]; categories: string[] };
export const getTickerRepeatCount = (
  viewportWidth: number,
  copyWidth: number
) => Math.max(1, Math.ceil((viewportWidth * 1.25) / Math.max(1, copyWidth)));

const palette = [
  'var(--k1)',
  'var(--k2)',
  'var(--k3)',
  'var(--k4)',
  'var(--k5)',
  'var(--k6)',
];
const words = (text: string) =>
  text.split(' ').map((word, index) => (
    <span className="w" key={`${word}-${index}`} aria-hidden="true">
      <span className="i">{word}</span>
    </span>
  ));

function Tile({ product, index }: { product: HomeProduct; index: number }) {
  const image = product.images?.[0]?.url;
  const discount = getDiscountPercent(
    product.sale_price,
    product.regular_price ?? product.sale_price
  );
  return (
    <div className="tl" style={{ background: palette[index % palette.length] }}>
      <div className={`tile-image${image ? ' has-image' : ' has-placeholder'}`}>
        {product.id.startsWith('category:') ? <Package aria-hidden="true" size={64} /> : image ? (
          <ProductTileImage image={product.images?.[0]} sizes="(max-width: 1000px) 45vw, 20vw" title={product.title} />
        ) : (
          <ProductTileImage sizes="(max-width: 1000px) 45vw, 20vw" title={product.title} />
        )}
      </div>
      <div>
        <b>{product.title}</b>
        <br />
        <span>
          {product.id.startsWith('category:') ? `${product.stock ?? 0} ${(product.stock ?? 0) === 1 ? 'product' : 'products'}` : formatPrice(product.sale_price)}
          {discount ? ` · ${discount}% off` : ''}
        </span>
      </div>
    </div>
  );
}

export function FeaturedProductCard({ product, index }: { product: HomeProduct; index: number }) {
  const image = product.images?.[0]?.url;
  const discount = getDiscountPercent(product.sale_price, product.regular_price ?? product.sale_price);
  const soldOut = (product.stock ?? 1) < 1;
  return <article className="card"><div className={`ph${image ? ' has-image' : ' has-placeholder'}`} style={{ background: palette[index % palette.length] }}><span className="em"><ProductTileImage image={product.images?.[0]} sizes="(max-width: 1000px) 45vw, 20vw" title={product.title} /></span><span className="tg l">{soldOut ? 'Sold out' : 'In stock'}</span>{discount > 0 && <span className="tg r">{discount}% off</span>}{soldOut && <div className="sold">Sold out</div>}<button className="qa" disabled={soldOut} type="button">Add to bag</button><button aria-label={`Save ${product.title}`} className="hrt" aria-pressed="false" type="button"><Heart aria-hidden="true" /></button></div><div className="bd"><span className="cat">{product.category}{product.subcategory ? ` / ${product.subcategory}` : ''}</span><h3>{product.title}</h3><div className="pr"><b>{formatPrice(product.sale_price)}</b>{(product.regular_price ?? product.sale_price) > product.sale_price && <s>{formatPrice(product.regular_price ?? product.sale_price)}</s>}{(product.ratingCount ?? 0) > 0 && <em>★ {product.ratingAverage?.toFixed(1) ?? '0.0'} ({product.ratingCount})</em>}</div></div></article>;
}

export default function HomeStageTwo({ data }: { data: HomeData }) {
  const root = useRef<HTMLElement>(null);
  const tickerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [counter, setCounter] = useState(0);
  const [loaderVisible, setLoaderVisible] = useState(true);
  const [tickerRepeats, setTickerRepeats] = useState(1);
  const products = data.products;
  const tickerNames = Array.from({ length: tickerRepeats }, () => data.categories).flat();
  const discount = Math.max(
    0,
    ...products.map((p) =>
      getDiscountPercent(p.sale_price, p.regular_price ?? p.sale_price)
    )
  );
  useEffect(() => {
    let dispose: () => void = () => undefined;
    let failsafe: number | undefined;
    let disposed = false;
    void loadGsap().then(({ gsap, ScrollTrigger }) => {
      const element = root.current;
      if (!element || disposed) return;
      const media = gsap.matchMedia();
      const parameters = new URLSearchParams(location.search);
      const allowTestOverride = process.env.NODE_ENV !== 'production';
      const forceMotion =
        allowTestOverride && parameters.get('motion') === 'force';
      const forceLoader = allowTestOverride && parameters.get('loader') === '1';
      const reducedMotion =
        matchMedia('(prefers-reduced-motion: reduce)').matches && !forceMotion;
      if (reducedMotion) {
        setLoaderVisible(false);
        (
          window as Window & {
            __homeAnimationState?: {
              triggerCount: number;
              reducedMotion: boolean;
            };
          }
        ).__homeAnimationState = { triggerCount: 0, reducedMotion: true };
        dispose = () => media.revert();
        return;
      }
      media.add(
        forceMotion ? 'all' : '(prefers-reduced-motion: no-preference)',
        () => {
          if (
            !forceLoader &&
            (sessionStorage.getItem('eshop-loader-seen') ||
              parameters.has('noloader'))
          ) {
            setLoaderVisible(false);
            return;
          }
          const cleanup: Array<() => void> = [];
          const context = gsap.context(() => {
            const navigation = document.querySelector<HTMLElement>('.shell-nav');
            const navigationItems = navigation?.querySelectorAll<HTMLElement>('.shell-logo,.shell-links a,.shell-actions>*');
            const loader = element.querySelector<HTMLElement>('#ld');
            const completeLoader = () => {
              sessionStorage.setItem('eshop-loader-seen', 'true');
              setLoaderVisible(false);
            };
            gsap.set(loader, { opacity: 1 });
            const value = { v: 0 };
            const timeline = gsap.timeline();
            timeline
              .to(value, {
                v: 100,
                duration: 1.4,
                ease: 'power2.inOut',
                onUpdate: () => setCounter(Math.round(value.v)),
              })
              .to('#ldn', { opacity: 0, duration: 0.25 }, '+=.1')
              .to('#ld i:first-child', {
                yPercent: -100,
                duration: 0.9,
                ease: 'power4.inOut',
              })
              .to(
                '#ld i:nth-child(2)',
                { yPercent: 100, duration: 0.9, ease: 'power4.inOut' },
                '<'
              )
              .from(
                navigation,
                { y: -90, opacity: 0, duration: 1, ease: 'power4.out' },
                '-=.45'
              )
              .from(
                navigationItems ?? [],
                {
                  y: -14,
                  opacity: 0,
                  duration: 0.6,
                  stagger: 0.05,
                  ease: 'power3.out',
                },
                '-=.7'
              )
              .from(
                '.eb',
                { y: 20, opacity: 0, duration: 0.7, ease: 'power3.out' },
                '-=.7'
              )
              .from(
                '#hl .i',
                {
                  yPercent: 118,
                  rotate: 4,
                  duration: 1.15,
                  stagger: 0.09,
                  ease: 'power4.out',
                },
                '-=.5'
              )
              .from(
                '.rv0:not(.eb)',
                {
                  y: 30,
                  opacity: 0,
                  duration: 0.8,
                  stagger: 0.09,
                  ease: 'power3.out',
                },
                '-=.8'
              )
              .from(
                '.tl',
                {
                  y: 90,
                  opacity: 0,
                  scale: 0.92,
                  duration: 1.1,
                  stagger: 0.06,
                  ease: 'power3.out',
                },
                '-=1.3'
              );
            timeline.eventCallback('onComplete', completeLoader);
            failsafe = window.setTimeout(() => {
              if (timeline.progress() < 1) timeline.progress(1);
              completeLoader();
            }, 7000);
            (
              [
                ['.o1', 60, 40, 9],
                ['.o2', -50, 30, 11],
                ['.o3', 40, -30, 13],
              ] as [string, number, number, number][]
            ).forEach(([selector, x, y, duration]) =>
              gsap.to(selector, {
                x,
                y,
                duration,
                yoyo: true,
                repeat: -1,
                ease: 'sine.inOut',
              })
            );
            gsap.to('.orb', {
              yPercent: 20,
              ease: 'none',
              scrollTrigger: {
                trigger: '.heroS',
                start: 'top top',
                end: 'bottom top',
                scrub: true,
              },
            });
            gsap.to('#c1', {
              yPercent: -50,
              duration: 36,
              repeat: -1,
              ease: 'none',
            });
            gsap.fromTo(
              '#c2',
              { yPercent: -50 },
              { yPercent: 0, duration: 36, repeat: -1, ease: 'none' }
            );
            const mouseParallax = gsap.quickTo('#vm', 'x', {
              duration: 0.9,
              ease: 'power3',
            });
            const hero = element.querySelector<HTMLElement>('.hero');
            const moveTiles = (event: MouseEvent) =>
              mouseParallax(-((event.clientX / innerWidth - 0.5) * 26));
            hero?.addEventListener('mousemove', moveTiles);
            cleanup.push(() =>
              hero?.removeEventListener('mousemove', moveTiles)
            );
            if (matchMedia('(hover: hover) and (min-width: 900px)').matches) {
              element
                .querySelectorAll<HTMLElement>('.mag')
                .forEach((button) => {
                  const moveButton = (event: MouseEvent) => {
                    const bounds = button.getBoundingClientRect();
                    gsap.to(button, {
                      x:
                        (event.clientX - bounds.left - bounds.width / 2) * 0.28,
                      y: (event.clientY - bounds.top - bounds.height / 2) * 0.4,
                      duration: 0.3,
                    });
                  };
                  const resetButton = () =>
                    gsap.to(button, {
                      x: 0,
                      y: 0,
                      duration: 0.8,
                      ease: 'elastic.out(1,.4)',
                    });
                  button.addEventListener('mousemove', moveButton);
                  button.addEventListener('mouseleave', resetButton);
                  cleanup.push(() => {
                    button.removeEventListener('mousemove', moveButton);
                    button.removeEventListener('mouseleave', resetButton);
                  });
                });
            }
            const tickerTrack = element.querySelector<HTMLElement>('.tk>div');
            const tickerCopy = tickerTrack?.querySelector<HTMLElement>('[data-ticker-copy]');
            const ticker = gsap.to(tickerTrack, {
              xPercent: -100,
              repeat: -1,
              duration: Math.max(1, (tickerCopy?.scrollWidth ?? 1) / (1000 / 36)),
              ease: 'none',
            });
            ScrollTrigger.create({
              start: 0,
              end: 'max',
              onUpdate: (state) => {
                gsap.to(ticker, {
                  timeScale:
                    Math.min(6, 1 + Math.abs(state.getVelocity()) / 350) *
                    (state.direction < 0 ? -1 : 1),
                  duration: 0.2,
                  overwrite: true,
                });
                gsap.to(ticker, {
                  timeScale: 1,
                  duration: 1.2,
                  delay: 0.2,
                  overwrite: false,
                });
              },
            });
            element
              .querySelectorAll<HTMLElement>('[data-to]')
              .forEach((node) => {
                const count = { v: 0 };
                node.textContent = '0';
                ScrollTrigger.create({
                  trigger: node,
                  start: 'top 92%',
                  once: true,
                  onEnter: () =>
                    gsap.to(count, {
                      v: Number(node.dataset.to),
                      duration: 1.6,
                      ease: 'power2.out',
                      onUpdate: () => {
                        node.textContent = String(Math.round(count.v));
                      },
                    }),
                });
              });
            document.fonts.ready.then(() => ScrollTrigger.refresh());
          }, element);
          (
            window as Window & {
              __homeAnimationState?: {
                triggerCount: number;
                reducedMotion: boolean;
              };
            }
          ).__homeAnimationState = {
            triggerCount: ScrollTrigger.getAll().length,
            reducedMotion: false,
          };
          return () => {
            if (failsafe) clearTimeout(failsafe);
            cleanup.forEach((remove) => remove());
            context.revert();
          };
        }
      );
      dispose = () => media.revert();
    });
    return () => {
      disposed = true;
      if (failsafe) clearTimeout(failsafe);
      dispose();
    };
  }, [products.length, data.categories.length]);
  useEffect(() => {
    const ticker = tickerRef.current;
    if (!ticker || data.categories.length === 0) return;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      const copy = ticker.querySelector<HTMLElement>('[data-ticker-copy]');
      if (!copy) return;
      const next = getTickerRepeatCount(
        window.innerWidth,
        copy.scrollWidth / tickerRepeats
      );
      if (next !== tickerRepeats) setTickerRepeats(next);
    };
    const schedule = () => { if (timeout) clearTimeout(timeout); timeout = setTimeout(measure, 100); };
    const observer = new ResizeObserver(schedule);
    observer.observe(ticker);
    void document.fonts.ready.then(measure);
    measure();
    return () => { observer.disconnect(); if (timeout) clearTimeout(timeout); };
  }, [data.categories, tickerRepeats]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    location.assign(`/products?q=${encodeURIComponent(query)}`);
  };
  const distinctProducts = Array.from(new Map(products.filter(product => product.images?.[0]?.url).map(product => [product.id, product])).values());
  const categoryTiles: HomeProduct[] = data.categories.map((category, index) => ({ id: `category:${category}`, slug: `category-${index}`, title: category, category, sale_price: 0, regular_price: 0, stock: products.filter(product => product.category === category).length, images: [] }));
  const tiles = [...distinctProducts, ...categoryTiles].slice(0, Math.max(4, distinctProducts.length));
  const firstSeed = tiles.filter((_, index) => index % 2 === 0);
  const secondSeed = tiles.filter((_, index) => index % 2 === 1);
  const first = [...firstSeed, ...firstSeed];
  const second = [...secondSeed, ...secondSeed];
  const metric = [
    [products.length, 'Products in the catalog'],
    [data.categories.length, 'Departments'],
    [
      products.filter(
        (p) =>
          getDiscountPercent(p.sale_price, p.regular_price ?? p.sale_price) > 0
      ).length,
      'Products on sale',
    ],
    [discount, 'Biggest discount, %'],
  ];
  return (
    <main className="eshop-home" id="top" ref={root}>
      {loaderVisible && (
        <div id="ld" aria-hidden="true">
          <i />
          <i />
          <b id="ldn">{counter}</b>
        </div>
      )}
      <div className="heroS">
        <div className="orb o1" />
        <div className="orb o2" />
        <div className="orb o3" />
        <section className="hero wrap">
          <div className="hl">
            <span className="eb rv0">
              <i />A marketplace for everyday finds
            </span>
            <h1 id="hl" aria-label="Find something worth keeping.">
              <span className="ln">{words('Find something')}</span>
              <span className="ln">{words('worth keeping.')}</span>
            </h1>
            <p className="sub rv0">
              Browse products from eshop sellers, then keep your picks in a bag
              that stays with your account.
            </p>
            <form className="hs rv0" onSubmit={submit}>
              <Search aria-hidden="true" size={18} />
              <input
                aria-label="Search the collection"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Try “coffee”, “lamp” or “mug”"
                type="search"
                value={query}
              />
              <button className="btn mag" type="submit">
                Search
              </button>
            </form>
            <div className="qc rv0">
              {data.categories.slice(0, 5).map((category) => (
                <button
                  key={category}
                  onClick={() =>
                    location.assign(
                      `/products?category=${encodeURIComponent(category)}`
                    )
                  }
                  type="button"
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="btns rv0">
              <Link className="btn mag" href="/products">
                Explore the collection
              </Link>
              <a
                className="btn o mag"
                href={
                  (process.env.NEXT_PUBLIC_SELLER_UI_URL ??
                    'http://localhost:3001') + '/signup'
                }
              >
                Open your shop
              </a>
            </div>
            <div className="hm rv0">
              {[
                [products.length, 'products'],
                [data.categories.length, 'departments'],
                [discount + '%', 'top discount'],
              ].map(([value, label]) => (
                <div key={label as string}>
                  <b>{value}</b>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="vm" id="vm" aria-label="Featured products">
            <div className="col" id="c1">
              {first.map((product, index) => (
                <Tile
                  index={index}
                  key={`a-${product.id}-${index}`}
                  product={product}
                />
              ))}
            </div>
            <div className="col" id="c2">
              {second.map((product, index) => (
                <Tile
                  index={index + 2}
                  key={`b-${product.id}-${index}`}
                  product={product}
                />
              ))}
            </div>
          </div>
        </section>
      </div>
      <div className="tk" aria-hidden="true" ref={tickerRef}>
        <div>
          {[0, 1].map(copy => <span className="ticker-copy" data-ticker-copy={copy === 0 ? '' : undefined} key={copy}>{tickerNames.map((category, index) => <span key={`${copy}-${category}-${index}`}>{category}</span>)}</span>)}
        </div>
      </div>
      <section className="wrap">
        <div className="stats">
          {metric.map(([value, label]) => (
            <div className="rv" key={label as string}>
              <b data-to={value}>{value}</b>
              <span className="sm">{label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="sec wrap" id="shop"><div className="sh"><h2 className="sp2" aria-label="Featured products">{words('Featured products')}</h2><p>{products.length} items in all products</p></div><div className="shop"><aside className="side"><input aria-label="Search products" placeholder="Search the collection" type="search" /><div><h4>Departments</h4><div className="dl"><button aria-pressed="true" type="button">All products<em>{products.length}</em></button>{data.categories.map(category => <button aria-pressed="false" key={category} type="button">{category}<em>{products.filter(product => product.category === category).length}</em></button>)}</div></div><div><h4>Sort by</h4><select aria-label="Sort products"><option>Featured</option><option>Price: low to high</option><option>Price: high to low</option><option>Biggest discount</option></select></div></aside><div className="grid">{products.slice(0, 12).map((product, index) => <FeaturedProductCard index={index} key={product.id} product={product} />)}</div></div></section>
    </main>
  );
}
