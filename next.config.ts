import type { NextConfig } from "next";
import { parseEnv } from "./src/lib/env";

parseEnv(process.env);

const nextConfig: NextConfig = {
  output: process.env.NEXT_PUBLIC_PILOT_ONLY === "1" ? "export" : undefined,
  serverExternalPackages: ["pg", "better-auth"],
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  poweredByHeader: false,
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};
export default nextConfig;
