import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    resolveAlias: {
      elkjs: "elkjs/lib/elk.bundled.js",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
