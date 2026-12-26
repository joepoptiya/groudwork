import type { NextConfig } from "next";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  // The footer shows this number. Only the version reaches the browser, not the rest of package.json.
  env: { APP_VERSION: packageJson.version },
};

export default nextConfig;