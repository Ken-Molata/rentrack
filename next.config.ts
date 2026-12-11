import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "bcryptjs", "node-cron"],
  poweredByHeader: false,
  experimental: { authInterrupts: true }, // enables forbidden() -> app/forbidden.tsx with HTTP 403
};
export default nextConfig;
