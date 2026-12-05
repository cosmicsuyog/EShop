'use client';
import Image from 'next/image';
import { useDeferredValue, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminApi, getErrorMessage } from '../../lib/api';
import { DataTable, ExportCsvButton, SearchBar } from '../components';
type User = { id: string; name: string; email: string; role: string; createdAt: string; avatar?: Array<{ url: string }> };
export default function UsersPage() {
  const [globalFilter, setGlobalFilter] = useState(''); const deferred = useDeferredValue(globalFilter); const [roleFilter, setRoleFilter] = useState('all');
  const query = useQuery({ queryKey: ['admin-users'], queryFn: async () => (await adminApi.get<{ data?: User[] }>('/admin/api/get-all-users?page=1&limit=100')).data.data ?? [] });
  const filteredUsers = useMemo(() => (query.data ?? []).filter((user) => (roleFilter === 'all' || user.role === roleFilter) && [user.name, user.email, user.role].some((value) => value?.toLowerCase().includes(deferred.toLowerCase()))), [query.data, deferred, roleFilter]);
  const csvRows = filteredUsers.map((user) => ({ name: user.name, email: user.email, role: user.role, joined: user.createdAt }));
  return <><div className="admin-page-head"><div><h1>Users</h1><p>Customer accounts and access roles.</p></div><ExportCsvButton rows={csvRows} columns={[{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role' }, { key: 'joined', label: 'Joined' }]} filename="users.csv" /></div><div className="admin-toolbar"><SearchBar value={globalFilter} onChange={setGlobalFilter} placeholder="Search users..." /><select className="admin-input admin-select" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="all">All roles</option><option value="user">User</option><option value="admin">Admin</option></select></div><section className="admin-card">{query.isError ? <p className="admin-error">{getErrorMessage(query.error)}</p> : <DataTable headers={['Avatar', 'Name', 'Email', 'Role', 'Joined', 'Actions']}>{filteredUsers.map((user) => <tr key={user.id}><td>{user.avatar?.[0]?.url ? <Image src={user.avatar[0].url} alt="" width={36} height={36} className="admin-thumb" /> : '—'}</td><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td>{new Date(user.createdAt).toLocaleDateString()}</td><td><button className="admin-icon-button" type="button" title="Ban user" onClick={() => undefined}>🚫</button></td></tr>)}</DataTable>}</section></>;
}
