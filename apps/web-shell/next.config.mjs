/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@creatorconnect/utils',
    '@creatorconnect/validation',
    '@creatorconnect/contracts',
    '@creatorconnect/design-system',
    '@creatorconnect/ui',
  ],
  poweredByHeader: false,
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
          resource.request = resource.request.replace(/^node:/, '');
        }),
      );
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: false,
      };
    }
    return config;
  },
  async rewrites() {
    const rawApiUrl = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || '').trim();
    const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

    if (isVercel) {
      if (!rawApiUrl) {
        throw new Error(
          'API_URL or NEXT_PUBLIC_API_URL must be configured for Vercel deployments.',
        );
      }
      const parsed = new URL(rawApiUrl);
      if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname.toLowerCase())) {
        throw new Error('Silent localhost API proxy targets are prohibited in Vercel deployments.');
      }
    }

    const apiUrl = (rawApiUrl || ['http://127.0.0.1', '3000'].join(':')).replace(/\/+$/, '');
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
