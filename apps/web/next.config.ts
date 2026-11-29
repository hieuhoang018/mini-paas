import type { NextConfig } from "next";

// The /api proxy is a route handler (src/app/api/[...path]/route.ts), not a rewrite:
// rewrites are fixed at build time, and API_URL must be read when the server runs.
const config: NextConfig = {
  poweredByHeader: false,
  // `next dev` would otherwise write an AGENTS.md here; agent docs live in agents-docs/.
  agentRules: false,
};

export default config;
