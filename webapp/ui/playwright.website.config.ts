import { devices, type PlaywrightTestConfig } from "@playwright/test";
import base from "./playwright.config";

const server = base.webServer as Exclude<
  PlaywrightTestConfig["webServer"],
  undefined | unknown[]
>;

/** `make website-screenshots`: the pictures of the guides in website/content, not a test. */
export default {
  ...base,
  webServer: {
    ...server,
    // Not the small data of the tests: the pictures show the real app.
    env: { ...server.env, E2E_SOURCE: "src" },
  },
  testDir: "screenshots",
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: { ...base.use, actionTimeout: 8000 },
  projects: [
    {
      name: "phone",
      testMatch: "phone.shots.ts",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 760 },
        deviceScaleFactor: 2,
      },
    },
    {
      name: "desktop",
      testMatch: "desktop.shots.ts",
      use: { viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1.5 },
    },
  ],
};
