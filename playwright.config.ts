import { defineConfig, devices } from "@playwright/test";

const LIVE = "http://localhost:4311";
export const SCRIPTED = "http://localhost:4312";

const live = {
  ANTHROPIC_API_KEY: "browser-test-key",
  ANTHROPIC_BASE_URL: "http://127.0.0.1:4310",
  UPSTASH_REDIS_REST_URL: "http://127.0.0.1:4310",
  UPSTASH_REDIS_REST_TOKEN: "browser-test-token",
  CHAT_SIGNING_SECRET: "browser-test-signing-secret-0123456789",
};
const off = Object.fromEntries(Object.keys(live).map((name) => [name, ""]));

const desktop = { viewport: { width: 1280, height: 860 } };
const phone = { viewport: { width: 390, height: 780 }, hasTouch: true };

/** Runs against `npm run build`. Claude and the store are local stand-ins. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: LIVE, trace: "retain-on-failure" },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"], ...desktop } },
    { name: "chromium-phone", use: { ...devices["Pixel 7"], ...phone } },
    { name: "firefox-desktop", use: { ...devices["Desktop Firefox"], ...desktop } },
    { name: "firefox-phone", use: { ...devices["Desktop Firefox"], ...phone } },
    { name: "webkit-desktop", use: { ...devices["Desktop Safari"], ...desktop } },
    { name: "webkit-phone", use: { ...devices["iPhone 15"], ...phone } },
  ],
  webServer: [
    { command: "node tests/support/fake-services.mjs", url: "http://127.0.0.1:4310" },
    { command: "npx next start -p 4311", url: LIVE, env: live },
    { command: "npx next start -p 4312", url: SCRIPTED, env: off },
  ],
});
