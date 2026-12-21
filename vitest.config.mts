import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const alias = { "@": path("./src"), "server-only": path("./tests/support/empty.ts") };

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"] } },
      // Needs a real Redis at REDIS_URL. See the README.
      { resolve: { alias }, test: { name: "store", include: ["tests/store/**/*.test.ts"], testTimeout: 20_000 } },
    ],
  },
});
