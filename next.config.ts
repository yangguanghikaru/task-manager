import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // src/proxy.ts を使うと、API へ送る本文が既定で 10MB までに切られる（エラーにならず、残りが届かない）。
    // 添付は1ファイル 10MB、1回 10 ファイルまで（ADR-022）なので、合計の 100MB に余裕を足した値にする
    proxyClientMaxBodySize: "110mb",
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
