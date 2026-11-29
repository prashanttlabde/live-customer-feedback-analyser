import { defineConfig } from "@playwright/test";

const PORT = 3110;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome" },
  // Runs the production build in viewer mode, exactly as deployed. Run `pnpm build` first.
  webServer: {
    command: `node --env-file=.env.local node_modules/next/dist/bin/next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    env: { APP_MODE: "viewer" },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
