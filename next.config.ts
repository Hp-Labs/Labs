import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["better-sqlite3", "jimp", "tesseract.js"],
  async redirects() {
    return [
      { source: "/labs", destination: "/hunt", permanent: false },
      { source: "/labs/:path*", destination: "/hunt", permanent: false },
      { source: "/red-team", destination: "/hunt", permanent: false },
      { source: "/red-team/:path*", destination: "/hunt", permanent: false },
      { source: "/timeline", destination: "/findings", permanent: false },
    ];
  },
};

export default nextConfig;
