import { fileURLToPath } from 'node:url';
const API_ORIGIN = process.env.API_ORIGIN || 'http://localhost:4100';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  images: { unoptimized: true },
  // The /api proxy otherwise gives up after 30s
  experimental: { proxyTimeout: 10 * 60 * 1000 },
  // The browser only talks to this origin; /api is proxied so the session cookie is first-party.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${API_ORIGIN}/api/:path*` },
      // ChatGPT connector, so PUBLIC_API_URL can be the web domain
      { source: '/mcp/:path*', destination: `${API_ORIGIN}/mcp/:path*` },
    ];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }];
  },
};

export default nextConfig;
