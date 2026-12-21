import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/server/security-headers";

const config: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true }, // no images need it, so its endpoint stays off
  headers: async () => [
    { source: "/:path*", headers: SECURITY_HEADERS },
    // The file names never change, so a new recording can take a day to reach someone who heard the old one.
    { source: "/voices/:file", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
  ],
};

export default config;
