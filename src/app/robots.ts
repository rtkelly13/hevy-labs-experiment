import type { MetadataRoute } from 'next';

function resolveSiteOrigin(): string {
  const rawAppUrl = process.env.APP_URL?.trim();
  if (rawAppUrl) {
    try {
      const normalized = /^https?:\/\//i.test(rawAppUrl)
        ? rawAppUrl
        : `https://${rawAppUrl}`;
      return new URL(normalized).origin;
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
      return new URL(normalized).origin;
    } catch {
      // Fall through to localhost.
    }
  }

  return 'http://localhost:3000';
}

export default function robots(): MetadataRoute.Robots {
  const origin = resolveSiteOrigin();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
