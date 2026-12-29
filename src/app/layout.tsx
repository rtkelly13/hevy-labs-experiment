import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { getThemeInitScript } from '@rtkelly-labs/design-system';
import { Providers } from '@/components/Providers';

const SITE_TITLE = 'Architectural Gym Atlas · Hevy Labs';
const SITE_DESCRIPTION =
  'Interactive multi-floor gym floorplans, spatial workout replays, and two-way Hevy routine synthesis built for the Hevy Labs Prize Challenge.';

function resolveMetadataBase(): URL {
  const rawAppUrl = process.env.APP_URL?.trim();
  if (rawAppUrl) {
    try {
      const normalized = /^https?:\/\//i.test(rawAppUrl)
        ? rawAppUrl
        : `https://${rawAppUrl}`;
      return new URL(normalized);
    } catch {
      // Fall through to VERCEL_URL or localhost.
    }
  }

  const rawVercelUrl = process.env.VERCEL_URL?.trim();
  if (rawVercelUrl) {
    try {
      const normalized = /^https?:\/\//i.test(rawVercelUrl)
        ? rawVercelUrl
        : `https://${rawVercelUrl}`;
      return new URL(normalized);
    } catch {
      // Fall through to localhost.
    }
  }

  return new URL('http://localhost:3000');
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  applicationName: 'Hevy Labs',
  title: {
    default: SITE_TITLE,
    template: '%s · Hevy Labs',
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: 'Hevy Labs',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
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
