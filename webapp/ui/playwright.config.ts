import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// `make webapp-e2e` starts the server with webapp/e2e_data in a temporary folder.
const port = process.env.E2E_PORT ?? "8123";
process.env.E2E_INFO ??= join(tmpdir(), `ankilangs-e2e-${port}.json`);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  timeout: 40_000,
  expect: { timeout: 8000 },
  reporter: [["list"]],
  webServer: {
    command: "uv run python -m webapp.e2e_server",
    cwd: "../..",
    url: `http://localhost:${port}/api/health`,
    timeout: 60_000,
    // So that the server can stop its Docker container.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    env: { E2E_INFO: process.env.E2E_INFO, E2E_PORT: port },
  },
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    permissions: ["microphone"],
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  projects: [
    {
      name: "phone",
      testMatch: /phone.*\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    { name: "desktop", testMatch: /desktop.*\.spec\.ts/ },
    {
      // Only what we do in a different way there
      name: "firefox",
      testMatch: /firefox.*\.spec\.ts/,
      use: {
        ...devices["Desktop Firefox"],
        permissions: [],
        launchOptions: { args: [] },
      },
    },
  ],
});
