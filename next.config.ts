import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/server/security-headers";

const config: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true }, // no images need it, so its endpoint stays off
  headers: async () => [{ source: "/:path*", headers: SECURITY_HEADERS }],
};

export default config;
