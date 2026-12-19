/** @type {import('next').NextConfig} */
const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const basePath = rawBasePath === '/' ? '' : rawBasePath.replace(/\/+$/, '');

const nextConfig = {
  // Fully static export so the app can be hosted on GitHub Pages.
  output: 'export',
  trailingSlash: true,
  basePath: basePath || undefined,
  // Asset prefix keeps chunks resolving under the repository sub-path.
  assetPrefix: basePath || undefined,
  images: { unoptimized: true },
  reactStrictMode: true,
  transpilePackages: [
    '@qrmaster/ui',
    '@qrmaster/core',
    '@qrmaster/types',
    '@qrmaster/validation',
    '@qrmaster/qr-engine',
  ],
  eslint: { ignoreDuringBuilds: false },
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
