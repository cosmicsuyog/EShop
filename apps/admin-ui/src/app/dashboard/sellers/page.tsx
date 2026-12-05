'use client';
import Image from 'next/image';
import { useDeferredValue, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminApi, getErrorMessage } from '../../lib/api';
import { DataTable, ExportCsvButton, SearchBar } from '../components';
type Seller = { id: string; name: string; email: string; country: string; phone_number: string; createdAt: string; images?: Array<{ url: string }>; shop?: { id: string; name: string; address?: string | null } };
export default function SellersPage() {
  const [globalFilter, setGlobalFilter] = useState(''); const deferred = useDeferredValue(globalFilter);
  const query = useQuery({ queryKey: ['admin-sellers'], queryFn: async () => (await adminApi.get<{ data?: Seller[] }>('/admin/api/get-all-sellers?page=1&limit=100')).data.data ?? [] });
  const filteredSellers = useMemo(() => (query.data ?? []).filter((seller) => [seller.name, seller.email, seller.country, seller.shop?.name].some((value) => value?.toLowerCase().includes(deferred.toLowerCase()))), [query.data, deferred]);
  const csvRows = filteredSellers.map((seller) => ({ name: seller.name, email: seller.email, shop: seller.shop?.name ?? '', address: seller.shop?.address ?? seller.country, joined: seller.createdAt }));
  return <><div className="admin-page-head"><div><h1>Sellers</h1><p>Seller accounts and shops.</p></div><ExportCsvButton rows={csvRows} columns={[{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'shop', label: 'Shop' }, { key: 'address', label: 'Address' }, { key: 'joined', label: 'Joined' }]} filename="sellers.csv" /></div><div className="admin-toolbar"><SearchBar value={globalFilter} onChange={setGlobalFilter} placeholder="Search sellers..." /></div><section className="admin-card">{query.isError ? <p className="admin-error">{getErrorMessage(query.error)}</p> : <DataTable headers={['Avatar', 'Name', 'Email', 'Shop name', 'Address', 'Joined']}>{filteredSellers.map((seller) => <tr key={seller.id}><td>{seller.images?.[0]?.url ? <Image src={seller.images[0].url} alt="" width={36} height={36} className="admin-thumb" /> : '—'}</td><td>{seller.name}</td><td>{seller.email}</td><td>{seller.shop ? <a href={`${process.env.NEXT_PUBLIC_USER_UI_LINK ?? 'http://localhost:3000'}/shop/${seller.shop.id}`} target="_blank" rel="noreferrer">{seller.shop.name}</a> : '—'}</td><td>{seller.shop?.address ?? seller.country}</td><td>{new Date(seller.createdAt).toLocaleDateString()}</td></tr>)}</DataTable>}</section></>;
}
