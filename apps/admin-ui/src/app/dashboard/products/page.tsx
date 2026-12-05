'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminApi, getErrorMessage } from '../../lib/api';
import { DataTable, ExportCsvButton, SearchBar } from '../components';
type Product = { id: string; title: string; slug: string; sale_price: number; stock: number; category: string; rattings: number; createdAt: string; images?: Array<{ url: string }>; shop?: { name?: string } };
export default function AdminProductsPage() {
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: ['admin-products', search], queryFn: async () => (await adminApi.get<{ data?: Product[] }>(`/admin/api/get-all-products?page=1&limit=100&search=${encodeURIComponent(search)}`)).data.data ?? [] });
  const rows = query.data ?? [];
  const csvRows = rows.map((product) => ({ title: product.title, price: product.sale_price, stock: product.stock, category: product.category, rating: product.rattings, shop: product.shop?.name ?? '', created: product.createdAt }));
  return <><div className="admin-page-head"><div><h1>Products</h1><p>Catalog products and inventory.</p></div><Link className="admin-button" href="/dashboard/products">Refresh</Link></div><div className="admin-toolbar"><SearchBar value={search} onChange={setSearch} placeholder="Search products..." /><ExportCsvButton rows={csvRows} columns={[{ key: 'title', label: 'Title' }, { key: 'price', label: 'Price' }, { key: 'stock', label: 'Stock' }, { key: 'category', label: 'Category' }, { key: 'rating', label: 'Rating' }, { key: 'shop', label: 'Shop' }, { key: 'created', label: 'Created' }]} filename="products.csv" /></div><section className="admin-card">{query.isLoading ? <p>Loading products...</p> : query.isError ? <p className="admin-error">{getErrorMessage(query.error)}</p> : <DataTable headers={['Image', 'Title', 'Price', 'Stock', 'Category', 'Rating', 'Shop', 'Created', 'Actions']}>{rows.map((product) => <tr key={product.id}><td>{product.images?.[0]?.url ? <Image src={product.images[0].url} alt="" width={44} height={44} className="admin-thumb" /> : '—'}</td><td>{product.title}</td><td>{product.sale_price}</td><td>{product.stock}</td><td>{product.category}</td><td>{product.rattings}</td><td>{product.shop?.name ?? '—'}</td><td>{new Date(product.createdAt).toLocaleDateString()}</td><td><Link href={`${process.env.NEXT_PUBLIC_USER_UI_LINK ?? 'http://localhost:3000'}/products/${product.slug}`} target="_blank">Preview</Link></td></tr>)}</DataTable>}</section></>;
}
