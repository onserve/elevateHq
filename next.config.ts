import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // The Documents pages moved to Statements; keep old links and bookmarks working.
    return [
      { source: "/documents", destination: "/statements", permanent: true },
      { source: "/documents/:id", destination: "/statements/:id", permanent: true },
    ];
  },
};

export default nextConfig;
