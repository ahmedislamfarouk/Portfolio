import type { NextConfig } from 'next';

// Set NEXT_PUBLIC_BASE_PATH=/Portfolio when serving from github.io/Portfolio.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
};

export default nextConfig;
