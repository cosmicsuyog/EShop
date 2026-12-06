import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ProductCard, type CatalogProduct } from '../../components/catalog/CatalogProductListing';
import { ArrowUpRight } from 'lucide-react';

type Shop = { id: string; name: string; bio: string | null; category: string; website: string | null; address: string | null; opening_hours: string | null; sellers: { id: string; name: string; createdAt: string } | null; products: CatalogProduct[] };
type ShopResponse = { success: true; shop: Shop; followersCount: number };
const gateway = () => process.env.API_GATEWAY_URL ?? 'http://localhost:8000';
const loadShop = async (id: string): Promise<ShopResponse | null> => {
  const response = await fetch(new URL(`/product/api/shop/${encodeURIComponent(id)}`, gateway()), { cache: 'no-store' });
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`Gateway returned HTTP ${response.status}`);
  return response.json() as Promise<ShopResponse>;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await loadShop(id);
  if (!data) return { title: 'Shop not found | EShop' };
  const description = data.shop.bio || 'Explore products and services from trusted sellers on EShop.';
  return { title: `${data.shop.name} | EShop`, description, openGraph: { title: `${data.shop.name} | EShop`, description, type: 'website' }, twitter: { card: 'summary_large_image', title: `${data.shop.name} | EShop`, description } };
}

export default async function ShopPage({ params }: { params: Promise<{ id: string }> }) {
  const data = await loadShop((await params).id);
  if (!data) notFound();
  const { shop, followersCount } = data;
  return <main className="store-shell shop-profile-page"><header className="shop-profile-hero"><p className="catalog-eyebrow">SELLER SHOP · {shop.category}</p><h1>{shop.name}</h1><p>{shop.bio || 'Thoughtful products from an independent EShop seller.'}</p><div className="shop-profile-meta"><span>{followersCount} followers</span>{shop.address && <span>{shop.address}</span>}{shop.opening_hours && <span>{shop.opening_hours}</span>}</div>{shop.website && <a href={shop.website} rel="noreferrer" target="_blank">Visit website <ArrowUpRight aria-hidden="true" className="shop-inline-icon" /></a>}</header><nav className="shop-profile-tabs" aria-label="Shop sections"><Link className="active" href="#products">Products</Link><Link href="#offers">Offers</Link><Link href="#reviews">Reviews</Link></nav><section id="products" className="shop-profile-products"><div className="catalog-v2-header"><p className="catalog-eyebrow">{shop.products.length} LISTINGS</p><h2>Products from {shop.name}</h2></div>{shop.products.length ? <div className="catalog-product-grid">{shop.products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <p className="profile-muted">This shop has no active products yet.</p>}</section><section id="reviews" className="shop-profile-reviews"><h2>Reviews</h2><p className="profile-muted">No reviews yet.</p></section></main>;
}
