import { defineConfig, devices } from "@playwright/test";
import { stack } from "./e2e/stack.mjs";

const { api, key } = stack();
// Port 3000 is the local Supabase's default Site URL, so its email links may return here.
const app = "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.mjs",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: app, trace: "on-first-retry" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // A production build of its own, so `dist/` never holds the test database's address.
    command:
      "npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --host 127.0.0.1 --port 3000 --strictPort",
    url: app,
    env: { VITE_SUPABASE_URL: api, VITE_SUPABASE_PUBLISHABLE_KEY: key },
    reuseExistingServer: false,
  },
});
