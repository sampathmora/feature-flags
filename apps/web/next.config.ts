import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  transpilePackages: ["@feature-flags/evaluator"],
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
