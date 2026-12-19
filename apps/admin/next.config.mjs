/** @type {import('next').NextConfig} */
const rawSiteBase = process.env.NEXT_PUBLIC_BASE_PATH ?? '/qr-master';
const siteBase = rawSiteBase === '/' ? '' : rawSiteBase.replace(/\/+$/, '');
const rawAdminBase = process.env.NEXT_PUBLIC_ADMIN_BASE_PATH ?? `${siteBase}/admin`;
const basePath = rawAdminBase === '/' ? '' : rawAdminBase.replace(/\/+$/, '');

const nextConfig = {
  // Fully static export. In production the exported `out/` directory is copied
  // to `<web-out>/admin` so it is served from GitHub Pages alongside the web app.
  output: 'export',
  trailingSlash: true,
  basePath: basePath || undefined,
  assetPrefix: basePath || undefined,
  images: { unoptimized: true },
  reactStrictMode: true,
  transpilePackages: ['@qrmaster/ui', '@qrmaster/core', '@qrmaster/types', '@qrmaster/validation'],
  eslint: { ignoreDuringBuilds: false },
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
