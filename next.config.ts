import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // next dev prints server action arguments by default, which would show vault passwords.
  logging: { serverFunctions: false },
  experimental: {
    // Statement uploads go through a server action; the 1MB default refuses most PDFs.
    serverActions: { bodySizeLimit: "10mb" },
  },
  async redirects() {
    // The Documents pages moved to Statements; keep old links and bookmarks working.
    return [
      { source: "/documents", destination: "/statements", permanent: true },
      { source: "/documents/:id", destination: "/statements/:id", permanent: true },
    ];
  },
};

export default nextConfig;
