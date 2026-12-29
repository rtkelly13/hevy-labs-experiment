import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { getThemeInitScript } from '@rtkelly-labs/design-system';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: {
    default: 'Hevy Labs Experiment',
    template: '%s · Hevy Labs Experiment',
  },
  description:
    'Experimental suite of Hevy API tools built on @rtkelly-labs/design-system for the Hevy Labs Prize Challenge.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const initScript = getThemeInitScript({ defaultLevel: 'midnight' });
  return (
    <html lang="en" data-theme="midnight" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body className="bg-surface-base text-content-primary">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
