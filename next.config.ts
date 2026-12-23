import type { NextConfig } from "next";

const retiredAccountPages = [
  "login", "change-password", "check-email", "forgot-password",
  "reset-password", "setup", "verify-email",
];

const nextConfig: NextConfig = {
  agentRules: false,
  async redirects() {
    return retiredAccountPages.map(page => ({
      source: `/${page}`,
      destination: "/",
      permanent: false,
    }));
  },
};

export default nextConfig;
