'use client';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { adminApi, getErrorMessage } from '../../lib/api';
import { DataTable, ExportCsvButton } from '../components';
type EventRow = { id: string; title: string; sale_price: number; stock: number; starting_date?: string; ending_date?: string; category: string; images?: Array<{ url: string }>; shop?: { name?: string } };
export default function EventsPage() {
  const query = useQuery({ queryKey: ['admin-events'], queryFn: async () => (await adminApi.get<{ data?: EventRow[] }>('/admin/api/get-all-events?page=1&limit=100')).data.data ?? [] });
  const rows = query.data ?? [];
  const csvRows = rows.map((row) => ({ title: row.title, salePrice: row.sale_price, stock: row.stock, starting: row.starting_date ?? '', ending: row.ending_date ?? '', shop: row.shop?.name ?? '' }));
  return <><div className="admin-page-head"><div><h1>Events</h1><p>Scheduled offers and events.</p></div><ExportCsvButton rows={csvRows} columns={[{ key: 'title', label: 'Title' }, { key: 'salePrice', label: 'Sale price' }, { key: 'stock', label: 'Stock' }, { key: 'starting', label: 'Starting date' }, { key: 'ending', label: 'Ending date' }, { key: 'shop', label: 'Shop' }]} filename="events.csv" /></div><section className="admin-card">{query.isError ? <p className="admin-error">{getErrorMessage(query.error)}</p> : <DataTable headers={['Image', 'Title', 'Sale price', 'Stock', 'Starting date', 'Ending date', 'Shop']}>{rows.map((row) => <tr key={row.id}><td>{row.images?.[0]?.url ? <Image src={row.images[0].url} alt="" width={44} height={44} className="admin-thumb" /> : '—'}</td><td>{row.title}</td><td>{row.sale_price}</td><td>{row.stock}</td><td>{row.starting_date ? new Date(row.starting_date).toLocaleDateString() : '—'}</td><td>{row.ending_date ? new Date(row.ending_date).toLocaleDateString() : '—'}</td><td>{row.shop?.name ?? '—'}</td></tr>)}</DataTable>}</section></>;
}
