import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The sponsor SDKs spawn processes / open sockets: keep them out of the bundle.
  serverExternalPackages: ["@vercel/sandbox", "@factory/droid-sdk", "@vercel/board"],
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
