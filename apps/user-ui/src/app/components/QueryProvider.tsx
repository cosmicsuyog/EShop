'use client';

'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { setRedirectHandler } from '../utils/redirect';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        staleTime: 1000 * 60 * 5,
      },
    },
  }));
  useEffect(() => {
    setRedirectHandler(() => router.push('/login'));
    return () => setRedirectHandler(null);
  }, [router]);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
