import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true }, // no images need it, so its endpoint stays off
};

export default config;
