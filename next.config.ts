import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ['@rtkelly-labs/design-system'],
  },
};

export default config;
