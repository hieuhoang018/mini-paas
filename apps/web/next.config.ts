import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://127.0.0.1:3001";

const config: NextConfig = {
  // The browser only talks to this origin; /api is proxied to the platform API, so no API
  // address or credentials ever reach the browser.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  poweredByHeader: false,
};

export default config;
