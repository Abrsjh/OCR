/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    // Handle canvas and node-specific modules
    config.resolve.fallback = {
      ...config.resolve.fallback,
      canvas: false,
      encoding: false,
      fs: false,
      path: false,
    };

    // Handle Web Workers
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };
    }

    return config;
  },

  // Enable experimental features for Web Workers
  experimental: {
    webpackBuildWorker: true,
  },

  // Disable image optimization for development
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;