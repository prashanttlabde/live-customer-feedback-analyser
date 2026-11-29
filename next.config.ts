import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Prompts are read from disk at runtime by the viewer-facing Ask and Classify routes.
  outputFileTracingIncludes: {
    "/api/classify": ["prompts/**/*"],
    "/api/ask": ["prompts/**/*"],
  },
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
