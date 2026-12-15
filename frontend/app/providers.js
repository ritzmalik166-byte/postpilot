'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { Toaster } from 'sonner';
import { ConfirmHost } from '@/components/confirm';
import { useTheme } from '@/components/theme';

export default function Providers({ children }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: (n, err) => err?.status >= 500 && n < 2 },
    },
  }));
  const { dark } = useTheme();
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={200}>
        {children}
        <ConfirmHost />
        <Toaster richColors position="top-right" closeButton theme={dark ? 'dark' : 'light'} />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
