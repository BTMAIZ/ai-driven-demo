import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App Service では .next/standalone の server.js で起動する
  output: "standalone",
  serverExternalPackages: ["@azure/monitor-opentelemetry"],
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
