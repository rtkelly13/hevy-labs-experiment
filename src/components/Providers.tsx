'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LinkProvider, ThemeProvider, ToastProvider } from '@rtkelly-labs/design-system';

export function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <ThemeProvider defaultLevel="midnight">
      <ToastProvider>
        <LinkProvider component={Link} isCurrent={(href) => href === pathname}>
          {children}
        </LinkProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
