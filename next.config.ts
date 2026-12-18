import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  cacheComponents: false,
  partialPrefetching: false,
  images: {
    unoptimized: true,
  },
  reactStrictMode: true,
};

export default nextConfig;
