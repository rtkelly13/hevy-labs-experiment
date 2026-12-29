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

const ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
}> = [
  { path: '/', changeFrequency: 'weekly', priority: 1.0 },
  { path: '/lab/gym-world', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/lab/explorer', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/lab/settings', changeFrequency: 'monthly', priority: 0.4 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = resolveSiteOrigin();
  const lastModified = new Date();

  return ROUTES.map((route) => ({
    url: `${origin}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
