import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @lapse/core is built TypeScript in this workspace; the Stellar SDK stays a
  // server dependency of the API routes.
  transpilePackages: ["@lapse/core"],
  serverExternalPackages: ["@stellar/stellar-sdk"],
};

export default nextConfig;
