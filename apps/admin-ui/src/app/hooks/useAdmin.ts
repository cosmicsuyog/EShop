'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { adminApi } from '../lib/api';

export type AdminSession = { id: string; name: string; email: string; role: 'admin' };

export function useAdmin() {
  const router = useRouter();
  const query = useQuery({
    queryKey: ['logged-in-admin'],
    queryFn: async () => (await adminApi.get<{ admin: AdminSession }>('/api/logged-in-admin')).data.admin,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (query.isError) router.replace('/');
  }, [query.isError, router]);

  return { admin: query.data, isLoading: query.isLoading };
}
