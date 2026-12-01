import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Shared package ships TypeScript source
  transpilePackages: ["@aurago/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
